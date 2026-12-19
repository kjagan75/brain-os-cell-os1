"""SQLite persistence for asserted relational facts and derived proof records.

Asserted observations and inferred conclusions are stored separately. Inference is
always recomputed from asserted premises; derived rows are never used as premises.
"""
from __future__ import annotations

import math
import sqlite3
from pathlib import Path

from .reasoning import DerivedFact, KnowledgeFact, compose_relation

RULE_VERSION = "two_edge_relation_composition/v1"


class RelationalMemory:
    """Small append-only relational store with explicit inference provenance."""

    def __init__(self, path: str | Path = "e0_relational.sqlite3") -> None:
        self.path = str(path)
        self._initialise()

    def _connect(self) -> sqlite3.Connection:
        db = sqlite3.connect(self.path)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        return db

    def _initialise(self) -> None:
        with self._connect() as db:
            db.execute("""
                CREATE TABLE IF NOT EXISTS asserted_facts (
                    evidence_id TEXT PRIMARY KEY,
                    subject TEXT NOT NULL CHECK(length(trim(subject)) > 0),
                    relation TEXT NOT NULL CHECK(length(trim(relation)) > 0),
                    object TEXT NOT NULL CHECK(length(trim(object)) > 0),
                    confidence REAL NOT NULL CHECK(confidence >= 0 AND confidence <= 1),
                    asserted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
                )
            """)
            db.execute("""
                CREATE INDEX IF NOT EXISTS idx_asserted_facts_lookup
                ON asserted_facts(subject, relation, object)
            """)
            db.execute("""
                CREATE TABLE IF NOT EXISTS derived_facts (
                    subject TEXT NOT NULL,
                    relation TEXT NOT NULL,
                    object TEXT NOT NULL,
                    premise_1 TEXT NOT NULL REFERENCES asserted_facts(evidence_id),
                    premise_2 TEXT NOT NULL REFERENCES asserted_facts(evidence_id),
                    confidence REAL NOT NULL CHECK(confidence >= 0 AND confidence <= 1),
                    rule_version TEXT NOT NULL,
                    derived_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
                    PRIMARY KEY(subject, relation, object, premise_1, premise_2, rule_version),
                    CHECK(premise_1 <> premise_2)
                )
            """)
            db.execute("""
                CREATE INDEX IF NOT EXISTS idx_derived_facts_lookup
                ON derived_facts(subject, relation, object)
            """)

    def add_fact(self, fact: KnowledgeFact) -> None:
        """Append one asserted fact; duplicate evidence IDs fail without overwriting."""
        self.add_facts((fact,))

    def add_facts(self, facts: tuple[KnowledgeFact, ...] | list[KnowledgeFact]) -> None:
        """Append a batch atomically, using one SQLite transaction."""
        if not isinstance(facts, (tuple, list)):
            raise TypeError("facts must be a tuple or list of KnowledgeFact values")
        if any(not isinstance(fact, KnowledgeFact) for fact in facts):
            raise TypeError("facts must contain KnowledgeFact values")
        with self._connect() as db:
            db.executemany(
                """INSERT INTO asserted_facts
                   (evidence_id, subject, relation, object, confidence)
                   VALUES (?, ?, ?, ?, ?)""",
                [(fact.evidence_id, fact.subject, fact.relation, fact.object, fact.confidence)
                 for fact in facts],
            )

    def asserted_facts(self) -> tuple[KnowledgeFact, ...]:
        with self._connect() as db:
            rows = db.execute(
                """SELECT subject, relation, object, evidence_id, confidence
                   FROM asserted_facts ORDER BY evidence_id"""
            ).fetchall()
        return tuple(KnowledgeFact(
            subject=row["subject"], relation=row["relation"], object=row["object"],
            evidence_id=row["evidence_id"], confidence=float(row["confidence"]),
        ) for row in rows)

    def derive(
        self, *, input_relation: str, output_relation: str,
        min_confidence: float = 0.0,
    ) -> tuple[DerivedFact, ...]:
        """Infer from asserted premises and atomically persist each proof record."""
        if (isinstance(min_confidence, bool)
                or not isinstance(min_confidence, (int, float))
                or not math.isfinite(min_confidence)
                or not 0.0 <= min_confidence <= 1.0):
            raise ValueError("min_confidence must be finite and between 0 and 1")
        facts = self.asserted_facts()
        inferred = compose_relation(
            facts, input_relation=input_relation, output_relation=output_relation,
            min_confidence=min_confidence,
        )
        with self._connect() as db:
            for item in inferred:
                db.execute(
                    """INSERT OR IGNORE INTO derived_facts
                       (subject, relation, object, premise_1, premise_2,
                        confidence, rule_version)
                       VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (item.subject, item.relation, item.object,
                     item.evidence_ids[0], item.evidence_ids[1],
                     item.confidence, RULE_VERSION),
                )
        return inferred

    def derived_facts(self) -> tuple[dict[str, object], ...]:
        """Return persisted conclusions with their exact premise identifiers."""
        with self._connect() as db:
            rows = db.execute(
                """SELECT subject, relation, object, premise_1, premise_2,
                          confidence, rule_version, derived_at
                   FROM derived_facts
                   ORDER BY subject, relation, object, premise_1, premise_2"""
            ).fetchall()
        return tuple(dict(row) for row in rows)

    def find_asserted(
        self, *, subject: str, relation: str, object: str | None = None,
    ) -> tuple[KnowledgeFact, ...]:
        """Exact subject/relation recall, optionally constrained by object."""
        with self._connect() as db:
            if object is None:
                rows = db.execute(
                    """SELECT subject, relation, object, evidence_id, confidence
                       FROM asserted_facts WHERE subject = ? AND relation = ?
                       ORDER BY evidence_id""", (subject, relation),
                ).fetchall()
            else:
                rows = db.execute(
                    """SELECT subject, relation, object, evidence_id, confidence
                       FROM asserted_facts
                       WHERE subject = ? AND relation = ? AND object = ?
                       ORDER BY evidence_id""", (subject, relation, object),
                ).fetchall()
        return tuple(KnowledgeFact(
            subject=row["subject"], relation=row["relation"], object=row["object"],
            evidence_id=row["evidence_id"], confidence=float(row["confidence"]),
        ) for row in rows)
