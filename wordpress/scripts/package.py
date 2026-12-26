"""Build the two installable WordPress ZIPs without fixtures, configuration or content."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[2]
target = root / 'backups/wordpress-port'
target.mkdir(parents=True, exist_ok=True)
for component, required in [('themes/vodoley', ['index.php', 'style.css']),
                            ('plugins/vodoley-core', ['vodoley-core.php'])]:
    source = root / 'wordpress' / component
    dest = target / (source.name + '.zip')
    with ZipFile(dest, 'w', compression=ZIP_DEFLATED) as out:
        for path in sorted(source.rglob('*')):
            relative = path.relative_to(source.parent)
            if path.is_file() and not path.is_symlink() and not any(
                part.startswith('.') or part == 'tests' for part in relative.parts
            ) and path.suffix.lower() in {'.php', '.css', '.js', '.md', '.txt', '.woff2', '.webp', '.png', '.svg'}:
                out.write(path, relative.as_posix())
    with ZipFile(dest) as archive:
        if archive.testzip() or any(source.name + '/' + f not in archive.namelist() for f in required):
            raise RuntimeError(f'Invalid archive {dest}')
        print(dest.name, len(archive.namelist()), 'files')
