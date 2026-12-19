"""E3.5 versioned, provenance-preserving symbolic world model.

Only direct observations are ingested. Context-specific queries can disambiguate
observations; context-free conflicting values remain explicitly ambiguous.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
import hashlib
import json
import sqlite3
from pathlib import Path
from typing import Iterable

from .development import Observation


@dataclass(frozen=True)
class WorldBelief:
    subject: str
    relation: str
    status: str
    values: tuple[str, ...]
    evidence: tuple[dict[str, object], ...]
    version: int


class WorldModelMemory:
    """Append-only versioned world facts, preserving context and raw provenance."""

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
                CREATE TABLE IF NOT EXISTS world_model_versions (
                    version INTEGER PRIMARY KEY,
                    parent_version INTEGER,
                    created_at TEXT NOT NULL DEFAULT
                        (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
                )
            """)
            db.execute("""
                CREATE TABLE IF NOT EXISTS world_model_episodes (
                    episode_id TEXT PRIMARY KEY,
                    content_hash TEXT NOT NULL,
                    introduced_version INTEGER NOT NULL
                        REFERENCES world_model_versions(version)
                )
            """)
            db.execute("""
                CREATE TABLE IF NOT EXISTS world_model_facts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    introduced_version INTEGER NOT NULL
                        REFERENCES world_model_versions(version),
                    episode_id TEXT NOT NULL
                        REFERENCES world_model_episodes(episode_id),
                    subject TEXT NOT NULL,
                    relation TEXT NOT NULL,
                    value TEXT NOT NULL,
                    context_json TEXT NOT NULL,
                    evidence_source TEXT NOT NULL,
                    confidence REAL NOT NULL CHECK(confidence >= 0 AND confidence <= 1)
                )
            """)
            db.execute("""
                CREATE INDEX IF NOT EXISTS idx_world_model_lookup
                ON world_model_facts(subject, relation, introduced_version)
            """)
            db.execute(
                "INSERT OR IGNORE INTO world_model_versions(version, parent_version) VALUES (0, NULL)"
            )

    @staticmethod
    def _fingerprint(observations: list[Observation]) -> str:
        payload = sorted(
            (asdict(item) for item in observations),
            key=lambda item: (
                item["subject"], item["feature"], item["value"],
                item["evidence_source"], item["confidence"],
            ),
        )
        return hashlib.sha256(
            json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
        ).hexdigest()

    def ingest_episode(self, observations: Iterable[Observation]) -> bool:
        """Append one complete observed episode as a new model version."""
        items = list(observations)
        if not items:
            raise ValueError("world-model episode must contain observations")
        if any(not isinstance(item, Observation) for item in items):
            raise TypeError("world-model input must contain Observation values")
        episode_ids = {item.episode_id for item in items}
        if len(episode_ids) != 1:
            raise ValueError("all observations must share one episode_id")
        episode_id = next(iter(episode_ids))
        fingerprint = self._fingerprint(items)

        by_subject: dict[str, list[Observation]] = {}
        for item in items:
            by_subject.setdefault(item.subject, []).append(item)

        with self._connect() as db:
            existing = db.execute(
                "SELECT content_hash FROM world_model_episodes WHERE episode_id = ?",
                (episode_id,),
            ).fetchone()
            if existing:
                if existing["content_hash"] != fingerprint:
                    raise ValueError("episode_id already exists with different observations")
                return False

            current = int(db.execute(
                "SELECT MAX(version) FROM world_model_versions"
            ).fetchone()[0])
            next_version = current + 1
            db.execute(
                "INSERT INTO world_model_versions(version, parent_version) VALUES (?, ?)",
                (next_version, current),
            )
            db.execute(
                """INSERT INTO world_model_episodes
                   (episode_id, content_hash, introduced_version) VALUES (?, ?, ?)""",
                (episode_id, fingerprint, next_version),
            )

            facts = []
            for item in items:
                context = {
                    other.feature: other.value
                    for other in by_subject[item.subject]
                    if other.feature != item.feature
                }
                facts.append((
                    next_version, episode_id, item.subject, item.feature, item.value,
                    json.dumps(context, sort_keys=True, separators=(",", ":")),
                    item.evidence_source, item.confidence,
                ))
            db.executemany(
                """INSERT INTO world_model_facts
                   (introduced_version, episode_id, subject, relation, value,
                    context_json, evidence_source, confidence)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                facts,
            )
        return True

    def current_version(self) -> int:
        with self._connect() as db:
            return int(db.execute(
                "SELECT MAX(version) FROM world_model_versions"
            ).fetchone()[0])

    def belief(
        self,
        subject: str,
        relation: str,
        *,
        context: dict[str, str] | None = None,
        version: int | None = None,
    ) -> WorldBelief:
        if not isinstance(subject, str) or not subject.strip():
            raise ValueError("subject is required")
        if not isinstance(relation, str) or not relation.strip():
            raise ValueError("relation is required")
        if context is not None and (
            not isinstance(context, dict)
            or any(not isinstance(k, str) or not k.strip()
                   or not isinstance(v, str) or not v.strip()
                   for k, v in context.items())
        ):
            raise ValueError("context must map non-empty strings to non-empty strings")
        current = self.current_version()
        selected_version = current if version is None else version
        if (isinstance(selected_version, bool) or not isinstance(selected_version, int)
                or selected_version < 0 or selected_version > current):
            raise ValueError("version must be an existing non-negative model version")

        query = """SELECT * FROM world_model_facts
                   WHERE subject = ? AND relation = ? AND introduced_version <= ?"""
        parameters: list[object] = [subject, relation, selected_version]
        if context is not None:
            query += " AND context_json = ?"
            parameters.append(json.dumps(context, sort_keys=True, separators=(",", ":")))
        query += " ORDER BY introduced_version, id"
        with self._connect() as db:
            rows = db.execute(query, parameters).fetchall()
        evidence = tuple(dict(row) for row in rows)
        values = tuple(sorted({str(row["value"]) for row in rows}))
        status = "unknown" if not values else ("known" if len(values) == 1 else "ambiguous")
        return WorldBelief(
            subject=subject,
            relation=relation,
            status=status,
            values=values,
            evidence=evidence,
            version=selected_version,
        )

    def summary(self) -> dict[str, int]:
        with self._connect() as db:
            version = int(db.execute(
                "SELECT MAX(version) FROM world_model_versions"
            ).fetchone()[0])
            episodes = int(db.execute(
                "SELECT COUNT(*) FROM world_model_episodes"
            ).fetchone()[0])
            facts = int(db.execute(
                "SELECT COUNT(*) FROM world_model_facts WHERE introduced_version <= ?",
                (version,),
            ).fetchone()[0])
            conflicts = int(db.execute(
                """SELECT COUNT(*) FROM (
                     SELECT subject, relation
                     FROM world_model_facts WHERE introduced_version <= ?
                     GROUP BY subject, relation
                     HAVING COUNT(DISTINCT value) > 1
                   )""",
                (version,),
            ).fetchone()[0])
        return {
            "version": version,
            "episodes": episodes,
            "observed_facts": facts,
            "ambiguous_subject_relations": conflicts,
        }
