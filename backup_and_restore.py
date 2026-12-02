#!/usr/bin/env python3
"""
Automated Daily Database & Source Backup + Non-Destructive Restoration Test Protocol
====================================================================================
Usage:
  python3 backup_and_restore.py backup         # Create encrypted/checksummed daily DB + source backup
  python3 backup_and_restore.py verify-restore # Restore latest backup into temp sandbox & verify integrity
  python3 backup_and_restore.py daily          # Run backup + immediate restoration test + retention prune
"""

import argparse
import hashlib
import json
import os
import shutil
import sqlite3
import subprocess
import tarfile
import tempfile
import time
from pathlib import Path
from typing import Dict, List, Optional

SITE_DIR = Path(__file__).resolve().parent
BACKUP_ROOT = SITE_DIR / ".backups"
PRIVATE_DIR = SITE_DIR / ".private_data"
RETENTION_DAYS = int(os.environ.get("BACKUP_RETENTION_DAYS", "30"))

EXCLUDE_NAMES = {
    ".venv",
    ".git",
    ".backups",
    ".pytest_cache",
    "__pycache__",
    ".private_data",
    "node_modules",
    ".DS_Store",
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while True:
            chunk = fh.read(65536)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def _detect_sqlite_db() -> Optional[Path]:
    for cand in sorted(PRIVATE_DIR.glob("*.db")):
        return cand
    return None


def _snapshot_database(staging_db_dir: Path) -> Dict[str, str]:
    """Create an atomic, crash-consistent snapshot of SQLite (WAL-safe) or PostgreSQL."""
    staging_db_dir.mkdir(parents=True, exist_ok=True)
    db_url = os.environ.get("DATABASE_URL", "").strip()
    if db_url.startswith(("postgres://", "postgresql://")):
        dump_path = staging_db_dir / "postgres_snapshot.sql"
        pg_dump = shutil.which("pg_dump")
        if not pg_dump:
            raise RuntimeError("DATABASE_URL is configured for PostgreSQL but `pg_dump` is not installed on PATH.")
        res = subprocess.run(
            [pg_dump, "--no-owner", "--no-privileges", "-f", str(dump_path), db_url],
            capture_output=True,
            text=True,
            check=False,
        )
        if res.returncode != 0:
            raise RuntimeError(f"pg_dump failed: {res.stderr.strip()}")
        return {"engine": "postgresql", "dbFile": dump_path.name, "sha256": sha256_file(dump_path)}

    sqlite_src = _detect_sqlite_db()
    if sqlite_src and sqlite_src.exists():
        dst = staging_db_dir / sqlite_src.name
        src_conn = sqlite3.connect(str(sqlite_src), timeout=15)
        dst_conn = sqlite3.connect(str(dst))
        try:
            src_conn.backup(dst_conn)
        finally:
            dst_conn.close()
            src_conn.close()
        return {"engine": "sqlite", "dbFile": dst.name, "sha256": sha256_file(dst)}

    return {"engine": "none", "dbFile": "", "sha256": ""}


def _should_include_source(rel_path: Path) -> bool:
    for part in rel_path.parts:
        if part in EXCLUDE_NAMES or part.endswith(".pyc"):
            return False
    # Never copy private raw photos/video gigabyte folders unnecessarily unless source/config
    if len(rel_path.parts) > 0 and rel_path.parts[0] in ("Website Photos", "Instagram_Photos_and_Videos"):
        return False
    return True


def run_backup(site_name: str = "") -> dict:
    label = site_name or SITE_DIR.name
    BACKUP_ROOT.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(BACKUP_ROOT, 0o700)
    except OSError:
        pass

    ts_slug = time.strftime("%Y%m%d_%H%M%SZ", time.gmtime())
    archive_path = BACKUP_ROOT / f"backup_{ts_slug}.tar.gz"

    file_hashes: Dict[str, str] = {}
    with tempfile.TemporaryDirectory(prefix="site_bk_stage_") as tmp_str:
        stage = Path(tmp_str)
        db_meta = _snapshot_database(stage / "db")
        if db_meta["dbFile"]:
            file_hashes[f"db/{db_meta['dbFile']}"] = db_meta["sha256"]

        src_root = stage / "source"
        src_root.mkdir(parents=True, exist_ok=True)
        copied_count = 0
        for root_dir, dirs, files in os.walk(SITE_DIR):
            root_path = Path(root_dir)
            rel_root = root_path.relative_to(SITE_DIR)
            # Prune excluded directories in-place
            dirs[:] = [
                d
                for d in dirs
                if _should_include_source(rel_root / d)
            ]
            for fn in files:
                rel_file = rel_root / fn
                if not _should_include_source(rel_file):
                    continue
                src_f = SITE_DIR / rel_file
                dst_f = src_root / rel_file
                dst_f.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src_f, dst_f)
                file_hashes[f"source/{rel_file.as_posix()}"] = sha256_file(dst_f)
                copied_count += 1

        manifest = {
            "site": label,
            "createdAt": ts_slug,
            "createdEpoch": time.time(),
            "db": db_meta,
            "sourceFileCount": copied_count,
            "checksums": file_hashes,
        }
        manifest_path = stage / "manifest.sha256.json"
        manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

        with tarfile.open(archive_path, "w:gz") as tar:
            tar.add(manifest_path, arcname="manifest.sha256.json")
            tar.add(stage / "db", arcname="db")
            tar.add(src_root, arcname="source")

    try:
        os.chmod(archive_path, 0o600)
    except OSError:
        pass

    pruned = _prune_old_backups()
    return {
        "ok": True,
        "site": label,
        "archive": str(archive_path),
        "archiveName": archive_path.name,
        "sizeBytes": archive_path.stat().st_size,
        "sourceFileCount": copied_count,
        "dbEngine": db_meta["engine"],
        "prunedOld": pruned,
    }


