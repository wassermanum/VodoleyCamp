"""Backup and recovery for Vodoley's PostgreSQL and Payload files. Python 3.11+."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PARTS = ("database.dump", "files.tar", "revision.txt", "manifest.json")
FOLDERS = ("media", "uploads")
COMPOSE = ["docker", "compose", "-f", str(ROOT / "compose.deploy.yaml")]
INVENTORY = """
SELECT json_build_object(
  'users', (SELECT count(*) FROM users),
  'programs', (SELECT count(*) FROM programs),
  'sessions', (SELECT count(*) FROM sessions),
  'venues', (SELECT count(*) FROM venues),
  'pages', (SELECT count(*) FROM pages),
  'people', (SELECT count(*) FROM people),
  'news', (SELECT count(*) FROM news),
  'courses', (SELECT count(*) FROM courses),
  'reviews', (SELECT count(*) FROM reviews),
  'videos', (SELECT count(*) FROM videos),
  'site_settings', (SELECT count(*) FROM site_settings),
  'homepage', (SELECT count(*) FROM homepage),
  'album_items', (SELECT count(*) FROM album_items),
  'albums', (SELECT count(*) FROM albums),
  'media', (SELECT count(*) FROM media),
  'documents', (SELECT count(*) FROM documents),
  'clips', (SELECT count(*) FROM clips),
  'archive_entries', (SELECT count(*) FROM archive_entries),
  'references', ARRAY(
    SELECT 'media/' || name FROM media,
    LATERAL unnest(ARRAY[filename,sizes_thumbnail_filename,
                        sizes_card_filename,sizes_large_filename]) AS name
    WHERE name IS NOT NULL
    UNION ALL SELECT 'uploads/documents/' || filename FROM documents
    WHERE filename IS NOT NULL
    UNION ALL SELECT 'uploads/clips/' || filename FROM clips
    WHERE filename IS NOT NULL
  )
)
"""


def require(condition, message):
    if not condition:
        raise ValueError(message)


def run(*args, **options):
    return subprocess.run(args, check=True, **options)


def read(*args):
    return run(*args, stdout=subprocess.PIPE).stdout.decode("utf-8").strip()


def db_command(args, tool, *params):
    if args.compose:
        return [*COMPOSE, "exec", "-T", "db", tool, "-U", "vodoley", "-d", "vodoley", *params]
    return [tool, "--no-password", "-d", args.database, *params]


def database_inventory(args):
    db = json.loads(read(*db_command(args, "psql", "-XAt", "-v", "ON_ERROR_STOP=1", "-c", INVENTORY)))
    db["references"].sort()
    return db


def digest(stream):
    return hashlib.file_digest(stream, "sha256").hexdigest()


def checksums(folder):
    lines = []
    for name in PARTS:
        path = folder / name
        require(not path.is_symlink() and path.is_file() and path.stat().st_size, f"Missing {name}")
        with path.open("rb") as file:
            lines.append(f"{digest(file)}  {name}\n")
    return "".join(lines).encode("ascii")


def file_inventory(root):
    for name in FOLDERS:
        folder = root / name
        require(not folder.is_symlink(), "Linked storage directories are unsupported")
        if not folder.exists():
            continue
        require(folder.is_dir(), "Expected a storage directory")
        for path in folder.rglob("*"):
            require(not path.is_symlink(), "Linked storage files are unsupported")
            if not path.is_dir():
                require(path.is_file(), "Unexpected storage entry")
                yield path, path.relative_to(root).as_posix()


def archive_inventory(path, destination=None):
    """Only materialize regular files below the two application directories."""
    entries = {}
    seen = set()
    with tarfile.open(path, "r:") as archive:
        for member in archive:
            parts = member.name.split("/")
            require(parts[0] in FOLDERS and all(p not in ("", ".", "..") for p in parts)
                    and not re.search(r"[:\\\x00-\x1f]", member.name), "Unsafe file path")
            require(member.name not in seen, "Repeated archive entry")
            seen.add(member.name)
            if member.isdir():
                if destination:
                    (destination / member.name).mkdir(parents=True, exist_ok=True)
                continue
            require(member.isfile() and len(parts) > 1, "Unsupported archive entry")
            with archive.extractfile(member) as file:
                if destination:
                    target = destination / member.name
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with target.open("xb") as out:
                        shutil.copyfileobj(file, out)
                    with target.open("rb") as saved:
                        entries[member.name] = digest(saved)
                else:
                    entries[member.name] = digest(file)
    return entries


def capture(args, output):
    if args.compose:
        with output.open("xb") as stream:
            run(*COMPOSE, "run", "--rm", "--no-deps", "-T", "web",
                "tar", "-C", "/data", "-cf", "-", *FOLDERS, stdout=stream)
    else:
        with tarfile.open(output, "x") as archive:
            for path, name in file_inventory(args.storage):
                archive.add(path, arcname=name, recursive=False)


def verify(folder):
    require((folder / "SHA256SUMS").read_bytes() == checksums(folder), "SHA-256 mismatch")
    manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
    require(manifest["version"] == 1, "Unsupported snapshot format")
    require(archive_inventory(folder / "files.tar") == manifest["files"], "Changed storage archive")
    require(not set(manifest["database"]["references"]).difference(manifest["files"]),
            "A media original, size or document referenced by the database is absent")
    return manifest


def backup(args):
    folder = args.output.resolve()
    if not args.compose:
        require(args.storage.is_dir(), "Storage root does not exist")
        for name in FOLDERS:
            require(not folder.is_relative_to((args.storage / name).resolve()),
                    "Keep backups outside application storage")
    revision = read("git", "-C", str(ROOT), "rev-parse", "HEAD")
    folder.mkdir(mode=0o700, parents=True, exist_ok=False)
    (folder / "revision.txt").write_bytes((revision + "\n").encode("ascii"))
    if args.compose:
        require(read(*COMPOSE, "ps", "-q", "--status", "running", "web"), "Web is not running")
    try:
        if args.compose:
            run(*COMPOSE, "stop", "web")
        database = database_inventory(args)
        with (folder / "database.dump").open("xb") as dump:
            run(*db_command(args, "pg_dump", "-Fc", "--no-owner", "--no-acl"), stdout=dump)
        capture(args, folder / "files.tar")
    finally:
        if args.compose:
            run(*COMPOSE, "start", "web")
    files = archive_inventory(folder / "files.tar")
    require(not set(database["references"]).difference(files),
            "Incomplete storage. No SHA256SUMS written")
    manifest = {"version": 1, "database": database, "files": files}
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    (folder / "SHA256SUMS").write_bytes(checksums(folder))
    print(folder)


def prepare_compose(project, port):
    require(re.fullmatch(r"vodoley_restore_[a-z0-9_]{1,32}", project), "Use a fresh vodoley_restore_* project")
    require(1024 <= port <= 65535, "Invalid local port")
    COMPOSE.extend(["-p", project])
    os.environ.update(SITE_URL=f"http://127.0.0.1:{port}", SITE_PORT=str(port),
                      SITE_MODE="staging", COMPOSE_PROFILES="", LEGACY_ROUTES_FILE="")
    for key in ("HOST", "PORT", "USER", "PASSWORD", "FROM_ADDRESS", "FROM_NAME", "SECURE"):
        os.environ["SMTP_" + key] = ""
    require(not read(*COMPOSE, "ps", "--all", "-q"), "Project already has containers")
    names = read("docker", "volume", "ls", "-q").splitlines()
    require(not any(name.startswith(project + "_") for name in names), "Target volumes already exist")
    run(*COMPOSE, "build", "web", "migrate")
    run(*COMPOSE, "up", "-d", "--wait", "db")


def restore(args):
    folder = args.snapshot.resolve()
    manifest = verify(folder)
    require((folder / "revision.txt").read_text().strip() == read("git", "-C", str(ROOT), "rev-parse", "HEAD"),
            "Restore with the snapshot's Git revision before applying new migrations")
    if args.compose:
        prepare_compose(args.project, args.port)
    else:
        require(re.fullmatch(r"vodoley_restore_[a-z0-9_]{1,32}", args.database),
                "Use a fresh vodoley_restore_* database")
        require(not args.storage.exists() and not args.storage.is_symlink(), "Target directory already exists")
        run("createdb", "--no-password", "--template=template0", args.database)
        args.storage.mkdir(mode=0o700, parents=True, exist_ok=False)

    with (folder / "database.dump").open("rb") as dump:
        run(*db_command(args, "pg_restore", "--exit-on-error", "--single-transaction",
                        "--no-owner", "--no-acl"), stdin=dump)
    require(database_inventory(args) == manifest["database"], "Changed row counts or file references")
    if args.compose:
        with (folder / "files.tar").open("rb") as data:
            run(*COMPOSE, "run", "--no-deps", "--rm", "-T", "web", "tar", "-C", "/data",
                "--no-same-owner", "-xf", "-", stdin=data)
        with tempfile.TemporaryDirectory() as work:
            copied = Path(work) / "restored.tar"
            capture(args, copied)
            files = archive_inventory(copied)
    else:
        files = archive_inventory(folder / "files.tar", args.storage)
        for name in FOLDERS:
            (args.storage / name).mkdir(exist_ok=True)
    require(files == manifest["files"], "Restored files differ")
    print(f"Verified {len(files)} restored files and database inventory")
    if args.compose:
        run(*COMPOSE, "up", "-d", "--wait", "web")


def main():
    os.umask(0o077)
    os.environ["PGCLIENTENCODING"] = "UTF8"
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    check = commands.add_parser("verify")
    check.add_argument("snapshot", type=Path)
    create = commands.add_parser("backup")
    create.add_argument("--output", type=Path, required=True)
    recover = commands.add_parser("restore")
    recover.add_argument("snapshot", type=Path)
    recover.add_argument("--project")
    recover.add_argument("--port", type=int, default=3101)
    for sub in (create, recover):
        group = sub.add_mutually_exclusive_group(required=True)
        group.add_argument("--compose", action="store_true")
        group.add_argument("--database")
        sub.add_argument("--storage", type=Path)
    args = parser.parse_args()
    if args.command == "verify":
        print(f"Verified {len(verify(args.snapshot)['files'])} archived files")
        return
    if args.compose:
        require(not args.storage, "Compose manages storage")
        if args.command == "restore":
            require(args.project, "Compose restore needs --project")
    else:
        require(re.fullmatch(r"[a-zA-Z0-9_]{1,63}", args.database) and args.storage,
                "Local mode needs a simple database name and --storage")
        require(not getattr(args, "project", None), "Use --project only for Compose")
    if args.command == "backup":
        backup(args)
    else:
        restore(args)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, tarfile.TarError, subprocess.CalledProcessError) as error:
        sys.exit(f"Snapshot failed: {error}")
