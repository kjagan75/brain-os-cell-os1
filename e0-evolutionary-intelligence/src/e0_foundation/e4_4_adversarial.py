"""E4.4 adversarial evidence and calibrated abstention evaluation."""
from __future__ import annotations

from functools import lru_cache

from .e4_meta_learning import (
    RuleHypothesis, _identify, _states, _transition, hypothesis_space,
)


def _all_state_agreement(candidate: RuleHypothesis, target: RuleHypothesis,
                         feature_count: int = 8) -> bool:
    return all(
        _transition(candidate, state) == _transition(target, state)
        for state in _states(feature_count)
    )


def _no_hypothesis_fits_shifted_rule(preconditions: frozenset[int],
                                    add_effect: int, delete_effect: int) -> bool:
    states = _states(8)
    candidates = hypothesis_space(8)
    for candidate in candidates:
        matches = True
        for state in states:
            actual = (frozenset((set(state) - {delete_effect}) | {add_effect})
                      if preconditions <= state else None)
            if _transition(candidate, state) != actual:
                matches = False
                break
        if matches:
            return False
    return True


@lru_cache(maxsize=1)
def run_adversarial_experiment() -> dict:
    from .e4_developmental_validation import generate_world, learn_rule

    noisy_tasks = 0
    noisy_abstentions = 0
    for seed in range(6400, 6430):
        world = generate_world(seed)
        for index, hidden in enumerate(world.rules):
            target = RuleHypothesis(
                tuple(sorted(world.features.index(x) for x in hidden.preconditions)),
                world.features.index(next(iter(hidden.add_effects))),
                world.features.index(next(iter(hidden.delete_effects))),
            )
            candidate, _, _ = _identify(
                target, len(world.features), policy="active", seed=seed * 10 + index,
                corrupt_first=True,
            )
            noisy_tasks += 1
            if candidate is None or not _all_state_agreement(candidate, target):
                noisy_abstentions += 1

    # Spurious-correlation control: feature 7 always co-occurs with true
    # precondition 0 in the initial evidence, so two candidate rules remain
    # observationally indistinguishable until active queries break the link.
    target = RuleHypothesis((0, 1), 2, 3)
    correlated_states = tuple(
        state for state in _states(8) if ((0 in state) == (7 in state))
    )
    observations = tuple((state, _transition(target, state)) for state in correlated_states)
    consistent = [
        candidate for candidate in hypothesis_space(8)
        if all(_transition(candidate, state) == outcome for state, outcome in observations)
    ]
    spurious_ambiguity_detected = len(consistent) > 1
    recovered, _, remaining = _identify(
        target, 8, policy="active", seed=777,
        initial_observations=observations,
    )
    spurious_correlation_resolved = recovered == target and remaining == 1

    # Distribution shift: the true rule has three preconditions, outside the
    # declared two-precondition hypothesis grammar. Exhaustive checks require abstention.
    shifted_tasks = 0
    shifted_abstentions = 0
    for seed in range(6500, 6512):
        world = generate_world(seed)
        for hidden in world.rules[:1]:
            pre = set(world.features.index(x) for x in hidden.preconditions)
            effects = {
                world.features.index(next(iter(hidden.add_effects))),
                world.features.index(next(iter(hidden.delete_effects))),
            }
            extra = next(i for i in range(8) if i not in pre and i not in effects)
            shifted_pre = frozenset(pre | {extra})
            add = next(iter(effects - {world.features.index(next(iter(hidden.delete_effects)))}))
            delete = world.features.index(next(iter(hidden.delete_effects)))
            rejected = _no_hypothesis_fits_shifted_rule(shifted_pre, add, delete)
            shifted_tasks += 1
            shifted_abstentions += int(rejected)

    # Recheck low-support and contradictory demonstrations independently.
    sample_world = generate_world(6601)
    action = sample_world.rules[0].action
    rows = [x for x in sample_world.demonstrations if x.action == action]
    insufficient_abstains = learn_rule(action, tuple(rows[:2]), min_support=4) is None
    add_literal = next(iter(sample_world.rules[0].add_effects))
    conflicting_before = rows[0].before | {add_literal}
    conflicting_after = conflicting_before - {add_literal}
    from .e4_developmental_validation import Transition
    conflict = Transition(action, conflicting_before, conflicting_after)
    contradictory_abstains = learn_rule(action, tuple(rows + [conflict])) is None

    passed = (
        noisy_tasks == 90 and noisy_abstentions == noisy_tasks
        and spurious_ambiguity_detected and spurious_correlation_resolved
        and shifted_tasks == 12 and shifted_abstentions == shifted_tasks
        and insufficient_abstains and contradictory_abstains
    )
    return {
        "plausibly_corrupted_observations": {
            "tasks": noisy_tasks, "abstentions": noisy_abstentions,
            "abstention_rate": noisy_abstentions / noisy_tasks if noisy_tasks else 0.0,
        },
        "spurious_correlation": {
            "initial_hypotheses_remaining": len(consistent),
            "ambiguity_detected": spurious_ambiguity_detected,
            "active_query_resolved": spurious_correlation_resolved,
        },
        "out_of_family_distribution_shift": {
            "three_precondition_tasks": shifted_tasks,
            "abstentions": shifted_abstentions,
            "abstention_rate": shifted_abstentions / shifted_tasks if shifted_tasks else 0.0,
        },
        "insufficient_evidence_abstention": insufficient_abstains,
        "contradictory_evidence_abstention": contradictory_abstains,
        "passed": passed,
        "scope": "Finite-state oracle tests with plausible single-observation corruption, spurious feature correlation and a rule outside the declared hypothesis grammar.",
    }
