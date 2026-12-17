"""Held-out structural evaluation for explicit two-edge relational composition.

This measures a supplied rule on fresh graph labels; it does not learn relation
semantics or infer the rule from examples.
"""
from __future__ import annotations

import random
import tempfile
from pathlib import Path
from typing import Any

from .reasoning import KnowledgeFact
from .relational_memory import RelationalMemory


def evaluate_held_out_graphs(*, seed_count: int = 20, cases_per_seed: int = 8) -> dict[str, Any]:
    """Compare direct asserted-fact recall with two-hop inference on generated graphs."""
    if isinstance(seed_count, bool) or not isinstance(seed_count, int) or seed_count < 2:
        raise ValueError("seed_count must be an integer of at least 2")
    if (isinstance(cases_per_seed, bool) or not isinstance(cases_per_seed, int)
            or cases_per_seed < 1):
        raise ValueError("cases_per_seed must be a positive integer")

    positive_total = seed_count * cases_per_seed
    negative_total = seed_count * cases_per_seed
    direct_tp = direct_fp = 0
    inferred_tp = inferred_fp = 0

    with tempfile.TemporaryDirectory(prefix="e0-heldout-graphs-") as directory:
        for seed in range(seed_count):
            rng = random.Random(20261217 + seed)
            db_path = Path(directory) / f"heldout-{seed}.sqlite3"
            store = RelationalMemory(db_path)
            facts: list[KnowledgeFact] = []
            positives: set[tuple[str, str]] = set()
            negatives: set[tuple[str, str]] = set()

            def label() -> str:
                return f"entity-{rng.getrandbits(48):012x}"

            def add(subject: str, relation: str, obj: str, evidence: str) -> None:
                facts.append(KnowledgeFact(subject, relation, obj, evidence))

            for case in range(cases_per_seed):
                start, middle, target = label(), label(), label()
                positives.add((start, target))
                add(start, "link", middle, f"s{seed}-p{case}-1")
                add(middle, "link", target, f"s{seed}-p{case}-2")

                # A disconnected edge and a wrong-relation edge are deliberate noise.
                noise_a, noise_b = label(), label()
                add(noise_a, "link", noise_b, f"s{seed}-n{case}-1")
                add(start, "unrelated", target, f"s{seed}-n{case}-2")

                negative_start, negative_middle, negative_target = label(), label(), label()
                negatives.add((negative_start, negative_target))
                add(negative_start, "link", negative_middle, f"s{seed}-q{case}-1")
                add(negative_middle, "wrong_relation", negative_target, f"s{seed}-q{case}-2")

            rng.shuffle(facts)
            for fact in facts:
                store.add_fact(fact)

            # Direct recall is intentionally restricted to asserted target-relation facts.
            for subject, obj in positives:
                if store.find_asserted(subject=subject, relation="two_hop", object=obj):
                    direct_tp += 1
            for subject, obj in negatives:
                if store.find_asserted(subject=subject, relation="two_hop", object=obj):
                    direct_fp += 1

            derived = store.derive(input_relation="link", output_relation="two_hop")
            predicted = {(fact.subject, fact.object) for fact in derived}
            inferred_tp += len(predicted & positives)
            inferred_fp += len(predicted & negatives)

    def metrics(tp: int, fp: int, positive_count: int, negative_count: int) -> dict[str, float | int]:
        fn = positive_count - tp
        tn = negative_count - fp
        precision = tp / (tp + fp) if tp + fp else 0.0
        recall = tp / positive_count
        specificity = tn / negative_count
        f1 = (2 * precision * recall / (precision + recall)) if precision + recall else 0.0
        return {
            "true_positive": tp, "false_positive": fp,
            "false_negative": fn, "true_negative": tn,
            "precision": precision, "recall": recall,
            "specificity": specificity, "f1": f1,
        }

    return {
        "protocol": "held-out entity labels; seeded graph generation; rule fixed before evaluation",
        "seed_count": seed_count,
        "cases_per_seed": cases_per_seed,
        "positive_queries": positive_total,
        "negative_queries": negative_total,
        "direct_asserted_recall": metrics(direct_tp, direct_fp, positive_total, negative_total),
        "two_hop_inference": metrics(inferred_tp, inferred_fp, positive_total, negative_total),
        "rule": "two asserted link edges sharing an intermediate entity derive two_hop",
        "rule_learned": False,
        "semantic_understanding_tested": False,
        "claim_scope": "structural composition sanity check only; not open-world or general reasoning",
    }