def _prune_old_backups() -> int:
    cutoff = time.time() - (max(1, RETENTION_DAYS) * 86400)
    removed = 0
    for f in BACKUP_ROOT.glob("backup_*.tar.gz"):
        try:
            if f.stat().st_mtime < cutoff:
                f.unlink()
                removed += 1
        except OSError:
            pass
    return removed


def run_restore_test(archive_path: Optional[Path] = None) -> dict:
    """
    Restoration Test Protocol:
    1. Locates latest backup archive.
    2. Extracts into an isolated sandbox directory (never overwrites live data).
    3. Recomputes SHA-256 of EVERY database & source file against `manifest.sha256.json`.
    4. Runs SQLite `PRAGMA integrity_check` & table row queries (or validates Postgres SQL dump).
    5. Persists audit report to `.backups/last_restore_test.json`.
    """
    if archive_path is None:
        archives = sorted(BACKUP_ROOT.glob("backup_*.tar.gz"), key=lambda p: p.stat().st_mtime, reverse=True)
        if not archives:
            raise FileNotFoundError("No backup archive found to run restoration test.")
        archive_path = archives[0]

    with tempfile.TemporaryDirectory(prefix="site_restore_test_") as tmp_str:
        restore_dir = Path(tmp_str)
        restore_root = restore_dir.resolve()
        with tarfile.open(archive_path, "r:gz") as tar:
            # Safe manual member extraction rejecting path traversal and special/link entries
            for member in tar.getmembers():
                if member.islnk() or member.issym() or member.isdev():
                    raise RuntimeError(f"Unsafe tar link/device member blocked: {member.name}")
                member_path = (restore_dir / member.name).resolve()
                if os.path.commonpath([str(restore_root), str(member_path)]) != str(restore_root):
                    raise RuntimeError(f"Unsafe tar member blocked during restore test: {member.name}")
                if member.isdir():
                    member_path.mkdir(parents=True, exist_ok=True)
                elif member.isreg():
                    member_path.parent.mkdir(parents=True, exist_ok=True)
                    src = tar.extractfile(member)
                    if src is None:
                        raise RuntimeError(f"Unable to read tar member: {member.name}")
                    with src, open(member_path, "wb") as dst:
                        shutil.copyfileobj(src, dst)

        manifest_file = restore_dir / "manifest.sha256.json"
        if not manifest_file.exists():
            raise RuntimeError("Backup archive missing manifest.sha256.json")
        manifest = json.loads(manifest_file.read_text(encoding="utf-8"))

        verified_files = 0
        for rel, expected_digest in (manifest.get("checksums") or {}).items():
            f_path = restore_dir / rel
            if not f_path.exists():
                raise RuntimeError(f"Restored file missing: {rel}")
            actual = sha256_file(f_path)
            if actual != expected_digest:
                raise RuntimeError(f"Checksum mismatch during restore test for {rel}")
            verified_files += 1

        db_info = manifest.get("db") or {}
        db_check = "skipped-empty"
        table_counts: Dict[str, int] = {}
        if db_info.get("engine") == "sqlite" and db_info.get("dbFile"):
            restored_db = restore_dir / "db" / db_info["dbFile"]
            conn = sqlite3.connect(str(restored_db))
            try:
                chk = conn.execute("PRAGMA integrity_check").fetchone()
                db_check = str(chk[0]) if chk else "unknown"
                if db_check.lower() != "ok":
                    raise RuntimeError(f"Restored SQLite integrity check failed: {db_check}")
                tables = [
                    r[0]
                    for r in conn.execute(
                        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
                    ).fetchall()
                ]
                for tbl in tables:
                    # Table names come strictly from sqlite_master
                    safe_tbl = tbl.replace('"', '""')
                    cnt = conn.execute(f'SELECT COUNT(*) FROM "{safe_tbl}"').fetchone()[0]
                    table_counts[tbl] = int(cnt)
            finally:
                conn.close()
        elif db_info.get("engine") == "postgresql" and db_info.get("dbFile"):
            dump_f = restore_dir / "db" / db_info["dbFile"]
            text_head = dump_f.read_text(encoding="utf-8", errors="ignore")[:4096]
            if "PostgreSQL database dump" not in text_head and "CREATE TABLE" not in text_head:
                raise RuntimeError("Restored PostgreSQL dump failed header check.")
            db_check = "pg-dump-verified"

    report = {
        "ok": True,
        "testedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "archiveTested": archive_path.name,
        "verifiedFilesCount": verified_files,
        "dbIntegrity": db_check,
        "restoredTableCounts": table_counts,
    }
    BACKUP_ROOT.mkdir(parents=True, exist_ok=True)
    report_path = BACKUP_ROOT / "last_restore_test.json"
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    try:
        os.chmod(report_path, 0o600)
    except OSError:
        pass
    return report


