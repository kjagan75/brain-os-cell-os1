"""E3.2 ordered event sequences and first-order next-event pattern learning.

Transition frequencies are descriptive predictions, not causal rules. Evaluation
fits only on training sequences and scores on held-out sequences.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
import hashlib
import json
import math
import sqlite3
from pathlib import Path
from typing import Iterable, Sequence


@dataclass(frozen=True)
class TemporalEvent:
    episode_id: str
    position: int
    category: str
    evidence_source: str
    confidence: float = 1.0

    def __post_init__(self) -> None:
        for name in ("episode_id", "category", "evidence_source"):
            value = getattr(self, name)
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"{name} must be a non-empty string")
        if isinstance(self.position, bool) or not isinstance(self.position, int) or self.position < 0:
            raise ValueError("position must be a non-negative integer")
        if (isinstance(self.confidence, bool)
                or not isinstance(self.confidence, (int, float))
                or not math.isfinite(self.confidence)
                or not 0.0 <= self.confidence <= 1.0):
            raise ValueError("confidence must be a finite number between 0 and 1")


@dataclass(frozen=True)
class NextEventPrediction:
    previous_category: str
    predicted_category: str | None
    support: int
    outgoing_count: int
    confidence: float
    tied_candidates: tuple[str, ...]


class TemporalSequenceMemory:
    """Persist ordered episodes and their observed adjacent-category transitions."""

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
                CREATE TABLE IF NOT EXISTS temporal_episodes (
                    episode_id TEXT PRIMARY KEY,
                    content_hash TEXT NOT NULL,
                    recorded_at TEXT NOT NULL DEFAULT
                        (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
                )
            """)
            db.execute("""
                CREATE TABLE IF NOT EXISTS temporal_events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    episode_id TEXT NOT NULL REFERENCES temporal_episodes(episode_id),
                    position INTEGER NOT NULL CHECK(position >= 0),
                    category TEXT NOT NULL,
                    evidence_source TEXT NOT NULL,
                    confidence REAL NOT NULL CHECK(confidence >= 0 AND confidence <= 1),
                    UNIQUE(episode_id, position)
                )
            """)
            db.execute("""
                CREATE TABLE IF NOT EXISTS temporal_transitions (
                    category_before TEXT NOT NULL,
                    category_after TEXT NOT NULL,
                    occurrence_count INTEGER NOT NULL CHECK(occurrence_count > 0),
                    PRIMARY KEY(category_before, category_after)
                )
            """)

    @staticmethod
    def _fingerprint(events: list[TemporalEvent]) -> str:
        payload = [asdict(event) for event in events]
        encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
        return hashlib.sha256(encoded).hexdigest()

    def record_sequence(self, events: Iterable[TemporalEvent]) -> bool:
        """Atomically persist a contiguous ordered episode; exact replay is idempotent."""
        items = list(events)
        if not items:
            raise ValueError("a temporal episode must contain at least one event")
        if any(not isinstance(item, TemporalEvent) for item in items):
            raise TypeError("events must contain TemporalEvent values")
        episode_ids = {item.episode_id for item in items}
        if len(episode_ids) != 1:
            raise ValueError("all events must share one episode_id")
        ordered = sorted(items, key=lambda event: event.position)
        if [event.position for event in ordered] != list(range(len(ordered))):
            raise ValueError("event positions must be unique and contiguous from zero")
        episode_id = ordered[0].episode_id
        fingerprint = self._fingerprint(ordered)

        with self._connect() as db:
            existing = db.execute(
                "SELECT content_hash FROM temporal_episodes WHERE episode_id = ?",
                (episode_id,),
            ).fetchone()
            if existing:
                if existing["content_hash"] != fingerprint:
                    raise ValueError("episode_id already exists with different event sequence")
                return False
            db.execute(
                "INSERT INTO temporal_episodes(episode_id, content_hash) VALUES (?, ?)",
                (episode_id, fingerprint),
            )
            db.executemany(
                """INSERT INTO temporal_events
                   (episode_id, position, category, evidence_source, confidence)
                   VALUES (?, ?, ?, ?, ?)""",
                [
                    (event.episode_id, event.position, event.category,
                     event.evidence_source, event.confidence)
                    for event in ordered
                ],
            )
            transitions: dict[tuple[str, str], int] = {}
            for before, after in zip(ordered, ordered[1:]):
                pair = (before.category, after.category)
                transitions[pair] = transitions.get(pair, 0) + 1
            db.executemany(
                """INSERT INTO temporal_transitions
                   (category_before, category_after, occurrence_count)
                   VALUES (?, ?, ?)
                   ON CONFLICT(category_before, category_after) DO UPDATE SET
                     occurrence_count = occurrence_count + excluded.occurrence_count""",
                [(before, after, count) for (before, after), count in transitions.items()],
            )
        return True

    def events(self, episode_id: str | None = None) -> list[dict[str, object]]:
        with self._connect() as db:
            if episode_id is None:
                rows = db.execute(
                    "SELECT * FROM temporal_events ORDER BY episode_id, position"
                ).fetchall()
            else:
                rows = db.execute(
                    """SELECT * FROM temporal_events
                       WHERE episode_id = ? ORDER BY position""",
                    (episode_id,),
                ).fetchall()
        return [dict(row) for row in rows]

    def predict_next(self, category: str) -> NextEventPrediction:
        if not isinstance(category, str) or not category.strip():
            raise ValueError("category is required")
        with self._connect() as db:
            rows = db.execute(
                """SELECT category_after, occurrence_count
                   FROM temporal_transitions WHERE category_before = ?
                   ORDER BY occurrence_count DESC, category_after""",
                (category,),
            ).fetchall()
        if not rows:
            return NextEventPrediction(category, None, 0, 0, 0.0, ())
        maximum = int(rows[0]["occurrence_count"])
        tied = tuple(
            str(row["category_after"])
            for row in rows if int(row["occurrence_count"]) == maximum
        )
        total = sum(int(row["occurrence_count"]) for row in rows)
        return NextEventPrediction(
            previous_category=category,
            predicted_category=tied[0] if len(tied) == 1 else None,
            support=maximum,
            outgoing_count=total,
            confidence=maximum / total,
            tied_candidates=tied,
        )

    def episode_count(self) -> int:
        with self._connect() as db:
            return int(db.execute("SELECT COUNT(*) FROM temporal_episodes").fetchone()[0])


