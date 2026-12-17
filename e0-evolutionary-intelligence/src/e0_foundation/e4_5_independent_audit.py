"""E4.5 independent closure audit using a separate transition evaluator."""
from __future__ import annotations

from .e4_developmental_validation import generate_world, learn_rule
from .e4_meta_learning import run_meta_learning_experiment
from .e4_3_retention import run_retention_experiment
from .e4_4_adversarial import run_adversarial_experiment


def _reference_transition(state: frozenset[str], pre: frozenset[str],
                          add: frozenset[str], delete: frozenset[str]):
    """Independent reference semantics; intentionally does not call learner helpers."""
    if not pre.issubset(state):
        return None
    return frozenset((set(state) - set(delete)) | set(add))


def _audit_e41() -> dict:
    worlds = [generate_world(seed) for seed in range(4100, 4112)]
    exact_rules = 0
    correct = 0
    total = 0
    for world in worlds:
        for hidden in world.rules:
            learned = learn_rule(hidden.action, world.demonstrations)
            if learned is None:
                continue
            if (learned.preconditions == hidden.preconditions
                    and learned.add_effects == hidden.add_effects
                    and learned.delete_effects == hidden.delete_effects):
                exact_rules += 1
            for mask in range(1 << len(world.features)):
                state = frozenset(
                    feature for index, feature in enumerate(world.features)
                    if mask & (1 << index)
                )
                expected = _reference_transition(
                    state, hidden.preconditions, hidden.add_effects, hidden.delete_effects
                )
                predicted = _reference_transition(
                    state, learned.preconditions, learned.add_effects, learned.delete_effects
                )
                correct += int(expected == predicted)
                total += 1
    expected_rules = len(worlds) * 3
    return {
        "worlds": len(worlds),
        "exact_rules": exact_rules,
        "expected_rules": expected_rules,
        "reference_transition_accuracy": correct / total if total else 0.0,
        "passed": exact_rules == expected_rules and correct == total,
    }


def run_independent_closure_audit() -> dict:
    e41 = _audit_e41()
    e42 = run_meta_learning_experiment()
    e43 = run_retention_experiment()
    e44 = run_adversarial_experiment()

    seed_sets = {
        "E4.1": set(range(4100, 4112)),
        "E4.2_calibration": set(range(5200, 5224)),
        "E4.2_evaluation": set(range(6200, 6260)),
        "E4.3": set(range(6300, 6360)),
        "E4.4_noise": set(range(6400, 6430)),
        "E4.4_shift": set(range(6500, 6512)),
        "E4.4_controls": {6601},
    }
    names = tuple(seed_sets)
    disjoint = all(
        seed_sets[left].isdisjoint(seed_sets[right])
        for i, left in enumerate(names) for right in names[i + 1:]
    )
    gates = {
        "E4.1_unfamiliar_rule_learning": e41["passed"],
        "E4.2_learning_efficiency": e42["passed"],
        "E4.3_bounded_retention_transfer": e43["passed"],
        "E4.4_adversarial_abstention": e44["passed"],
        "heldout_seed_partitions_disjoint": disjoint,
    }
    passed = all(gates.values())
    return {
        "milestone": "E4.5 independent closure audit",
        "gates": gates,
        "E4_1_reference_audit": e41,
        "E4_2_metrics": {
            "heldout_rule_tasks": e42["heldout_rule_tasks"],
            "active_mean_queries": e42["arms"]["calibrated_active"]["mean_queries_to_exact_rule"],
            "random_mean_queries": e42["arms"]["random"]["mean_queries_to_exact_rule"],
            "fixed_mean_queries": e42["arms"]["fixed"]["mean_queries_to_exact_rule"],
            "query_reduction_vs_random": e42["query_reduction_vs_random"],
            "query_reduction_vs_fixed": e42["query_reduction_vs_fixed"],
            "exact_identification_rate": e42["arms"]["calibrated_active"]["exact_identification_rate"],
            "heldout_transition_accuracy": e42["arms"]["calibrated_active"]["heldout_transition_accuracy"],
        },
        "E4_3_retention": e43,
        "E4_4_adversarial": e44,
        "seed_partitions": {name: [min(values), max(values)] for name, values in seed_sets.items()},
        "passed": passed,
        "status": "closed_scoped_prototype" if passed else "open",
        "limitations": [
            "Finite-state symbolic rules with known feature vocabularies and a declared hypothesis grammar.",
            "No open-ended ontology discovery, language grounding, continuous dynamics or physical-world validation.",
            "The E4.2 acquisition policy is active hypothesis-space search with a calibration-selected parameter, not a learned general-purpose neural meta-optimizer.",
            "SQLite retention is bounded to 180 rule records; overflow safely rejects new writes rather than solving unlimited memory.",
        ],
    }
