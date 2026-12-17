"""Early developmental learning: explicit observation classification and association.

This module learns episode-level co-occurrence statistics. It does not infer causation
or discover the meaning of its explicitly configured classification rules.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
import hashlib
import json
import math
import sqlite3
from pathlib import Path
from typing import Iterable


@dataclass(frozen=True)
class Observation:
    episode_id: str
    subject: str
    feature: str
    value: str
    evidence_source: str
    confidence: float = 1.0

    def __post_init__(self) -> None:
        for name in ("episode_id", "subject", "feature", "value", "evidence_source"):
            value = getattr(self, name)
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"{name} must be a non-empty string")
        if (isinstance(self.confidence, bool)
                or not isinstance(self.confidence, (int, float))
                or not math.isfinite(self.confidence)
                or not 0.0 <= self.confidence <= 1.0):
            raise ValueError("confidence must be a finite number between 0 and 1")


@dataclass(frozen=True)
class ClassifiedObservation:
    observation: Observation
    category: str


@dataclass(frozen=True)
class Association:
    category_a: str
    category_b: str
    episode_support: int
    source_episode_count: int
    conditional_frequency: float


class ObservationClassifier:
    """Classify observations only by explicit feature-to-category rules."""

    def __init__(self, feature_categories: dict[str, str]) -> None:
        if not isinstance(feature_categories, dict):
            raise TypeError("feature_categories must be a dictionary")
        for feature, category in feature_categories.items():
            if (not isinstance(feature, str) or not feature.strip()
                    or not isinstance(category, str) or not category.strip()):
                raise ValueError("classification rules require non-empty feature and category")
        self._rules = dict(feature_categories)

    def classify(self, observation: Observation) -> ClassifiedObservation:
        if not isinstance(observation, Observation):
            raise TypeError("observation must be an Observation")
        return ClassifiedObservation(
            observation=observation,
            category=self._rules.get(observation.feature, "unclassified"),
        )


class DevelopmentalMemory:
    """Durable episode memory and non-causal category co-occurrence statistics."""

    def __init__(self, path: str | Path = "e0_memory.sqlite3") -> None:
        self.path = str(path)
        self._initialise()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.path)
        connection.row_factory = sqlite3.Row
        return connection

    def _initialise(self) -> None:
        with self._connect() as db:
            db.execute("PRAGMA foreign_keys = ON")
            db.execute("""
                CREATE TABLE IF NOT EXISTS developmental_episodes (
                    episode_id TEXT PRIMARY KEY,
                    content_hash TEXT NOT NULL,
                    recorded_at TEXT NOT NULL DEFAULT
                        (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
                )
            """)
            db.execute("""
                CREATE TABLE IF NOT EXISTS developmental_observations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    episode_id TEXT NOT NULL REFERENCES developmental_episodes(episode_id),
                    subject TEXT NOT NULL,
                    feature TEXT NOT NULL,
                    value TEXT NOT NULL,
                    category TEXT NOT NULL,
                    evidence_source TEXT NOT NULL,
                    confidence REAL NOT NULL CHECK(confidence >= 0 AND confidence <= 1)
                )
            """)
            db.execute("""
                CREATE INDEX IF NOT EXISTS idx_developmental_observations_episode
                ON developmental_observations(episode_id)
            """)
            db.execute("""
                CREATE TABLE IF NOT EXISTS developmental_associations (
                    category_a TEXT NOT NULL,
                    category_b TEXT NOT NULL,
                    episode_support INTEGER NOT NULL CHECK(episode_support > 0),
                    PRIMARY KEY(category_a, category_b)
                )
            """)

    @staticmethod
    def _fingerprint(observations: list[ClassifiedObservation]) -> str:
        payload = [
            {
                **asdict(item.observation),
                "category": item.category,
            }
            for item in sorted(
                observations,
                key=lambda item: (
                    item.observation.subject, item.observation.feature,
                    item.observation.value, item.category,
                    item.observation.evidence_source, item.observation.confidence,
                ),
            )
        ]
        encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
        return hashlib.sha256(encoded).hexdigest()

    def record_episode(self, observations: Iterable[ClassifiedObservation]) -> bool:
        """Atomically persist an episode; exact retries are idempotent, changed retries fail."""
        items = list(observations)
        if not items:
            raise ValueError("an episode must contain at least one observation")
        if any(not isinstance(item, ClassifiedObservation) for item in items):
            raise TypeError("all episode values must be ClassifiedObservation instances")
        episode_ids = {item.observation.episode_id for item in items}
        if len(episode_ids) != 1:
            raise ValueError("all observations in an episode must share one episode_id")
        episode_id = next(iter(episode_ids))
        fingerprint = self._fingerprint(items)

        categories = sorted({
            item.category for item in items if item.category != "unclassified"
        })
        pairs = [
            (left, right)
            for left in categories
            for right in categories
            if left != right
        ]

        with self._connect() as db:
            db.execute("PRAGMA foreign_keys = ON")
            existing = db.execute(
                "SELECT content_hash FROM developmental_episodes WHERE episode_id = ?",
                (episode_id,),
            ).fetchone()
            if existing:
                if existing["content_hash"] != fingerprint:
                    raise ValueError("episode_id already exists with different observations")
                return False

            db.execute(
                "INSERT INTO developmental_episodes(episode_id, content_hash) VALUES (?, ?)",
                (episode_id, fingerprint),
            )
            db.executemany(
                """INSERT INTO developmental_observations
                   (episode_id, subject, feature, value, category, evidence_source, confidence)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                [
                    (
                        item.observation.episode_id,
                        item.observation.subject,
                        item.observation.feature,
                        item.observation.value,
                        item.category,
                        item.observation.evidence_source,
                        item.observation.confidence,
                    )
                    for item in items
                ],
            )
            db.executemany(
                """INSERT INTO developmental_associations(category_a, category_b, episode_support)
                   VALUES (?, ?, 1)
                   ON CONFLICT(category_a, category_b) DO UPDATE SET
                     episode_support = episode_support + 1""",
                pairs,
            )
        return True

    def observations(self, episode_id: str | None = None) -> list[dict[str, object]]:
        with self._connect() as db:
            if episode_id is None:
                rows = db.execute(
                    "SELECT * FROM developmental_observations ORDER BY id"
                ).fetchall()
            else:
                rows = db.execute(
                    """SELECT * FROM developmental_observations
                       WHERE episode_id = ? ORDER BY id""",
                    (episode_id,),
                ).fetchall()
        return [dict(row) for row in rows]

    def associations(self, *, minimum_support: int = 1) -> list[Association]:
        if (isinstance(minimum_support, bool) or not isinstance(minimum_support, int)
                or minimum_support < 1):
            raise ValueError("minimum_support must be a positive integer")
        with self._connect() as db:
            rows = db.execute(
                """SELECT category_a, category_b, episode_support
                   FROM developmental_associations
                   WHERE episode_support >= ?
                   ORDER BY category_a, category_b""",
                (minimum_support,),
            ).fetchall()
            source_counts = {
                row["category"]: row["episode_count"]
                for row in db.execute(
                    """SELECT category, COUNT(DISTINCT episode_id) AS episode_count
                       FROM developmental_observations
                       WHERE category != 'unclassified'
                       GROUP BY category"""
                ).fetchall()
            }
        result = []
        for row in rows:
            source_count = int(source_counts.get(row["category_a"], 0))
            support = int(row["episode_support"])
            result.append(Association(
                category_a=str(row["category_a"]),
                category_b=str(row["category_b"]),
                episode_support=support,
                source_episode_count=source_count,
                conditional_frequency=support / source_count if source_count else 0.0,
            ))
        return result

    def episode_count(self) -> int:
        with self._connect() as db:
            return int(db.execute(
                "SELECT COUNT(*) FROM developmental_episodes"
            ).fetchone()[0])


class DevelopmentalLearner:
    """Classify and remember one episode, then expose repeated co-occurrence."""

    def __init__(
        self, classifier: ObservationClassifier, memory: DevelopmentalMemory
    ) -> None:
        self.classifier = classifier
        self.memory = memory

    def observe_episode(self, observations: Iterable[Observation]) -> bool:
        classified = [self.classifier.classify(item) for item in observations]
        return self.memory.record_episode(classified)