@dataclass(frozen=True)
class SequenceEvaluation:
    training_sequences: int
    held_out_sequences: int
    scored_transitions: int
    covered_transitions: int
    correct_predictions: int
    accuracy_when_covered: float | None
    coverage: float
    majority_baseline_accuracy: float | None
    predictions: tuple[dict[str, object], ...]
    claim_scope: str


class SequencePatternModel:
    """First-order transition-count model with deterministic abstention on ties."""

    def __init__(self) -> None:
        self._counts: dict[str, dict[str, int]] = {}

    def fit(self, sequences: Iterable[Sequence[str]]) -> None:
        counts: dict[str, dict[str, int]] = {}
        for sequence in sequences:
            values = tuple(sequence)
            if len(values) < 2:
                continue
            if any(not isinstance(value, str) or not value.strip() for value in values):
                raise ValueError("sequence categories must be non-empty strings")
            for before, after in zip(values, values[1:]):
                following = counts.setdefault(before, {})
                following[after] = following.get(after, 0) + 1
        self._counts = counts

    def predict_next(self, category: str) -> NextEventPrediction:
        if not isinstance(category, str) or not category.strip():
            raise ValueError("category is required")
        following = self._counts.get(category, {})
        if not following:
            return NextEventPrediction(category, None, 0, 0, 0.0, ())
        maximum = max(following.values())
        tied = tuple(sorted(value for value, count in following.items() if count == maximum))
        total = sum(following.values())
        return NextEventPrediction(
            previous_category=category,
            predicted_category=tied[0] if len(tied) == 1 else None,
            support=maximum,
            outgoing_count=total,
            confidence=maximum / total,
            tied_candidates=tied,
        )


def evaluate_next_event_predictions(
    training_sequences: Iterable[Sequence[str]],
    held_out_sequences: Iterable[Sequence[str]],
) -> SequenceEvaluation:
    """Evaluate a training-only transition model and majority baseline on held-out data."""
    training = [tuple(sequence) for sequence in training_sequences]
    held_out = [tuple(sequence) for sequence in held_out_sequences]
    if not training or not held_out:
        raise ValueError("training and held-out sequences must both be non-empty")
    model = SequencePatternModel()
    model.fit(training)

    global_counts: dict[str, int] = {}
    for sequence in training:
        for category in sequence[1:]:
            global_counts[category] = global_counts.get(category, 0) + 1
    majority = (
        sorted(global_counts, key=lambda value: (-global_counts[value], value))[0]
        if global_counts else None
    )

    predictions: list[dict[str, object]] = []
    covered = correct = baseline_correct = scored = 0
    for sequence_index, sequence in enumerate(held_out):
        if any(not isinstance(value, str) or not value.strip() for value in sequence):
            raise ValueError("held-out categories must be non-empty strings")
        for position in range(1, len(sequence)):
            actual = sequence[position]
            prediction = model.predict_next(sequence[position - 1])
            scored += 1
            if prediction.predicted_category is not None:
                covered += 1
                is_correct = prediction.predicted_category == actual
                correct += int(is_correct)
            else:
                is_correct = None
            baseline_correct += int(majority is not None and majority == actual)
            predictions.append({
                "sequence_index": sequence_index,
                "position": position,
                "previous_category": sequence[position - 1],
                "actual_next_category": actual,
                "predicted_next_category": prediction.predicted_category,
                "prediction_confidence": prediction.confidence,
                "abstained": prediction.predicted_category is None,
                "correct": is_correct,
            })
    return SequenceEvaluation(
        training_sequences=len(training),
        held_out_sequences=len(held_out),
        scored_transitions=scored,
        covered_transitions=covered,
        correct_predictions=correct,
        accuracy_when_covered=correct / covered if covered else None,
        coverage=covered / scored if scored else 0.0,
        majority_baseline_accuracy=baseline_correct / scored if scored else None,
        predictions=tuple(predictions),
        claim_scope="first-order transition-frequency prediction; training-only fit; not causal understanding",
    )


