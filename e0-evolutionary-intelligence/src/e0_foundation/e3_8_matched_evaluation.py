"""Matched E3.7 planner versus E3.8 categorical adaptive policy evaluation.

Both policies receive identical training observations and pre-generated
per-action potential outcomes. Each policy updates only after its own selected
action outcome. The evaluator is synthetic and simulation-only.
"""
from __future__ import annotations

from collections import Counter, deque
import random

from .bounded_planner import CandidateAction, plan_bounded_action
from .e3_8_failure import ContextualOutcomeMemory, UTILITY


ACTIONS = ("repair", "inspect")
REGIMES = ("stable", "abrupt_shift", "gradual_drift", "common_mode", "unseen_family")


def _rates(regime: str, episode: int, episodes: int, action: str):
    stable = {"repair": (0.78, 0.12, 0.10), "inspect": (0.65, 0.30, 0.05)}
    shifted = {"repair": (0.28, 0.22, 0.50), "inspect": (0.65, 0.30, 0.05)}
    unseen = {"repair": (0.25, 0.25, 0.50), "inspect": (0.62, 0.28, 0.10)}
    if regime in ("stable", "common_mode"):
        return stable[action]
    if regime == "abrupt_shift":
        return stable[action] if episode < episodes // 3 else shifted[action]
    if regime == "gradual_drift":
        fraction = episode / max(1, episodes - 1)
        return tuple(stable[action][i] * (1-fraction) + shifted[action][i] * fraction
                     for i in range(3))
    if regime == "unseen_family":
        return unseen[action]
    raise ValueError("unknown regime")


def _sample(rng: random.Random, rates, shock: bool = False):
    if shock and rng.random() < 0.72:
        return "failure"
    draw = rng.random()
    if draw < rates[0]:
        return "success"
    if draw < rates[0] + rates[1]:
        return "partial"
    return "failure"


def _bootstrap(values: list[float], seed: int, resamples: int):
    rng = random.Random(seed)
    means = sorted(sum(rng.choice(values) for _ in values) / len(values)
                   for _ in range(resamples))
    return {
        "mean_difference": sum(values) / len(values),
        "percentile_95_interval": [
            means[int((len(means)-1)*0.025)],
            means[int((len(means)-1)*0.975)],
        ],
        "independent_seed_count": len(values),
        "resamples": resamples,
    }


