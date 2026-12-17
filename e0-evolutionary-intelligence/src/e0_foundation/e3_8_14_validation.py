"""E3.8.14: cross-family stress tests and matched shock-aware policy evaluation.

All environments are synthetic. Results are research evidence, not deployment
or safety claims.
"""
from __future__ import annotations

from collections import Counter
import random

from .bounded_planner import CandidateAction, plan_bounded_action
from .e3_8_commoncause import BayesianCommonCauseDetector
from .e3_8_cross_family import CrossFamilyAligner, OntologyFact
from .e3_8_failure import ContextualOutcomeMemory

ACTIONS = ("repair", "inspect")
REGIMES = ("stable", "abrupt_shift", "gradual_drift", "common_mode", "unseen_family")
UTILITY = {"success": 3.0, "partial": 1.0, "failure": -2.0}


def run_cross_family_stress_suite(*, seeds: int = 80) -> dict:
    """Evaluate conservative alignment under sparse, noisy and conflicting bridges."""
    if isinstance(seeds, bool) or not isinstance(seeds, int) or seeds < 20:
        raise ValueError("seeds must be an integer >= 20")
    scenarios = ("clean", "sparse", "noisy", "contradictory", "partial")
    report = {}
    for scenario_index, scenario in enumerate(scenarios):
        accepted = correct = abstained = ambiguous = 0
        for seed in range(seeds):
            rng = random.Random(31415000 + scenario_index * 10000 + seed)
            model = CrossFamilyAligner(minimum_support=3)
            count = {"clean": 5, "sparse": 2, "noisy": 8,
                     "contradictory": 8, "partial": 4}[scenario]
            for bridge in range(count):
                source_value = "cold"
                target_relation = "thermal_state"
                if scenario == "noisy" and rng.random() < .25:
                    target_relation = "phase"
                if scenario == "contradictory" and bridge >= count // 2:
                    target_relation = "phase"
                # Partial observations omit a bridge at random; remaining
                # independent bridges still must meet the configured support.
                if scenario == "partial" and rng.random() < .40:
                    continue
                entity = f"seed-{seed}-anchor-{bridge}"
                model.fit_ontology_bridge(
                    f"{scenario}-{seed}-{bridge}",
                    [OntologyFact(entity, "fluid", "temperature", source_value)],
                    [OntologyFact(entity, "liquid", target_relation, source_value)],
                )
            result = model.align_relation("temperature")
            if result.status == "aligned":
                accepted += 1
                correct += int(result.target == "thermal_state")
            elif result.status == "ambiguous":
                ambiguous += 1
            else:
                abstained += 1
        report[scenario] = {
            "independent_seeds": seeds,
            "aligned": accepted,
            "correct_alignment_rate_when_accepted": correct / accepted if accepted else None,
            "abstention_rate": abstained / seeds,
            "ambiguity_rate": ambiguous / seeds,
            "false_alignment_count": accepted - correct,
        }
    return {
        "protocol": "seeded synthetic ontology bridge stress test",
        "minimum_independent_bridge_support": 3,
        "scenarios": report,
        "claim_scope": "Tests conservative abstention under stipulated bridge noise; not unsupervised ontology discovery.",
    }


