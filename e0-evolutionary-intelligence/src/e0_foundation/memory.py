"""SQLite memory for append-only experiences, learned facts, predictions, and agent state."""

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
            db.execute("""
                CREATE TABLE IF NOT EXISTS learned_facts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    concept TEXT NOT NULL,
                    value TEXT NOT NULL,
                    evidence_source TEXT NOT NULL,
                    confidence REAL NOT NULL CHECK(confidence >= 0 AND confidence <= 1),
                    learned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
                )
            """)
            db.execute("""
                CREATE INDEX IF NOT EXISTS idx_learned_facts_concept
                ON learned_facts(concept, id DESC)
            """)
            db.execute("""
                CREATE TABLE IF NOT EXISTS agent_state (
                    state_key TEXT PRIMARY KEY,
                    state_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
                )
            """)
            db.execute("""
                CREATE TABLE IF NOT EXISTS prediction_trials (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    observed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
                    context TEXT NOT NULL,
                    predicted_success_probability REAL NOT NULL
                        CHECK(predicted_success_probability >= 0
                              AND predicted_success_probability <= 1),
                    success INTEGER NOT NULL CHECK(success IN (0, 1))
                )
            """)
            db.execute("""
                CREATE INDEX IF NOT EXISTS idx_prediction_trials_context
                ON prediction_trials(context, id)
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

    def remember_fact(
        self, *, concept: str, value: str, evidence_source: str, confidence: float
    ) -> int:
        if not all(item.strip() for item in (concept, value, evidence_source)):
            raise ValueError("concept, value, and evidence_source are required")
        if not 0.0 <= confidence <= 1.0:
            raise ValueError("confidence must be between 0 and 1")
        with self._connect() as db:
            cursor = db.execute(
                """INSERT INTO learned_facts(concept, value, evidence_source, confidence)
                   VALUES (?, ?, ?, ?)""",
                (concept, value, evidence_source, confidence),
            )
            return int(cursor.lastrowid)

    def learned_fact(self, concept: str, minimum_confidence: float = 0.8) -> dict[str, Any] | None:
        if not 0.0 <= minimum_confidence <= 1.0:
            raise ValueError("minimum_confidence must be between 0 and 1")
        with self._connect() as db:
            row = db.execute(
                """SELECT * FROM learned_facts
                   WHERE concept = ? AND confidence >= ?
                   ORDER BY id DESC LIMIT 1""",
                (concept, minimum_confidence),
            ).fetchone()
        return dict(row) if row else None

    def learned_concepts(self, minimum_confidence: float = 0.8) -> list[str]:
        if not 0.0 <= minimum_confidence <= 1.0:
            raise ValueError("minimum_confidence must be between 0 and 1")
        with self._connect() as db:
            rows = db.execute(
                """SELECT concept, MAX(id) AS latest_id FROM learned_facts
                   WHERE confidence >= ? GROUP BY concept ORDER BY latest_id""",
                (minimum_confidence,),
            ).fetchall()
        return [str(row["concept"]) for row in rows]

    def remember_prediction(
        self, *, context: str, predicted_success_probability: float, success: bool
    ) -> int:
        if not context.strip():
            raise ValueError("context is required")
        if not 0.0 <= predicted_success_probability <= 1.0:
            raise ValueError("predicted_success_probability must be between 0 and 1")
        if not isinstance(success, bool):
            raise TypeError("success must be a bool")
        with self._connect() as db:
            cursor = db.execute(
                """INSERT INTO prediction_trials
                   (context, predicted_success_probability, success)
                   VALUES (?, ?, ?)""",
                (context, predicted_success_probability, int(success)),
            )
            return int(cursor.lastrowid)

    def prediction_trials(self, context: str | None = None) -> list[dict[str, Any]]:
        with self._connect() as db:
            if context is None:
                rows = db.execute(
                    "SELECT * FROM prediction_trials ORDER BY id"
                ).fetchall()
            else:
                rows = db.execute(
                    "SELECT * FROM prediction_trials WHERE context = ? ORDER BY id",
                    (context,),
                ).fetchall()
        return [dict(row) for row in rows]

    def save_state(self, state: dict[str, Any]) -> None:
        with self._connect() as db:
            db.execute(
                """INSERT INTO agent_state(state_key, state_json)
                   VALUES ('current', ?)
                   ON CONFLICT(state_key) DO UPDATE SET
                     state_json = excluded.state_json,
                     updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')""",
                (json.dumps(state, sort_keys=True),),
            )

    def load_state(self) -> dict[str, Any] | None:
        with self._connect() as db:
            row = db.execute(
                "SELECT state_json FROM agent_state WHERE state_key = 'current'"
            ).fetchone()
        return json.loads(row["state_json"]) if row else None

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
