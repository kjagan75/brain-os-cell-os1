"""Independent E4.0-E4.5 developmental-learning validation.

A deliberately small finite-state rule-learning benchmark. It tests whether
rules can be inferred from demonstrations in genuinely different generated
worlds, whether learned rules survive later learning, and whether the learner
abstains on insufficient or contradictory evidence. It does NOT claim general
intelligence or physical-world learning.
"""
from __future__ import annotations

from dataclasses import dataclass
import random

from .e4_meta_learning import run_meta_learning_experiment


@dataclass(frozen=True)
class Transition:
    action: str
    before: frozenset[str]
    after: frozenset[str]


@dataclass(frozen=True)
class LearnedRule:
    action: str
    preconditions: frozenset[str]
    add_effects: frozenset[str]
    delete_effects: frozenset[str]
    support: int


@dataclass(frozen=True)
class HiddenRule:
    action: str
    preconditions: frozenset[str]
    add_effects: frozenset[str]
    delete_effects: frozenset[str]


@dataclass(frozen=True)
class GeneratedWorld:
    world_id: str
    features: tuple[str, ...]
    rules: tuple[HiddenRule, ...]
    demonstrations: tuple[Transition, ...]
    heldout_states: tuple[frozenset[str], ...]


def apply_rule(state: frozenset[str], rule: HiddenRule | LearnedRule):
    if not rule.preconditions <= state:
        return None
    if rule.delete_effects & rule.add_effects:
        return None
    return (state - rule.delete_effects) | rule.add_effects


def learn_rule(action: str, examples: tuple[Transition, ...],
               min_support: int = 4) -> LearnedRule | None:
    rows = tuple(x for x in examples if x.action == action)
    if len(rows) < min_support:
        return None
    deltas = tuple((x.after - x.before, x.before - x.after) for x in rows)
    # Effects are conditional on whether their literals are initially present:
    # add only when absent, delete only when present. Union across examples
    # recovers the lifted effect sets; overlap signals contradictory evidence.
    add_effects = frozenset().union(*(delta[0] for delta in deltas))
    delete_effects = frozenset().union(*(delta[1] for delta in deltas))
    if add_effects & delete_effects:
        return None
    preconditions = set(rows[0].before)
    for row in rows[1:]:
        preconditions.intersection_update(row.before)
    return LearnedRule(action, frozenset(preconditions), add_effects,
                       delete_effects, len(rows))


def generate_world(seed: int, *, feature_count: int = 8,
                   demonstrations_per_action: int = 14) -> GeneratedWorld:
    rng = random.Random(seed)
    # Each world has its own vocabulary and independently sampled action rules.
    features = tuple(f"w{seed}_f{i}" for i in range(feature_count))
    action_names = tuple(f"w{seed}_action{i}" for i in range(3))
    rules = []
    for action in action_names:
        pre = frozenset(rng.sample(features, 2))
        remaining = [x for x in features if x not in pre]
        add = frozenset({rng.choice(remaining)})
        remaining = [x for x in remaining if x not in add]
        delete = frozenset({rng.choice(remaining)})
        rules.append(HiddenRule(action, pre, add, delete))

    demonstrations = []
    heldout = []
    for rule in rules:
        variable_features = [x for x in features if x not in rule.preconditions]
        # Balanced contexts vary every non-precondition literal both ways.
        # This is essential: a delete effect must sometimes be present before
        # action, and an add effect must sometimes be absent.
        patterns = [tuple(False for _ in variable_features)]
        patterns.extend(tuple(i == j for i in range(len(variable_features)))
                        for j in range(len(variable_features)))
        patterns.append(tuple(True for _ in variable_features))
        patterns.extend(tuple(i != j for i in range(len(variable_features)))
                        for j in range(len(variable_features)))
        for pattern in patterns[:demonstrations_per_action]:
            before = frozenset(rule.preconditions |
                               {f for f, present in zip(variable_features, pattern) if present})
            after = apply_rule(before, rule)
            demonstrations.append(Transition(rule.action, before, after))
        for _ in range(12):
            state = set(rule.preconditions)
            state.update(x for x in variable_features if rng.random() < 0.5)
            heldout.append(frozenset(state))
    return GeneratedWorld(f"world-{seed}", features, tuple(rules),
                          tuple(demonstrations), tuple(heldout))


