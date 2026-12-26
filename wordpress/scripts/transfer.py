"""Send a local Payload export to the isolated content installation. No external I/O."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile

parser = argparse.ArgumentParser()
parser.add_argument('export', type=Path, help='path to project.json')
parser.add_argument('storage', type=Path, help='LOCAL_STORAGE_ROOT of the corresponding snapshot')
parser.add_argument('--apply', action='store_true', help='create attachments and drafts after preflight')
parser.add_argument('--workers', type=int, default=3, choices=range(1, 9))
args = parser.parse_args()
docker = (['docker'] if shutil.which('docker') else ['wsl', '-d', 'Debian', '--exec', 'docker'])
container = 'vodoley-content-web-1'
remote = '/tmp/vdc-input'
run = docker + ['exec', '-u', 'www-data', container]

def php(script, *arguments):
    subprocess.run(run + ['php', '/opt/vodoley/' + script + '.php', *arguments], check=True)

def worker(part):
    php('import-files', '--apply', f'--part={part}', f'--parts={args.workers}')

bundle = json.loads(args.export.read_text(encoding='utf-8'))
if bundle.get('format') != 'vodoley-1':
    raise ValueError('Unknown export format')
files = {'project.json': args.export}
storage = args.storage.resolve(strict=True)
for key, directory in [('media', 'media'), ('documents', 'uploads/documents'), ('clips', 'uploads/clips')]:
    for row in bundle['data'][key]:
        name = row['filename']
        if not name or '/' in name or '\\' in name or ':' in name or name in ('.', '..'):
            raise ValueError(f'Invalid filename in {key}:{row["id"]}')
        rel = directory + '/' + name
        path = (storage / rel).resolve(strict=True)
        if not path.is_file() or not path.is_relative_to(storage):
            raise ValueError(f'Invalid input in {key}:{row["id"]}')
        files[rel] = path

print('Staging', len(files) - 1, 'files', flush=True)
subprocess.run(run + ['mkdir', '-p', remote], check=True)
def stage(tar):
    for rel, path in files.items():
        tar.add(path, arcname=rel, recursive=False)

if docker[0] == 'wsl':
    # Avoid piping gigabytes through the Windows/WSL console bridge.
    with tempfile.TemporaryDirectory(dir=args.export.resolve().parent) as work:
        archive = Path(work) / 'input.tar'
        with tarfile.open(archive, mode='w', dereference=True) as tar:
            stage(tar)
        linux = subprocess.check_output(docker[:-1] + ['wslpath', '-a', archive.as_posix()], text=True).strip()
        subprocess.run(docker[:-1] + ['bash', '-ec',
            'docker exec -i -u www-data "$1" tar -xf - -C /tmp/vdc-input < "$2"',
            'stage', container, linux], check=True)
else:
    with subprocess.Popen(docker + ['exec', '-i', '-u', 'www-data', container, 'tar', '-xf', '-', '-C', remote],
                          stdin=subprocess.PIPE) as proc:
        with tarfile.open(fileobj=proc.stdin, mode='w|', dereference=True) as tar:
            stage(tar)
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError('Staging failed')
php('import-files', '--plan')
if args.apply:
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        list(pool.map(worker, range(args.workers)))
    php('import-content', '--plan')
    php('import-content', '--apply')
    php('import-content', '--check')
