"""E4.2 experience-calibrated active evidence acquisition.

The policy learns one acquisition hyperparameter on calibration generations,
then freezes it before evaluating genuinely new generated rule instances.
The hypothesis grammar is explicit: two preconditions, one add effect and one
delete effect over eight known features. Results are scoped to that grammar.
"""
from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from itertools import combinations
import random
import statistics



@dataclass(frozen=True)
class RuleHypothesis:
    preconditions: tuple[int, int]
    add_effect: int
    delete_effect: int


@dataclass(frozen=True)
class QueryResult:
    queries: int
    remaining_hypotheses: int
    exact: bool
    heldout_accuracy: float


def hypothesis_space(feature_count: int = 8) -> tuple[RuleHypothesis, ...]:
    hypotheses = []
    for pre in combinations(range(feature_count), 2):
        remaining = [i for i in range(feature_count) if i not in pre]
        for add in remaining:
            for delete in remaining:
                if delete != add:
                    hypotheses.append(RuleHypothesis(pre, add, delete))
    return tuple(hypotheses)


def _transition(hypothesis: RuleHypothesis, state: frozenset[int]):
    if not set(hypothesis.preconditions) <= state:
        return None
    return frozenset((set(state) - {hypothesis.delete_effect}) |
                     {hypothesis.add_effect})


def _hidden_hypothesis(rule, features: tuple[str, ...]) -> RuleHypothesis:
    return RuleHypothesis(
        tuple(sorted(features.index(x) for x in rule.preconditions)),
        features.index(next(iter(rule.add_effects))),
        features.index(next(iter(rule.delete_effects))),
    )


def _states(feature_count: int) -> tuple[frozenset[int], ...]:
    return tuple(frozenset(i for i in range(feature_count) if mask & (1 << i))
                 for mask in range(1 << feature_count))


@lru_cache(maxsize=4)
def _query_partitions(feature_count: int):
    hypotheses = hypothesis_space(feature_count)
    partitions = []
    for state in _states(feature_count):
        groups: dict[frozenset[int] | None, int] = {}
        for index, hypothesis in enumerate(hypotheses):
            outcome = _transition(hypothesis, state)
            groups[outcome] = groups.get(outcome, 0) | (1 << index)
        partitions.append((state, tuple(groups.items())))
    return hypotheses, tuple(partitions)


def _identify(
    target: RuleHypothesis,
    feature_count: int,
    *,
    policy: str,
    weight: float = 0.0,
    seed: int = 0,
    budget: int = 64,
    initial_observations: tuple[tuple[frozenset[int], frozenset[int] | None], ...] = (),
    corrupt_first: bool = False,
) -> tuple[RuleHypothesis | None, int, int]:
    hypotheses, partitions = _query_partitions(feature_count)
    partition_by_state = {state: groups for state, groups in partitions}
    all_states = [state for state, _ in partitions]
    if policy == "random":
        random.Random(seed).shuffle(all_states)
    elif policy == "fixed":
        full = frozenset(range(feature_count))
        all_states = ([frozenset()] +
                      [frozenset({i}) for i in range(feature_count)] +
                      [full] +
                      [full - {i} for i in range(feature_count)])
    elif policy != "active":
        raise ValueError(f"Unknown acquisition policy: {policy}")

    candidate_mask = (1 << len(hypotheses)) - 1
    used: set[frozenset[int]] = set()
    for observed_state, observed_outcome in initial_observations:
        used.add(observed_state)
        observed_mask = next(
            (mask for outcome, mask in partition_by_state[observed_state]
             if outcome == observed_outcome),
            0,
        )
        candidate_mask &= observed_mask
    queries = 0
    while candidate_mask.bit_count() > 1 and queries < budget:
        if policy == "active":
            best_state = None
            best_score = float("inf")
            candidate_count = candidate_mask.bit_count()
            for state in all_states:
                if state in used:
                    continue
                sizes = tuple((group_mask & candidate_mask).bit_count()
                              for _, group_mask in partition_by_state[state])
                sizes = tuple(size for size in sizes if size)
                expected_remaining = sum(size * size for size in sizes) / candidate_count
                score = expected_remaining + weight * max(sizes)
                if score < best_score:
                    best_score, best_state = score, state
            if best_state is None:
                break
            state = best_state
        else:
            state = next((candidate for candidate in all_states if candidate not in used), None)
            if state is None:
                break

        used.add(state)
        observed = _transition(target, state)
        if corrupt_first and queries == 0:
            decoy_outcome = next(
                (_transition(hypothesis, state) for hypothesis in hypotheses
                 if hypothesis != target and _transition(hypothesis, state) != observed),
                observed,
            )
            observed = decoy_outcome
        matching_mask = next(
            (mask for outcome, mask in partition_by_state[state] if outcome == observed),
            0,
        )
        candidate_mask &= matching_mask
        queries += 1
        if candidate_mask == 0:
            break

    remaining = candidate_mask.bit_count()
    if remaining == 1:
        lowest_bit = candidate_mask & -candidate_mask
        answer = hypotheses[lowest_bit.bit_length() - 1]
    else:
        answer = None
    return answer, queries, remaining

