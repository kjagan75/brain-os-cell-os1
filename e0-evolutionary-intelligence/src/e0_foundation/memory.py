"""Small append-only SQLite experience store."""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Any


class ExperienceMemory:
    def __init__(self, path: str | Path = "e0_memory.sqlite3") -> None:
        self.path = str(path)
        self._initialise()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.path)
        connection.row_factory = sqlite3.Row
        return connection

    def _initialise(self) -> None:
        with self._connect() as db:
            db.execute("""
                CREATE TABLE IF NOT EXISTS experiences (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    observed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
                    context TEXT NOT NULL,
                    action TEXT NOT NULL,
                    outcome TEXT NOT NULL,
                    evidence_source TEXT NOT NULL,
                    confidence REAL NOT NULL CHECK(confidence >= 0 AND confidence <= 1),
                    metadata_json TEXT NOT NULL DEFAULT '{}'
                )
            """)

    def remember(
        self,
        *,
        context: str,
        action: str,
        outcome: str,
        evidence_source: str,
        confidence: float,
        metadata: dict[str, Any] | None = None,
    ) -> int:
        if not all(value.strip() for value in (context, action, outcome, evidence_source)):
            raise ValueError("context, action, outcome, and evidence_source are required")
        if not 0.0 <= confidence <= 1.0:
            raise ValueError("confidence must be between 0 and 1")
        with self._connect() as db:
            cursor = db.execute(
                """INSERT INTO experiences
                   (context, action, outcome, evidence_source, confidence, metadata_json)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (context, action, outcome, evidence_source, confidence,
                 json.dumps(metadata or {}, sort_keys=True)),
            )
            return int(cursor.lastrowid)

    def recent(self, limit: int = 20) -> list[dict[str, Any]]:
        if limit < 1:
            raise ValueError("limit must be positive")
        with self._connect() as db:
            rows = db.execute(
                "SELECT * FROM experiences ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()
        return [dict(row) for row in rows]

    def count(self) -> int:
        with self._connect() as db:
            return int(db.execute("SELECT COUNT(*) FROM experiences").fetchone()[0])