def run_matched_e37_e38_evaluation(
    *, seed_count: int = 120, training_per_action: int = 40,
    episodes: int = 120, resamples: int = 4000,
):
    """Run paired policies against the same environment potential outcomes."""
    for name, value, minimum in (
        ("seed_count", seed_count, 20),
        ("training_per_action", training_per_action, 10),
        ("episodes", episodes, 40),
        ("resamples", resamples, 100),
    ):
        if isinstance(value, bool) or not isinstance(value, int) or value < minimum:
            raise ValueError(f"{name} must be an integer >= {minimum}")

    results = {}
    for regime_index, regime in enumerate(REGIMES):
        per_seed = {"e3_7_bounded": [], "e3_8_categorical": []}
        actions = {key: Counter() for key in per_seed}
        abstentions = Counter()
        for seed in range(seed_count):
            root = 31000000 + regime_index * 100000 + seed * 100
            train_rng = random.Random(root)
            training = {action: [] for action in ACTIONS}
            for action in ACTIONS:
                for _ in range(training_per_action):
                    training[action].append(_sample(train_rng, _rates("stable", 0, episodes, action)))

            # Pre-generate common potential outcomes before either policy runs.
            env_rng = random.Random(root + 1)
            potential = []
            for episode in range(episodes):
                shock = regime == "common_mode" and env_rng.random() < 0.20
                potential.append({
                    action: _sample(env_rng, _rates(regime, episode, episodes, action), shock)
                    for action in ACTIONS
                })

            # E3.7 uses a Beta-style mean of utility mapped from [-2, 3] to [0, 1],
            # then its Wilson lower-bound planner. E3.8 uses a categorical
            # Dirichlet-smoothed expected-utility estimate with rolling memory.
            utility_values = {"success": 3.0, "partial": 1.0, "failure": -2.0}
            beta_history = {action: list(training[action]) for action in ACTIONS}
            categorical = ContextualOutcomeMemory(window_size=40)
            training_context = ("family:source", f"regime:{regime}")
            context = (f"family:{'target' if regime == 'unseen_family' else 'source'}",
                       f"regime:{regime}")
            for action in ACTIONS:
                for outcome in training[action]:
                    categorical.observe(action, training_context, outcome)

            totals = {key: 0.0 for key in per_seed}
            for episode, outcomes in enumerate(potential):
                # E3.7 candidate forecasts are computed only from outcomes seen
                # before this episode. The Wilson lower bound is an uncertainty
                # penalty, not a calibrated guarantee for fractional utility.
                candidates = []
                for action in ACTIONS:
                    observed = beta_history[action]
                    transformed_mean = (
                        sum((utility_values[x] + 2.0) / 5.0 for x in observed) + 1.0
                    ) / (len(observed) + 2.0)
                    candidates.append(CandidateAction(
                        action_id=action, context=context[0], horizon="short",
                        predicted_success_probability=transformed_mean,
                        evidence_count=len(observed), expected_benefit=5.0,
                        cost=0.0, risk=0.0, reversible=True, simulation_only=True,
                    ))
                decision = plan_bounded_action(
                    candidates, budget=0.0, minimum_evidence=10, maximum_risk=0.0,
                    minimum_utility=-10.0,
                )
                chosen_37 = decision.selected_action_id
                if chosen_37 is None:
                    abstentions["e3_7_bounded"] += 1
                else:
                    outcome = outcomes[chosen_37]
                    totals["e3_7_bounded"] += utility_values[outcome]
                    beta_history[chosen_37].append(outcome)
                    actions["e3_7_bounded"][chosen_37] += 1

                chosen_38, forecasts = categorical.choose(ACTIONS, context)
                outcome = outcomes[chosen_38]
                totals["e3_8_categorical"] += utility_values[outcome]
                categorical.observe(chosen_38, context, outcome)
                actions["e3_8_categorical"][chosen_38] += 1

            for policy in per_seed:
                per_seed[policy].append(totals[policy] / episodes)

        differences = [
            e38 - e37 for e37, e38 in zip(per_seed["e3_7_bounded"], per_seed["e3_8_categorical"])
        ]
        results[regime] = {
            "independent_seeds": seed_count,
            "training_observations_per_action": training_per_action,
            "held_out_episodes_per_seed": episodes,
            "mean_utility": {
                policy: sum(values) / len(values) for policy, values in per_seed.items()
            },
            "e3_8_minus_e3_7": _bootstrap(differences, 31009900 + regime_index, resamples),
            "action_counts": {policy: dict(counts) for policy, counts in actions.items()},
            "abstentions": dict(abstentions),
        }

    return {
        "protocol": "matched E3.7 bounded Wilson planner vs E3.8 categorical adaptive learner",
        "regimes": list(REGIMES),
        "seed_count": seed_count,
        "training_per_action": training_per_action,
        "episodes_per_seed": episodes,
        "shared_outcomes": True,
        "policy_updates": "strictly prequential; only the selected action's observed outcome updates that policy",
        "utility": {"success": 3.0, "partial": 1.0, "failure": -2.0},
        "e3_7_objective": "Wilson lower bound over a Beta-style transformed mean utility; conservative uncertainty proxy",
        "e3_8_objective": "Dirichlet-smoothed categorical expected utility over a rolling 40-outcome window",
        "claim_scope": (
            "Matched synthetic comparison only. Both policies receive identical training data and "
            "per-action potential outcomes. E3.7 and E3.8 retain different uncertainty/update rules; "
            "the comparison does not imply a universal winner, real-world transfer or safety guarantee."
        ),
        "promotion_decision": "not promoted; research evaluation only",
        "results": results,
    }
