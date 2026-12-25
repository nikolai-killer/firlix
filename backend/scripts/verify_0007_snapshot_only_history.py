"""Verify revision 0007 using an isolated, disposable local PostgreSQL 17 container.

From backend/: .venv/bin/python scripts/verify_0007_snapshot_only_history.py
Requires the postgres:17-alpine image to be cached locally; never pulls an image.
"""

import os
import subprocess
import sys
import time
from pathlib import Path
from uuid import uuid4

import sqlalchemy as sa

BACKEND = Path(__file__).resolve().parents[1]
LEGACY = "0006_retain_inventory_history"
SNAPSHOT_ONLY = "0007_snapshot_only_history"


def docker(*args: str) -> str:
    return subprocess.check_output(["docker", *args], text=True).strip()


def upgrade(url: str, revision: str) -> subprocess.CompletedProcess[str]:
    env = {
        **os.environ,
        "DATABASE_URL": url,
        "ENVIRONMENT": "test",
        "OPERATOR_USERNAME": "operator",
        "OPERATOR_PASSWORD_HASH": "$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQ$N3maV1chAqgPq9za7M6VfB6aUqaT3hEvp4Ew9dnb56I",
        "SESSION_SIGNING_KEY": "test-only-signing-key-32-bytes-long",
        "PUBLIC_FRONTEND_URL": "http://localhost:8080",
        "PUBLIC_API_URL": "http://localhost:8000",
        "TRUSTED_PROXY_CIDRS": "",
    }
    return subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", revision],
        cwd=BACKEND, env=env, text=True, capture_output=True, timeout=60,
    )


def verify(url: str) -> None:
    result = upgrade(url, LEGACY)
    assert result.returncode == 0, result.stderr
    engine = sa.create_engine(url)
    try:
        session_id, scan_id, receipt_id = uuid4(), uuid4(), uuid4()
        ids = {"session_id": session_id, "scan_id": scan_id, "receipt_id": receipt_id}
        with engine.begin() as conn:
            conn.execute(sa.text("INSERT INTO inventory_sessions (id, name) VALUES (:session_id, 'Test')"), ids)
            # No live catalog row exists for any of these historical item UUIDs.
            conn.execute(sa.text("""
                INSERT INTO scan_records (
                    id, session_id, client_request_id, scanned_ean, status, catalog_item_id,
                    company_name_at_scan, article_number_at_scan, description_at_scan, ean_at_scan, unit_price_at_scan, units
                ) VALUES (:scan_id, :session_id, :scan_id, '06042', 'matched', gen_random_uuid(),
                          'Supplier', NULL, 'Scan snapshot', '06042', 1.23, 1)
            """), ids)
            conn.execute(sa.text("""
                INSERT INTO imported_starting_counts VALUES
                    (:session_id, gen_random_uuid(), 'Supplier', 'A1', 'Alpha', '06042', 2, 100, 200),
                    (:session_id, gen_random_uuid(), 'Supplier', 'A1', 'Beta', '06042', 3, 200, 600),
                    (:session_id, gen_random_uuid(), 'Supplier', 'B2', 'Other', '06043', 1, 400, 400)
            """), ids)
            conn.execute(sa.text("""
                INSERT INTO count_correction_requests VALUES (:session_id, :receipt_id, gen_random_uuid(), 4)
            """), ids)

        result = upgrade(url, SNAPSHOT_ONLY)
        assert result.returncode != 0 and "1 matched scans are missing copied fields" in result.stderr, result.stderr
        with engine.begin() as conn:
            assert conn.scalar(sa.text("SELECT version_num FROM alembic_version")) == LEGACY
            assert "catalog_item_id" in {column["name"] for column in sa.inspect(conn).get_columns("scan_records")}
            conn.execute(sa.text("UPDATE scan_records SET article_number_at_scan = 'A1' WHERE id = :scan_id"), ids)

        result = upgrade(url, SNAPSHOT_ONLY)
        assert result.returncode == 0, result.stderr
        with engine.connect() as conn:
            inspector = sa.inspect(conn)
            assert conn.scalar(sa.text("SELECT version_num FROM alembic_version")) == SNAPSHOT_ONLY
            for table in ("scan_records", "imported_starting_counts", "count_correction_requests"):
                assert "catalog_item_id" not in {column["name"] for column in inspector.get_columns(table)}
            assert "previous_inventory_item_id" not in {column["name"] for column in inspector.get_columns("catalog_items")}
            assert "retired_catalog_item_identities" not in inspector.get_table_names()
            assert not any(fk["referred_table"] == "catalog_items" for fk in inspector.get_foreign_keys("scan_records"))
            scan = conn.execute(sa.text("""
                SELECT id, company_name_at_scan, article_number_at_scan, description_at_scan, ean_at_scan, unit_price_at_scan
                FROM scan_records
            """)).one()
            assert tuple(scan[:-1]) == (scan_id, "Supplier", "A1", "Scan snapshot", "06042")
            assert str(scan[-1]) == "1.23"
            counts = conn.execute(sa.text("""
                SELECT article_number, quantity, unit_price_cents, total_price_cents
                FROM imported_starting_counts ORDER BY article_number
            """)).all()
            assert counts == [("A1", 5, None, 800), ("B2", 1, 400, 400)]
            receipt = conn.execute(sa.text("""
                SELECT request_id, company_name, article_number, ean, quantity FROM count_correction_requests
            """)).one()
            assert receipt == (receipt_id, None, None, None, 4)
    finally:
        engine.dispose()


def main() -> None:
    password = uuid4().hex
    container = docker(
        "run", "--detach", "--rm", "--pull=never", "--publish", "127.0.0.1::5432",
        "--env", f"POSTGRES_PASSWORD={password}", "postgres:17-alpine",
    )
    try:
        port = docker("port", container, "5432/tcp").rsplit(":", 1)[1]
        url = f"postgresql+psycopg://postgres:{password}@127.0.0.1:{port}/postgres"
        engine = sa.create_engine(url, connect_args={"connect_timeout": 1})
        try:
            deadline = time.monotonic() + 60
            while True:
                try:
                    with engine.connect():
                        break
                except sa.exc.OperationalError:
                    if time.monotonic() >= deadline:
                        raise
                    time.sleep(0.5)
        finally:
            engine.dispose()
        verify(url)
    finally:
        docker("stop", container)
    print("Snapshot-only revision: guard, upgrade, and data preservation verified.")


if __name__ == "__main__":
    main()
