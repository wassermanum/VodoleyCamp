"""Build a confidential, offline WordPress staging package. Requires Python 3.11+."""
from pathlib import Path
import argparse
import hashlib
import io
import os
import subprocess
import sys
import tarfile
import tempfile

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument("snapshot", type=Path)
parser.add_argument("release", help="Name without directory or extension")
args = parser.parse_args()
if not args.release.replace('-', '').isalnum():
    parser.error("Use letters, digits and hyphens only")
snapshot = args.snapshot.resolve(strict=True)
out = root / 'backups/wordpress-port'
out.mkdir(parents=True, exist_ok=True)
archive = out / (args.release + '.tar.gz')
checksum = out / (archive.name + '.sha256')
os.umask(0o077)

def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()

def include(tar, path, name, private=False):
    if path.is_symlink() or not path.is_file():
        raise ValueError(f'Unsupported entry: {name}')
    info = tar.gettarinfo(str(path), arcname=name)
    info.uid = info.gid = 0
    info.uname = info.gname = "root"
    info.mode = 0o600 if private else 0o644
    with path.open('rb') as f:
        tar.addfile(info, f)

if archive.exists() or checksum.exists():
    raise FileExistsError("Use a new release name.")
original = {name: key for key, name in
            (line.split() for line in (snapshot/'SHA256SUMS').read_text().splitlines())}
with tempfile.TemporaryDirectory(dir=out) as folder:
    tmp = Path(folder)
    inventory = tmp/'media.json'
    subprocess.run([sys.executable, str(root/'wordpress/scripts/stage-manifest.py'),
                    str(snapshot), str(inventory)], check=True)
    inputs = [snapshot/'database.sql.gz', snapshot/'core.tar.gz', inventory]
    sums = {p.name: sha(p) for p in inputs}
    if any(sums[f] != original[f] for f in ('database.sql.gz','core.tar.gz')):
        raise RuntimeError("Backup integrity check failed")
    sources = [root/f for f in [
        'compose.wordpress.staging.yaml', 'deploy/wp-staging.nginx.conf', 'wordpress/uploads.ini',
        'wordpress/apache-assets.conf', 'wordpress/scripts/native-menus.php',
        'wordpress/scripts/external-videos.php', 'deploy/wp-staging-tls.nginx.conf',
        'wordpress/scripts/stage.sh', 'wordpress/scripts/stage-restore.php',
        'wordpress/scripts/stage-media.php', 'wordpress/scripts/update-project-copy.php',
        'deploy/wordpress-staging.md']]
    for component in ['wordpress/plugins/vodoley-core', 'wordpress/themes/vodoley']:
        for path in sorted((root/component).rglob('*')):
            if path.is_file() and 'tests' not in path.parts and path.suffix in {
                '.php', '.css', '.js', '.webp', '.png', '.svg', '.woff2', '.txt', '.md'
            }:
                sources.append(path)
    with tarfile.open(tmp/archive.name,'w:gz',compresslevel=2) as tar:
        for path in sources:
            include(tar, path, path.relative_to(root).as_posix())
        for path in inputs:
            include(tar, path, 'incoming/'+path.name, private=True)
        content = ''.join(f'{key}  {name}\n' for name,key in sums.items()).encode()
        info = tarfile.TarInfo('incoming/SHA256SUMS')
        info.mode = 0o600
        info.size = len(content)
        tar.addfile(info,io.BytesIO(content))
    (tmp/archive.name).rename(archive)
checksum.write_text(sha(archive)+'  '+archive.name+'\n', encoding='ascii')
print('Private package:', archive.name, archive.stat().st_size, 'bytes')
