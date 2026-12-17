"""E3.8 integrated simulation: belief gating, online outcomes and recovery."""
from __future__ import annotations

import random

from .e3_8_failure import ContextualOutcomeMemory, FailureCooldownMemory, UTILITY
from .e3_8_observation import BayesianFactObserver
from .e3_8_commoncause import BayesianCommonCauseDetector


def _rates_for(regime: str, episode: int, episodes: int):
    stable = {"repair": (.78, .12, .10), "inspect": (.65, .30, .05)}
    shifted = {"repair": (.28, .22, .50), "inspect": (.65, .30, .05)}
    unseen = {"repair": (.25, .25, .50), "inspect": (.62, .28, .10)}
    if regime in ("stable", "common_mode"):
        return stable
    if regime == "abrupt_shift":
        return stable if episode < episodes // 3 else shifted
    if regime == "gradual_drift":
        fraction = episode / max(1, episodes - 1)
        return {
            action: tuple(stable[action][i] * (1-fraction) + shifted[action][i] * fraction
                          for i in range(3))
            for action in ("repair", "inspect")
        }
    if regime == "unseen_context":
        return unseen
    raise ValueError("unknown regime")


def _sample_outcome(rng: random.Random, rates, *, shock: bool, shock_failure_probability: float):
    if shock and rng.random() < shock_failure_probability:
        return "failure"
    draw = rng.random()
    if draw < rates[0]:
        return "success"
    if draw < rates[0] + rates[1]:
        return "partial"
    return "failure"


def _bootstrap(differences: list[float], *, seed: int, resamples: int = 4000):
    rng = random.Random(seed)
    means = sorted(sum(rng.choice(differences) for _ in differences) / len(differences)
                   for _ in range(resamples))
    return {
        "mean_difference": sum(differences) / len(differences),
        "bootstrap_95_percentile_interval": [
            means[int((len(means)-1)*.025)], means[int((len(means)-1)*.975)]
        ],
        "paired_seed_count": len(differences),
        "resamples": resamples,
    }