@dataclass(frozen=True)
class FrequentPattern:
    categories: tuple[str, ...]
    episode_support: int
    episode_count: int
    support_fraction: float


@dataclass(frozen=True)
class PatternEvaluation:
    training_sequences: int
    held_out_sequences: int
    discovered_patterns: tuple[FrequentPattern, ...]
    held_out_frequent_pattern_count: int
    true_positive_patterns: int
    false_positive_patterns: int
    missed_patterns: int
    precision: float | None
    recall: float | None
    f1: float | None
    claim_scope: str


class FrequentSequenceMiner:
    """Mine contiguous n-grams, counting each pattern at most once per episode."""

    def __init__(
        self, *, min_support: int = 2, min_length: int = 2, max_length: int = 3
    ) -> None:
        for name, value, minimum in (
            ("min_support", min_support, 1),
            ("min_length", min_length, 2),
            ("max_length", max_length, 2),
        ):
            if isinstance(value, bool) or not isinstance(value, int) or value < minimum:
                raise ValueError(f"{name} must be an integer >= {minimum}")
        if max_length < min_length:
            raise ValueError("max_length must be >= min_length")
        self.min_support = min_support
        self.min_length = min_length
        self.max_length = max_length
        self._episode_count = 0
        self._counts: dict[tuple[str, ...], int] = {}

    def fit(self, sequences: Iterable[Sequence[str]]) -> None:
        counts: dict[tuple[str, ...], int] = {}
        episode_count = 0
        for sequence in sequences:
            values = tuple(sequence)
            if any(not isinstance(value, str) or not value.strip() for value in values):
                raise ValueError("sequence categories must be non-empty strings")
            episode_count += 1
            patterns_in_episode: set[tuple[str, ...]] = set()
            for length in range(self.min_length, min(self.max_length, len(values)) + 1):
                for start in range(len(values) - length + 1):
                    patterns_in_episode.add(values[start:start + length])
            for pattern in patterns_in_episode:
                counts[pattern] = counts.get(pattern, 0) + 1
        self._episode_count = episode_count
        self._counts = counts

    @property
    def patterns(self) -> tuple[FrequentPattern, ...]:
        discovered = [
            FrequentPattern(
                categories=pattern,
                episode_support=count,
                episode_count=self._episode_count,
                support_fraction=count / self._episode_count if self._episode_count else 0.0,
            )
            for pattern, count in self._counts.items()
            if count >= self.min_support
        ]
        return tuple(sorted(
            discovered,
            key=lambda item: (-item.episode_support, len(item.categories), item.categories),
        ))


def evaluate_frequent_patterns(
    training_sequences: Iterable[Sequence[str]],
    held_out_sequences: Iterable[Sequence[str]],
    *,
    min_support: int = 2,
    min_length: int = 2,
    max_length: int = 3,
) -> PatternEvaluation:
    """Evaluate patterns mined from training episodes against held-out recurrence."""
    training = [tuple(sequence) for sequence in training_sequences]
    held_out = [tuple(sequence) for sequence in held_out_sequences]
    if not training or not held_out:
        raise ValueError("training and held-out sequences must both be non-empty")

    miner = FrequentSequenceMiner(
        min_support=min_support, min_length=min_length, max_length=max_length
    )
    miner.fit(training)
    discovered = {item.categories for item in miner.patterns}

    held_counts: dict[tuple[str, ...], int] = {}
    for sequence in held_out:
        if any(not isinstance(value, str) or not value.strip() for value in sequence):
            raise ValueError("held-out categories must be non-empty strings")
        patterns_in_episode: set[tuple[str, ...]] = set()
        for length in range(min_length, min(max_length, len(sequence)) + 1):
            for start in range(len(sequence) - length + 1):
                patterns_in_episode.add(sequence[start:start + length])
        for pattern in patterns_in_episode:
            held_counts[pattern] = held_counts.get(pattern, 0) + 1

    held_frequent = {
        pattern for pattern, count in held_counts.items() if count >= min_support
    }
    true_positive = len(discovered & held_frequent)
    false_positive = len(discovered - held_frequent)
    missed = len(held_frequent - discovered)
    precision = (
        true_positive / (true_positive + false_positive)
        if true_positive + false_positive else None
    )
    recall = (
        true_positive / (true_positive + missed)
        if true_positive + missed else None
    )
    f1 = (
        2 * precision * recall / (precision + recall)
        if precision is not None and recall is not None and precision + recall else None
    )
    return PatternEvaluation(
        training_sequences=len(training),
        held_out_sequences=len(held_out),
        discovered_patterns=tuple(miner.patterns),
        held_out_frequent_pattern_count=len(held_frequent),
        true_positive_patterns=true_positive,
        false_positive_patterns=false_positive,
        missed_patterns=missed,
        precision=precision,
        recall=recall,
        f1=f1,
        claim_scope="contiguous symbolic n-gram recurrence; train-only mining; not semantic or causal pattern understanding",
    )
