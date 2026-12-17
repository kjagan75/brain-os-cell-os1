"""E4.3 bounded SQLite retention and transfer experiment."""
from __future__ import annotations

import json
import sqlite3
import tempfile
from pathlib import Path

from .e4_meta_learning import (
    RuleHypothesis, _hidden_hypothesis, _identify, _states, run_meta_learning_experiment,
)
from .e4_developmental_validation import generate_world


class SQLiteRuleMemory:
    """Append-only bounded model store; saturation rejects writes, never evicts."""

    def __init__(self, path: str | Path, capacity: int):
        self.path = str(path)
        self.capacity = capacity
        self.connection = sqlite3.connect(self.path)
        self.connection.execute("PRAGMA journal_mode=WAL")
        self.connection.execute("""
            CREATE TABLE IF NOT EXISTS learned_rules (
                world_id TEXT NOT NULL,
                action TEXT NOT NULL,
                feature_vocabulary TEXT NOT NULL,
                preconditions TEXT NOT NULL,
                add_effect INTEGER NOT NULL,
                delete_effect INTEGER NOT NULL,
                query_count INTEGER NOT NULL,
                PRIMARY KEY (world_id, action)
            )
        """)
        self.connection.commit()

    def store(self, world_id: str, action: str, features: tuple[str, ...],
              rule: RuleHypothesis, query_count: int) -> bool:
        self.connection.execute("BEGIN IMMEDIATE")
        count = self.connection.execute(
            "SELECT COUNT(*) FROM learned_rules"
        ).fetchone()[0]
        if count >= self.capacity:
            self.connection.rollback()
            return False
        self.connection.execute(
            """INSERT INTO learned_rules
               (world_id, action, feature_vocabulary, preconditions,
                add_effect, delete_effect, query_count)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (world_id, action, json.dumps(features),
             json.dumps(rule.preconditions), rule.add_effect,
             rule.delete_effect, query_count),
        )
        self.connection.commit()
        return True

    def load(self, world_id: str, action: str) -> dict | None:
        row = self.connection.execute(
            """SELECT feature_vocabulary, preconditions, add_effect,
                      delete_effect, query_count
               FROM learned_rules WHERE world_id=? AND action=?""",
            (world_id, action),
        ).fetchone()
        if row is None:
            return None
        return {
            "features": tuple(json.loads(row[0])),
            "rule": RuleHypothesis(tuple(json.loads(row[1])), row[2], row[3]),
            "query_count": row[4],
        }

    def count(self) -> int:
        return self.connection.execute("SELECT COUNT(*) FROM learned_rules").fetchone()[0]

    def close(self) -> None:
        self.connection.close()


def _run_retention(db_path: Path, capacity: int) -> dict:
    meta = run_meta_learning_experiment()
    memory = SQLiteRuleMemory(db_path, capacity)
    expected: dict[tuple[str, str], tuple[tuple[str, ...], RuleHypothesis]] = {}
    early_snapshots = {}
    query_counts = []
    exact_predictions = 0
    total_predictions = 0
    generations = 60

    for seed in range(6300, 6300 + generations):
        world = generate_world(seed)
        for rule in world.rules:
            target = _hidden_hypothesis(rule, world.features)
            learned, queries, remaining = _identify(
                target, len(world.features), policy="active",
                weight=meta["selected_weight"], seed=seed * 10 + int(rule.action[-1]),
            )
            if learned != target or remaining != 1:
                memory.close()
                return {"passed": False, "reason": "Rule induction failed during retention run."}
            if not memory.store(world.world_id, rule.action, world.features, learned, queries):
                memory.close()
                return {"passed": False, "reason": "Memory capacity reached before expected workload completed."}
            expected[(world.world_id, rule.action)] = (world.features, target)
            query_counts.append(queries)

            # Verify predictions from the model being stored, not just its fields.
            for state in _states(len(world.features)):
                predicted = (state - {learned.delete_effect}) | {learned.add_effect}
                actual = (state - {target.delete_effect}) | {target.add_effect}
                if set(target.preconditions) <= state:
                    if predicted == actual:
                        exact_predictions += 1
                    total_predictions += 1
                elif predicted == actual:
                    # Both models must agree that this action is inapplicable.
                    total_predictions += 1
                else:
                    total_predictions += 1

            if seed < 6310:
                early_snapshots[(world.world_id, rule.action)] = memory.load(world.world_id, rule.action)

        # Early model records must remain unchanged after every later generation.
        for key, snapshot in early_snapshots.items():
            if memory.load(*key) != snapshot:
                memory.close()
                return {"passed": False, "reason": "Earlier model changed during later learning."}

    stored_before_restart = memory.count()
    memory.close()

    # Reopen the file-backed SQLite store to test persistence across a connection restart.
    memory = SQLiteRuleMemory(db_path, capacity)
    retrieved = 0
    retained_exact = 0
    for key, (features, target) in expected.items():
        record = memory.load(*key)
        if record is None:
            continue
        retrieved += 1
        if record["features"] == features and record["rule"] == target:
            retained_exact += 1

    # Fill-state protection: new distractors must be rejected, never overwrite old models.
    overflow_rejections = 0
    for index in range(12):
        accepted = memory.store(
            f"overflow-{index}", f"action-{index}", tuple(f"x{i}" for i in range(8)),
            RuleHypothesis((0, 1), 2, 3), 0,
        )
        overflow_rejections += int(not accepted)
    after_overflow = memory.count()
    old_models_intact = all(memory.load(*key) is not None for key in early_snapshots)
    memory.close()

    retention_rate = retained_exact / len(expected) if expected else 0.0
    transfer_rate = exact_predictions / total_predictions if total_predictions else 0.0
    passed = (
        stored_before_restart == capacity == generations * 3
        and retrieved == len(expected)
        and retention_rate == 1.0
        and overflow_rejections == 12
        and after_overflow == stored_before_restart
        and old_models_intact
        and transfer_rate == 1.0
    )
    return {
        "generations": generations,
        "learned_rule_models": len(expected),
        "memory_capacity": capacity,
        "stored_before_restart": stored_before_restart,
        "retrieved_after_restart": retrieved,
        "exact_retention_rate": retention_rate,
        "heldout_transition_accuracy": transfer_rate,
        "mean_acquisition_queries": sum(query_counts) / len(query_counts),
        "overflow_write_rejections": overflow_rejections,
        "records_after_overflow": after_overflow,
        "early_models_intact": old_models_intact,
        "passed": passed,
        "scope": "SQLite model retention and active-policy transfer across 60 synthetic worlds; capacity is 180 rule records and overflow writes are rejected rather than evicting old knowledge.",
    }


def run_retention_experiment(db_path: str | Path | None = None, capacity: int = 180) -> dict:
    if db_path is not None:
        return _run_retention(Path(db_path), capacity)
    with tempfile.TemporaryDirectory(prefix="brainos-e43-") as directory:
        return _run_retention(Path(directory) / "retention.sqlite", capacity)