def run_integrated_e3_8_policy_evaluation(*, seed_count: int = 120, episodes: int = 120):
    """Compare adaptive E3.8 against fixed, random-safe and no-op policies."""
    if isinstance(seed_count, bool) or not isinstance(seed_count, int) or seed_count < 20:
        raise ValueError("seed_count must be an integer >= 20")
    if isinstance(episodes, bool) or not isinstance(episodes, int) or episodes < 40:
        raise ValueError("episodes must be an integer >= 40")
    regimes = ("stable", "abrupt_shift", "gradual_drift", "common_mode", "unseen_context")
    policies = ("e3_8_adaptive", "e3_8_shock_aware", "fixed_repair", "random_safe", "no_op")
    all_results = {}
    for regime_index, regime in enumerate(regimes):
        seed_scores = {policy: [] for policy in policies}
        action_counts = {policy: {"repair": 0, "inspect": 0} for policy in policies}
        false_activations = {policy: 0 for policy in policies}
        abstentions = {policy: 0 for policy in policies}
        no_op_counts = {policy: 0 for policy in policies}
        shock_detections = shock_false_alarms = shock_misses = 0
        for seed in range(seed_count):
            env_rng = random.Random(20700000 + regime_index * 100000 + seed)
            truths, sensor_reports, shocks, diagnostic_failures = [], [], [], []
            for episode in range(episodes):
                truth = env_rng.random() < .90
                reports = tuple(
                    env_rng.random() < (.85 if truth else .10)
                    for _ in range(3)
                )
                shock = regime == "common_mode" and env_rng.random() < .20
                probe_failures = (
                    env_rng.random() < (.72 if shock else .08),
                    env_rng.random() < (.78 if shock else .10),
                    env_rng.random() < (.75 if shock else .07),
                )
                truths.append(truth)
                sensor_reports.append(reports)
                shocks.append(shock)
                diagnostic_failures.append(probe_failures)

            policy_rngs = {
                policy: random.Random(20800000 + regime_index * 1000000 + seed * 10 + index)
                for index, policy in enumerate(policies)
            }
            models = {
                policy: ContextualOutcomeMemory(window_size=40)
                for policy in ("e3_8_adaptive", "e3_8_shock_aware")
            }
            cooldowns = {
                policy: FailureCooldownMemory(cooldown_episodes=4)
                for policy in ("e3_8_adaptive", "e3_8_shock_aware")
            }
            common_cause_detector = BayesianCommonCauseDetector()
            context = (f"environment:{regime}",)
            totals = {policy: 0.0 for policy in policies}

            for episode in range(episodes):
                rates = _rates_for(regime, episode, episodes)
                truth = truths[episode]
                reports = sensor_reports[episode]
                shock = shocks[episode]
                shock_belief = common_cause_detector.infer(diagnostic_failures[episode])
                if shock_belief.detected:
                    shock_detections += 1
                    if not shock:
                        shock_false_alarms += 1
                elif shock:
                    shock_misses += 1
                gate = BayesianFactObserver(prior=.5, sensitivity=.85,
                    specificity=.90, threshold=.85)
                for report in reports:
                    gate.observe("service_ready", report)
                allowed_by_belief = gate.decision("service_ready").decision == "confirmed_true"

                for policy in policies:
                    if policy == "no_op":
                        no_op_counts[policy] += 1
                        continue
                    if not allowed_by_belief:
                        abstentions[policy] += 1
                        no_op_counts[policy] += 1
                        continue
                    rng = policy_rngs[policy]
                    if policy == "e3_8_shock_aware" and shock_belief.detected:
                        no_op_counts[policy] += 1
                        continue
                    if policy in ("e3_8_adaptive", "e3_8_shock_aware"):
                        model = models[policy]
                        cooldown = cooldowns[policy]
                        available = tuple(action for action in ("repair", "inspect")
                                          if cooldown.allowed(action, context, episode))
                        if not available:
                            no_op_counts[policy] += 1
                            continue
                        action, _forecasts = model.choose(available, context)
                    elif policy == "fixed_repair":
                        action = "repair"
                    else:
                        action = rng.choice(("repair", "inspect"))

                    action_counts[policy][action] += 1
                    if not truth:
                        outcome = "failure"
                        false_activations[policy] += 1
                    else:
                        outcome = _sample_outcome(
                            rng, rates[action], shock=shock,
                            shock_failure_probability=.75,
                        )
                    totals[policy] += UTILITY[outcome]
                    if policy in ("e3_8_adaptive", "e3_8_shock_aware"):
                        # Strictly prequential: update only after the actual outcome.
                        models[policy].observe(action, context, outcome)
                        cooldowns[policy].record(action, context, outcome, episode)

            for policy in policies:
                seed_scores[policy].append(totals[policy] / episodes)

        means = {
            policy: sum(seed_scores[policy]) / seed_count
            for policy in policies
        }
        differences = [
            adaptive - fixed
            for adaptive, fixed in zip(seed_scores["e3_8_adaptive"], seed_scores["fixed_repair"])
        ]
        shock_aware_fixed_differences = [
            shock_aware - fixed
            for shock_aware, fixed in zip(seed_scores["e3_8_shock_aware"], seed_scores["fixed_repair"])
        ]
        shock_aware_adaptive_differences = [
            shock_aware - adaptive
            for shock_aware, adaptive in zip(seed_scores["e3_8_shock_aware"], seed_scores["e3_8_adaptive"])
        ]
        all_results[regime] = {
            "independent_seeds": seed_count,
            "episodes_per_seed": episodes,
            "mean_utility": means,
            "adaptive_minus_fixed_repair": _bootstrap(
                differences, seed=20709900 + regime_index
            ),
            "shock_aware_minus_fixed_repair": _bootstrap(
                shock_aware_fixed_differences, seed=20719900 + regime_index
            ),
            "shock_aware_minus_adaptive": _bootstrap(
                shock_aware_adaptive_differences, seed=20729900 + regime_index
            ),
            "action_counts": action_counts,
            "false_activations": false_activations,
            "belief_gate_abstentions": abstentions,
            "no_op_counts": no_op_counts,
            "common_cause_detector": {
                "detections": shock_detections,
                "false_alarms": shock_false_alarms,
                "missed_shocks": shock_misses,
            },
        }
    return {
        "protocol": "E3.8 integrated belief-gated stochastic adaptive policy evaluation",
        "regimes": list(regimes),
        "policies": list(policies),
        "seed_count": seed_count,
        "episodes_per_seed": episodes,
        "components": [
            "Bayesian noisy-precondition belief gate",
            "contextual success/partial/failure outcome learning",
            "Bayesian latent common-cause detector from three paired diagnostic probes",
            "state-independent action choice between repair and inspect",
            "exact-context failure cooldown and fail-closed no-op",
            "shared episode-level common-mode shock",
        ],
        "claim_scope": ("Synthetic integrated comparison. All policies share the same noisy observations and "
                        "belief gate; adaptive updates only after its selected action outcome. Outcome rates, "
                        "sensor reliability, shock process and utility are stipulated. Not a real-world policy "
                        "or a direct replacement for the E3.7 evaluation."),
        "promotion_decision": "not promoted; integrated synthetic research evaluation",
        "results": all_results,
    }
