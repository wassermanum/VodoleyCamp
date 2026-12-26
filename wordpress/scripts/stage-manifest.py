"""Build the private deployment inventory or a delta archive. No network access."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import tarfile

parser = argparse.ArgumentParser()
parser.add_argument("snapshot", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--missing", type=Path, help="relative paths requested by stage-media.php")
args = parser.parse_args()
want = set(json.loads(args.missing.read_text())) if args.missing else None
checks = {name: digest for digest,name in
          (line.split() for line in (args.snapshot/'SHA256SUMS').read_text().splitlines())}
source = args.snapshot/'private.tar'
with source.open('rb') as stream:
    if hashlib.file_digest(stream, "sha256").hexdigest() != checks[source.name]:
        raise RuntimeError("Private backup digest mismatch")
inventory = {}
delta = tarfile.open(args.output, 'x') if want is not None else None
try:
    with tarfile.open(source, 'r:') as archive:
        for entry in archive:
            path = PurePosixPath(entry.name)
            if path.parts[:1] != ('library',) or entry.isdir():
                continue
            key = path.as_posix()
            if '..' in path.parts or not entry.isfile() or key in inventory:
                raise RuntimeError("Invalid media archive entry")
            if want is None:
                with archive.extractfile(entry) as media:
                    inventory[key] = hashlib.file_digest(media, "sha256").hexdigest()
            elif key in want:
                with archive.extractfile(entry) as media:
                    entry.name = key
                    delta.addfile(entry, media)
                    inventory[key] = True
    if want is None:
        with args.output.open('x') as out:
            json.dump(inventory, out, sort_keys=True)
    elif want != inventory.keys():
        raise RuntimeError('Requested paths do not match the snapshot')
    print("Selected", len(inventory), "private files.")
finally:
    if delta:
        delta.close()
