"""Run with PostgreSQL 17 tools on PATH. Creates its own throwaway local cluster."""
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).with_name("snapshot.py")
DDL = """
CREATE TABLE users(id int);
CREATE TABLE programs(id int);
CREATE TABLE sessions(id int);
CREATE TABLE venues(id int);
CREATE TABLE pages(id int);
CREATE TABLE people(id int);
CREATE TABLE news(id int);
CREATE TABLE courses(id int);
CREATE TABLE reviews(id int);
CREATE TABLE videos(id int);
CREATE TABLE site_settings(id int);
CREATE TABLE homepage(id int);
CREATE TABLE album_items(id int);
CREATE TABLE albums(id int);
CREATE TABLE documents(filename text);
CREATE TABLE clips(filename text);
CREATE TABLE archive_entries(id int);
INSERT INTO clips VALUES ('clip.mp4');
CREATE TABLE media(filename text, sizes_thumbnail_filename text,
                   sizes_card_filename text, sizes_large_filename text);
INSERT INTO users VALUES (1);
INSERT INTO programs VALUES (42);
INSERT INTO documents VALUES ('guide.docx');
INSERT INTO media VALUES ('one.jpg', 'preview.jpg', NULL, NULL);
"""


class SnapshotTest(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.files = self.root / "source files"
        self.copy = self.root / "restored files"
        self.snapshot = self.root / "snapshot"
        db = self.root / "cluster"
        password = secrets.token_hex(24)
        key = self.root / "password"
        key.write_text(password + "\n", encoding="ascii")
        with socket.socket() as reserve:
            reserve.bind(("127.0.0.1", 0))
            port = reserve.getsockname()[1]
        self.env = {k: v for k, v in os.environ.items() if not k.startswith("PG")}
        self.env.update(PGHOST="127.0.0.1", PGPORT=str(port), PGUSER="snaptest",
                        PGPASSWORD=password, PGCLIENTENCODING="UTF8")
        self.call("initdb", "-D", db, "-U", "snaptest", "--encoding=UTF8", "--locale=C",
                  "--auth=scram-sha-256", "--pwfile", key)
        # On Windows postgres inherits the parent handles. Avoid waiting on a pipe until shutdown.
        subprocess.run(["pg_ctl", "-D", db, "-o", f"-p {port} -h 127.0.0.1",
                        "-l", self.root / "postgres.log", "-w", "start"],
                       env=self.env, stdout=subprocess.DEVNULL, check=True, timeout=90)
        self.addCleanup(self.call, "pg_ctl", "-D", db, "-m", "fast", "-w", "stop")
        self.call("createdb", "snapshot_test")
        self.call("psql", "-X", "-v", "ON_ERROR_STOP=1", "-d", "snapshot_test", "-c", DDL)
        (self.files / "media").mkdir(parents=True)
        (self.files / "uploads/documents").mkdir(parents=True)
        (self.files / "uploads/clips").mkdir(parents=True)
        (self.files / "uploads/clips/clip.mp4").write_bytes(b"video")
        (self.files / "media/one.jpg").write_bytes(b"original")
        (self.files / "media/preview.jpg").write_bytes(b"preview")
        (self.files / "uploads/documents/guide.docx").write_bytes(b"document")
        (self.files / "media/Пример 1.png").write_bytes(b"extra")
        (self.files / "not-public.txt").write_bytes(b"ignored")

    def call(self, *args, success=True):
        result = subprocess.run(args, env=self.env, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                timeout=90)
        self.assertEqual(result.returncode == 0, success, result.stderr.decode(errors="replace"))
        return result.stdout.strip()

    def test_roundtrip(self):
        backup = [sys.executable, SCRIPT, "backup", "--database", "snapshot_test",
                  "--storage", self.files, "--output", self.snapshot]
        verify = [sys.executable, SCRIPT, "verify", self.snapshot]
        restore = [sys.executable, SCRIPT, "restore", self.snapshot,
                   "--database", "vodoley_restore_trial", "--storage", self.copy]
        self.call(*backup)
        self.call(*verify)
        self.call(*backup, success=False)
        self.call(*restore)
        self.assertEqual(self.call("psql", "-XAt", "-d", "vodoley_restore_trial",
                                   "-c", "select id from programs"), b"42")
        self.assertEqual((self.copy / "uploads/documents/guide.docx").read_bytes(), b"document")
        self.assertEqual((self.copy / "uploads/clips/clip.mp4").read_bytes(), b"video")
        self.assertEqual((self.copy / "media/Пример 1.png").read_bytes(), b"extra")
        self.assertFalse((self.copy / "not-public.txt").exists())
        self.call(*restore[:-3], "vodoley_restore_again", "--storage", self.copy, success=False)
        self.call(*restore[:-1], self.root / "different", success=False)
        self.assertFalse((self.root / "different").exists())
        self.call(*restore[:-3], "snapshot_test", "--storage", self.root / "occupied", success=False)
        with (self.snapshot / "database.dump").open("ab") as dump:
            dump.write(b"changed")
        self.call(*verify, success=False)
        self.call(*restore[:-3], "vodoley_restore_corrupt", "--storage", self.root / "bad",
                  success=False)
        self.assertFalse((self.root / "bad").exists())
        (self.files / "media/preview.jpg").unlink()
        incomplete = self.root / "incomplete"
        self.call(*backup[:-1], incomplete, success=False)
        self.assertFalse((incomplete / "SHA256SUMS").exists())


if __name__ == "__main__":
    unittest.main()