def evaluate_world(world: GeneratedWorld) -> dict:
    learned = tuple(learn_rule(rule.action, world.demonstrations)
                    for rule in world.rules)
    if any(rule is None for rule in learned):
        return {"world": world.world_id, "learned": False, "correct": 0,
                "total": len(world.heldout_states), "exact_rule_match": False}
    by_action = {x.action: x for x in learned}
    exact = all(
        by_action[hidden.action].preconditions == hidden.preconditions
        and by_action[hidden.action].add_effects == hidden.add_effects
        and by_action[hidden.action].delete_effects == hidden.delete_effects
        for hidden in world.rules
    )
    correct = 0
    for hidden in world.rules:
        learned_rule = by_action[hidden.action]
        for state in world.heldout_states:
            expected = apply_rule(state, hidden)
            predicted = apply_rule(state, learned_rule)
            if expected == predicted:
                correct += 1
    total = len(world.rules) * len(world.heldout_states)
    return {"world": world.world_id, "learned": True, "correct": correct,
            "total": total, "exact_rule_match": exact}


def run_e4_validation() -> dict:
    # Separate train/test world seeds; rules and vocabularies differ by world.
    worlds = [generate_world(seed) for seed in range(4100, 4112)]
    world_results = [evaluate_world(world) for world in worlds]
    e41_pass = all(x["learned"] and x["exact_rule_match"]
                   and x["correct"] == x["total"] for x in world_results)

    # E4.2 uses a separately calibrated active evidence-acquisition policy.
    # Calibration generations and held-out evaluation generations are disjoint.
    meta_result = run_meta_learning_experiment()
    e42_pass = meta_result["passed"]

    # E4.3: bounded SQLite model retention, restart and overflow validation.
    from .e4_3_retention import run_retention_experiment
    retention_result = run_retention_experiment()
    retention_pass = retention_result["passed"]

    # E4.4: noisy, spurious, contradictory and out-of-family evidence.
    from .e4_4_adversarial import run_adversarial_experiment
    adversarial_result = run_adversarial_experiment()
    e44_pass = adversarial_result["passed"]


    return {
        "milestone": "E4.0-E4.5",
        "E4_0_review": {
            "prior_claim_corrected": True,
            "finding": "Earlier six-family result reused shared action semantics; it did not test new environment rules.",
            "runtime_scope": "Existing E4 integration is simulation-only; action selection is not connected to a real executor.",
            "known_gap": "The integrated step receives the outcome argument at call time; temporal ordering is internal to the method, not enforced by an outcome-blind API.",
        },
        "E4_1_unfamiliar_rules": {
            "worlds": len(world_results), "exact_rule_transfer": sum(x["exact_rule_match"] for x in world_results),
            "heldout_transition_accuracy": sum(x["correct"] for x in world_results) / max(1, sum(x["total"] for x in world_results)),
            "passed": e41_pass, "per_world": world_results,
        },
        "E4_2_learning_efficiency": {
            **meta_result,
            "passed": e42_pass,
            "status": "passed_scoped" if e42_pass else "not_demonstrated",
        },
        "E4_3_retention_transfer": {
            **retention_result,
            "passed": retention_pass,
        },
        "E4_4_adversarial_failure": {
            **adversarial_result,
            "passed": e44_pass,
        },
        "E4_5_closure": {
            "repeatable_improvement_proven": e42_pass,
            "passed": e41_pass and e42_pass and retention_pass and e44_pass,
            "status": "open" if not (e41_pass and e42_pass and retention_pass and e44_pass) else "candidate_for_independent_signoff",
        },
        "scientific_scope": "Finite-state symbolic rule induction over generated worlds. No physical-world, language-grounding, open-ended causal-discovery, or AGI claim.",
    }


if __name__ == "__main__":
    import json
    print(json.dumps(run_e4_validation(), indent=2, sort_keys=True))