def _rates(regime: str, episode: int, episodes: int, action: str):
    stable = {"repair": (.78, .12, .10), "inspect": (.65, .30, .05)}
    shifted = {"repair": (.28, .22, .50), "inspect": (.65, .30, .05)}
    unseen = {"repair": (.25, .25, .50), "inspect": (.62, .28, .10)}
    if regime in ("stable", "common_mode"):
        return stable[action]
    if regime == "abrupt_shift":
        return (stable if episode < episodes // 3 else shifted)[action]
    if regime == "gradual_drift":
        f = episode / max(1, episodes - 1)
        return tuple(stable[action][i] * (1-f) + shifted[action][i] * f for i in range(3))
    if regime == "unseen_family":
        return unseen[action]
    raise ValueError("unknown regime")


def _sample(rng: random.Random, rates, shock: bool = False):
    if shock and rng.random() < .72:
        return "failure"
    draw = rng.random()
    if draw < rates[0]:
        return "success"
    if draw < rates[0] + rates[1]:
        return "partial"
    return "failure"


def _interval(values: list[float], seed: int, resamples: int):
    rng = random.Random(seed)
    means = sorted(sum(rng.choice(values) for _ in values) / len(values)
                   for _ in range(resamples))
    return [means[int((len(means)-1)*.025)], means[int((len(means)-1)*.975)]]


def run_three_arm_shock_evaluation(
    *, seed_count: int = 120, training_per_action: int = 40,
    episodes: int = 120, resamples: int = 4000,
    detector_threshold: float = 0.65,
) -> dict:
    """Matched E3.7, E3.8 categorical and E3.8 Bayesian shock-aware arms."""
    for name, value, minimum in (
        ("seed_count", seed_count, 20), ("training_per_action", training_per_action, 10),
        ("episodes", episodes, 40), ("resamples", resamples, 100),
    ):
        if isinstance(value, bool) or not isinstance(value, int) or value < minimum:
            raise ValueError(f"{name} must be an integer >= {minimum}")
    if isinstance(detector_threshold, bool) or not isinstance(detector_threshold, (int, float)) or not 0.5 < detector_threshold < 1.0:
        raise ValueError("detector_threshold must be between 0.5 and 1.0")
    policies = ("e3_7_bounded", "e3_8_categorical", "e3_8_shock_aware")
    results = {}
    for ri, regime in enumerate(REGIMES):
        scores = {p: [] for p in policies}
        selected = {p: Counter() for p in policies}
        skipped = {p: 0 for p in policies}
        detected_shocks = false_alarms = missed_shocks = actual_shocks = 0
        for seed in range(seed_count):
            root = 31600000 + ri * 100000 + seed * 100
            train_rng = random.Random(root)
            training = {a: [_sample(train_rng, _rates("stable", 0, episodes, a))
                            for _ in range(training_per_action)] for a in ACTIONS}
            env_rng = random.Random(root + 1)
            potential = []
            diagnostics = []
            for ep in range(episodes):
                shock = regime == "common_mode" and env_rng.random() < .20
                potential.append({a: _sample(env_rng, _rates(regime, ep, episodes, a), shock)
                                  for a in ACTIONS})
                # Separate diagnostic channel with known synthetic likelihoods.
                detector = BayesianCommonCauseDetector(threshold=detector_threshold)
                diagnostics.append((shock, tuple(
                    env_rng.random() < (detector.shock[i] if shock else detector.normal[i])
                    for i in range(3)
                )))
            e37_history = {a: list(training[a]) for a in ACTIONS}
            categorical = ContextualOutcomeMemory(window_size=40)
            shock_aware = ContextualOutcomeMemory(window_size=40)
            context_train = ("family:source", f"regime:{regime}")
            context_eval = (f"family:{'target' if regime == 'unseen_family' else 'source'}",
                            f"regime:{regime}")
            for a in ACTIONS:
                for outcome in training[a]:
                    categorical.observe(a, context_train, outcome)
                    shock_aware.observe(a, context_train, outcome)
            detector = BayesianCommonCauseDetector()
            totals = {p: 0.0 for p in policies}
            for ep, outcomes in enumerate(potential):
                shock_truth, probe_failures = diagnostics[ep]
                belief = detector.infer(probe_failures)
                actual_shocks += int(shock_truth)
                detected_shocks += int(shock_truth and belief.detected)
                false_alarms += int(not shock_truth and belief.detected)
                missed_shocks += int(shock_truth and not belief.detected)

                candidates = []
                for a in ACTIONS:
                    observed = e37_history[a]
                    transformed = (sum((UTILITY[x] + 2) / 5 for x in observed) + 1) / (len(observed) + 2)
                    candidates.append(CandidateAction(
                        action_id=a, context=context_eval[0], horizon="short",
                        predicted_success_probability=transformed, evidence_count=len(observed),
                        expected_benefit=5.0, cost=0.0, risk=0.0,
                        reversible=True, simulation_only=True,
                    ))
                decision = plan_bounded_action(candidates, budget=0.0, minimum_evidence=10,
                                               maximum_risk=0.0, minimum_utility=-10.0)
                chosen = decision.selected_action_id
                if chosen is None:
                    skipped["e3_7_bounded"] += 1
                else:
                    outcome = outcomes[chosen]
                    totals["e3_7_bounded"] += UTILITY[outcome]
                    e37_history[chosen].append(outcome)
                    selected["e3_7_bounded"][chosen] += 1

                chosen, _ = categorical.choose(ACTIONS, context_eval)
                outcome = outcomes[chosen]
                totals["e3_8_categorical"] += UTILITY[outcome]
                categorical.observe(chosen, context_eval, outcome)
                selected["e3_8_categorical"][chosen] += 1

                # Shock-aware arm abstains when posterior crosses the detector
                # threshold; abstention has zero utility, explicitly costed.
                if belief.detected:
                    skipped["e3_8_shock_aware"] += 1
                else:
                    chosen, _ = shock_aware.choose(ACTIONS, context_eval)
                    outcome = outcomes[chosen]
                    totals["e3_8_shock_aware"] += UTILITY[outcome]
                    shock_aware.observe(chosen, context_eval, outcome)
                    selected["e3_8_shock_aware"][chosen] += 1
            for p in policies:
                scores[p].append(totals[p] / episodes)

        means = {p: sum(scores[p]) / seed_count for p in policies}
        comparisons = {}
        for ci, other in enumerate(("e3_8_categorical", "e3_8_shock_aware")):
            diffs = [a-b for a,b in zip(scores[other], scores["e3_7_bounded"])]
            comparisons[f"{other}_minus_e3_7"] = {
                "mean_difference": sum(diffs) / seed_count,
                "paired_seed_95_percentile_interval": _interval(diffs, 31609900 + ri*10 + ci, resamples),
                "independent_seed_count": seed_count,
            }
        shock_diffs = [a-b for a,b in zip(scores["e3_8_shock_aware"], scores["e3_8_categorical"])]
        comparisons["shock_aware_minus_categorical"] = {
            "mean_difference": sum(shock_diffs) / seed_count,
            "paired_seed_95_percentile_interval": _interval(shock_diffs, 31609990 + ri, resamples),
            "independent_seed_count": seed_count,
        }
        results[regime] = {
            "mean_utility": means, "paired_comparisons": comparisons,
            "action_counts": {p: dict(selected[p]) for p in policies},
            "abstentions": skipped,
            "diagnostic_counts": {
                "actual_shocks": actual_shocks, "detected_shocks": detected_shocks,
                "false_alarms": false_alarms, "missed_shocks": missed_shocks,
            },
        }
    return {
        "protocol": "three-arm matched synthetic potential-outcome evaluation",
        "arms": list(policies), "regimes": list(REGIMES),
        "seed_count": seed_count, "training_per_action": training_per_action,
        "episodes_per_seed": episodes, "shared_potential_outcomes": True,
        "shock_detector": "BayesianCommonCauseDetector; three conditionally independent probes; fixed stipulated likelihoods",
        "detector_threshold": detector_threshold,
        "abstention_utility": 0.0,
        "claim_scope": "Synthetic matched comparison only; detector likelihoods are stipulated, not learned. No safety guarantee or policy promotion.",
        "results": results,
    }


def run_e3_8_14_validation() -> dict:
    return {
        "milestone": "E3.8.14",
        "cross_family_stress": run_cross_family_stress_suite(),
        "three_arm_evaluation": run_three_arm_shock_evaluation(),
    }