def _evaluate_task(rule: HiddenRule, features: tuple[str, ...], *, policy: str,
                   weight: float = 0.0, seed: int = 0) -> QueryResult:
    target = _hidden_hypothesis(rule, features)
    answer, queries, remaining = _identify(
        target, len(features), policy=policy, weight=weight, seed=seed
    )
    rng = random.Random(seed + 991)
    heldout = list(_states(len(features)))
    rng.shuffle(heldout)
    heldout = heldout[:64]
    if answer is None:
        accuracy = 0.0
    else:
        accuracy = sum(
            _transition(answer, state) == _transition(target, state)
            for state in heldout
        ) / len(heldout)
    return QueryResult(queries, remaining, answer == target, accuracy)


def _calibration_tasks():
    from .e4_developmental_validation import generate_world
    tasks = []
    for seed in range(5200, 5224):
        world = generate_world(seed)
        tasks.extend((rule, world.features, seed * 10 + i)
                     for i, rule in enumerate(world.rules))
    return tasks


def _evaluation_tasks():
    from .e4_developmental_validation import generate_world
    tasks = []
    for seed in range(6200, 6260):
        world = generate_world(seed)
        tasks.extend((rule, world.features, seed * 10 + i)
                     for i, rule in enumerate(world.rules))
    return tasks


def _mean(values: list[float]) -> float:
    return statistics.fmean(values) if values else 0.0


@lru_cache(maxsize=1)
def run_meta_learning_experiment() -> dict:
    calibration = _calibration_tasks()
    evaluation = _evaluation_tasks()
    candidate_weights = (0.0, 0.01, 0.05, 0.1, 0.25, 0.5)
    calibration_scores = {}
    for weight in candidate_weights:
        results = [_evaluate_task(rule, features, policy="active", weight=weight, seed=seed)
                   for rule, features, seed in calibration]
        calibration_scores[str(weight)] = _mean([float(x.queries) for x in results])
    selected_weight = min(candidate_weights,
                          key=lambda w: (calibration_scores[str(w)], w))

    arms = {"calibrated_active": [], "random": [], "fixed": []}
    for rule, features, seed in evaluation:
        arms["calibrated_active"].append(
            _evaluate_task(rule, features, policy="active", weight=selected_weight, seed=seed)
        )
        arms["random"].append(
            _evaluate_task(rule, features, policy="random", seed=seed)
        )
        arms["fixed"].append(
            _evaluate_task(rule, features, policy="fixed", seed=seed)
        )

    summaries = {}
    for name, results in arms.items():
        summaries[name] = {
            "tasks": len(results),
            "mean_queries_to_exact_rule": _mean([float(x.queries) for x in results]),
            "exact_identification_rate": _mean([float(x.exact) for x in results]),
            "heldout_transition_accuracy": _mean([x.heldout_accuracy for x in results]),
            "unresolved_tasks": sum(x.remaining_hypotheses > 1 for x in results),
        }
    active_mean = summaries["calibrated_active"]["mean_queries_to_exact_rule"]
    random_mean = summaries["random"]["mean_queries_to_exact_rule"]
    fixed_mean = summaries["fixed"]["mean_queries_to_exact_rule"]
    reduction_vs_random = 1.0 - active_mean / random_mean if random_mean else 0.0
    reduction_vs_fixed = 1.0 - active_mean / fixed_mean if fixed_mean else 0.0
    active_valid = (
        summaries["calibrated_active"]["exact_identification_rate"] == 1.0
        and summaries["calibrated_active"]["heldout_transition_accuracy"] == 1.0
    )
    passed = active_valid and reduction_vs_random >= 0.20 and reduction_vs_fixed >= 0.20
    return {
        "calibration_generations": 24,
        "heldout_generations": 60,
        "heldout_rule_tasks": len(evaluation),
        "policy": "Expected posterior size plus calibrated worst-case penalty; frozen before held-out evaluation.",
        "candidate_weights": list(candidate_weights),
        "calibration_mean_queries": calibration_scores,
        "selected_weight": selected_weight,
        "arms": summaries,
        "query_reduction_vs_random": reduction_vs_random,
        "query_reduction_vs_fixed": reduction_vs_fixed,
        "accuracy_noninferiority": active_valid,
        "passed": passed,
        "scope": "Finite-state STRIPS-like rules with known eight-feature vocabulary and known rule cardinalities; no open-ended ontology discovery.",
    }
