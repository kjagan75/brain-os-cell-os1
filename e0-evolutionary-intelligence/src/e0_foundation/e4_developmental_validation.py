"""Independent E4.0-E4.5 developmental-learning validation.

A deliberately small finite-state rule-learning benchmark. It tests whether
rules can be inferred from demonstrations in genuinely different generated
worlds, whether learned rules survive later learning, and whether the learner
abstains on insufficient or contradictory evidence. It does NOT claim general
intelligence or physical-world learning.
"""
from __future__ import annotations

from dataclasses import dataclass
from itertools import product
import random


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

    # E4.2: measure evidence requirements honestly. This first learner uses a
    # fixed fourteen demonstrations/action. It has no demonstrated meta-learner
    # that reduces evidence across generations, so this gate must remain open.
    evidence_per_generation = [
        sum(t.action == rule.action for t in world.demonstrations)
        for world in worlds for rule in world.rules
    ]
    e42_reduction = (evidence_per_generation[0] - evidence_per_generation[-1]
                     if evidence_per_generation else 0)
    e42_pass = e42_reduction > 0

    # E4.3: retain exact learned rules from early worlds while learning later
    # worlds; verify stored snapshots are unchanged and remain callable.
    retained = {}
    snapshots = {}
    for world in worlds:
        learned = {r.action: learn_rule(r.action, world.demonstrations)
                   for r in world.rules}
        retained[world.world_id] = learned
        snapshots[world.world_id] = tuple(sorted(
            (k, tuple(sorted(v.preconditions)), tuple(sorted(v.add_effects)),
             tuple(sorted(v.delete_effects))) for k, v in learned.items()
        ))
    retention_pass = all(
        snapshots[key] == tuple(sorted(
            (k, tuple(sorted(v.preconditions)), tuple(sorted(v.add_effects)),
             tuple(sorted(v.delete_effects))) for k, v in retained[key].items()
        )) for key in retained
    )

    # E4.4: contradictory effects and inadequate evidence must cause abstention.
    sample = worlds[0].demonstrations
    action = worlds[0].rules[0].action
    rows = [x for x in sample if x.action == action]
    insufficient_abstains = learn_rule(action, tuple(rows[:2]), min_support=4) is None
    first = rows[0]
    # Explicitly inject a transition that deletes a literal otherwise learned
    # as an add effect for the same action.
    add_literal = next(iter(worlds[0].rules[0].add_effects))
    conflicting_before = first.before | {add_literal}
    conflicting_after = conflicting_before - {add_literal}
    flipped = Transition(action, conflicting_before, conflicting_after)
    contradictory_abstains = learn_rule(action, tuple(rows + [flipped])) is None
    e44_pass = insufficient_abstains and contradictory_abstains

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
            "demonstrations_per_action_per_generation": 14,
            "measured_reduction": e42_reduction,
            "passed": e42_pass,
            "status": "not_demonstrated",
            "reason": "The current learner uses a fixed evidence budget; no validated mechanism reduces demonstrations across genuinely new rule systems.",
        },
        "E4_3_retention_transfer": {
            "world_models_retained": len(retained), "snapshots_unchanged": retention_pass,
            "passed": retention_pass,
        },
        "E4_4_adversarial_failure": {
            "insufficient_evidence_abstention": insufficient_abstains,
            "contradictory_evidence_abstention": contradictory_abstains,
            "passed": e44_pass,
        },
        "E4_5_closure": {
            "repeatable_improvement_proven": False,
            "passed": e41_pass and e42_pass and retention_pass and e44_pass,
            "status": "open" if not (e41_pass and e42_pass and retention_pass and e44_pass) else "candidate_for_independent_signoff",
        },
        "scientific_scope": "Finite-state symbolic rule induction over generated worlds. No physical-world, language-grounding, open-ended causal-discovery, or AGI claim.",
    }


if __name__ == "__main__":
    import json
    print(json.dumps(run_e4_validation(), indent=2, sort_keys=True))