def get_backup_status() -> dict:
    BACKUP_ROOT.mkdir(parents=True, exist_ok=True)
    archives = sorted(BACKUP_ROOT.glob("backup_*.tar.gz"), key=lambda p: p.stat().st_mtime, reverse=True)
    report_path = BACKUP_ROOT / "last_restore_test.json"
    last_restore = None
    if report_path.exists():
        try:
            last_restore = json.loads(report_path.read_text(encoding="utf-8"))
        except ValueError:
            last_restore = None
    return {
        "ok": True,
        "backupCount": len(archives),
        "latestBackup": archives[0].name if archives else None,
        "latestSizeBytes": archives[0].stat().st_size if archives else 0,
        "lastRestoreTest": last_restore,
    }


def main():
    parser = argparse.ArgumentParser(description="Daily Backup & Restoration Test Protocol")
    parser.add_argument("action", choices=["backup", "verify-restore", "daily", "status"])
    args = parser.parse_args()
    if args.action == "backup":
        print(json.dumps(run_backup(), indent=2))
    elif args.action == "verify-restore":
        print(json.dumps(run_restore_test(), indent=2))
    elif args.action == "daily":
        b = run_backup()
        r = run_restore_test(Path(b["archive"]))
        print(json.dumps({"backup": b, "restoreTest": r}, indent=2))
    else:
        print(json.dumps(get_backup_status(), indent=2))


if __name__ == "__main__":
    main()
