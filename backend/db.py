"""The UnderCover database: SQLite, built from the records in data/."""

import json
import os
import sqlite3
from collections.abc import Iterator
from contextlib import closing
from pathlib import Path
from typing import Any

DATA = Path(__file__).resolve().parent.parent / "data"
DEFAULT_DB = Path(__file__).resolve().parent / "undercover.db"

SCHEMA = """
CREATE TABLE claims (
    claim_id TEXT PRIMARY KEY,
    position INTEGER NOT NULL,
    status TEXT NOT NULL,
    thread_id TEXT,
    record TEXT NOT NULL
);
CREATE TABLE policies (policy_id TEXT PRIMARY KEY, record TEXT NOT NULL);
CREATE TABLE customers (customer_id TEXT PRIMARY KEY, record TEXT NOT NULL);
CREATE TABLE plans (plan TEXT PRIMARY KEY, record TEXT NOT NULL);
CREATE TABLE handlers (handler_id TEXT PRIMARY KEY, record TEXT NOT NULL);
CREATE TABLE documents (name TEXT PRIMARY KEY, content TEXT NOT NULL);
CREATE TABLE decisions (
    claim_id TEXT PRIMARY KEY,
    thread_id TEXT NOT NULL,
    outcome TEXT NOT NULL,
    payout REAL NOT NULL,
    reason TEXT NOT NULL,
    policy_section TEXT NOT NULL,
    decided_at TEXT NOT NULL
);
CREATE TABLE payments (
    claim_id TEXT PRIMARY KEY,
    amount REAL NOT NULL,
    paid_at TEXT NOT NULL,
    signed_off_by TEXT
);
CREATE TABLE steps (
    step_id INTEGER PRIMARY KEY AUTOINCREMENT,
    claim_id TEXT NOT NULL,
    thread_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT NOT NULL,
    created_at TEXT NOT NULL
);
"""

RECORDS = [
    ("policies.json", "policy_id", "INSERT INTO policies VALUES (?, ?)"),
    ("customers.json", "customer_id", "INSERT INTO customers VALUES (?, ?)"),
    ("handlers.json", "handler_id", "INSERT INTO handlers VALUES (?, ?)"),
]


def db_path() -> Path:
    """Return the database's path: UNDERCOVER_DB if set, else backend/undercover.db."""
    return Path(os.getenv("UNDERCOVER_DB") or DEFAULT_DB)


def load(name: str) -> Any:
    """Load one JSON file from data/."""
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def build(path: Path) -> dict[str, int]:
    """Build a fresh database at path from data/ and count its records."""
    path.unlink(missing_ok=True)
    claims = load("claims.json")
    with closing(sqlite3.connect(path)) as conn, conn:
        conn.executescript(SCHEMA)
        conn.executemany(
            "INSERT INTO claims VALUES (?, ?, 'waiting', NULL, ?)",
            [
                (claim["claim_id"], position, json.dumps(claim))
                for position, claim in enumerate(claims, start=1)
            ],
        )
        counts = {"claims": len(claims)}
        for name, key, sql in RECORDS:
            rows = load(name)
            conn.executemany(sql, [(row[key], json.dumps(row)) for row in rows])
            counts[name.removesuffix(".json")] = len(rows)
        conn.executemany(
            "INSERT INTO plans VALUES (?, ?)",
            [(plan["plan"], json.dumps(plan)) for plan in load("plans.json")["plans"]],
        )
        conn.executemany(
            "INSERT INTO documents VALUES (?, ?)",
            [
                ("policy_wording", (DATA / "policy_wording.md").read_text("utf-8")),
                ("company", (DATA / "company.json").read_text("utf-8")),
            ],
        )
    return counts


def connect() -> Iterator[sqlite3.Connection]:
    """Open a connection for one request, building the database if missing."""
    path = db_path()
    if not path.exists():
        build(path)
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    with closing(conn):
        yield conn
