"""E3.8.20: two research-led alternatives for transient common-mode shocks.

Approach 4 adapts Temporary-Event-CUSUM ideas: local leaky CUSUM evidence is
aggregated across probes while an EWMA baseline tracks gradual drift.
Approach 5 is a multivariate transient GLR scan: it compares short elevated
windows against a locally estimated pre-event baseline and aggregates the
strongest two probe likelihood ratios.

Both candidates see only ordered three-probe boolean patterns. Regime and truth
labels are evaluator-only. Thresholds are selected on calibration and frozen
before untouched validation.
"""
from __future__ import annotations

import math

from .e3_8_17_temporal_model import _dataset, REGIMES, SEQUENCE_LENGTH
from .e3_8_19_three_approach_model import (
    _event_stats, _regime_stats, SHOCK_RATES, NORMAL_RATES,
    MIN_SENSITIVITY, MAX_SEQUENCE_FAR, MAX_LATENCY, MAX_DRIFT_SEQUENCE_FAR,
)

APPROACHES = ("temporary_event_cusum", "adaptive_multivariate_glr")


def _sigmoid(value: float) -> float:
    value = max(-30.0, min(30.0, value))
    return 1.0 / (1.0 + math.exp(-value))


def _temporary_event_cusum(observations):
    """Leaky per-probe CUSUM plus adaptive baseline and top-two aggregation."""
    baseline = list(NORMAL_RATES)
    local = [0.0, 0.0, 0.0]
    scores = []
    for pattern in observations:
        for index, observed in enumerate(pattern):
            residual = float(observed) - baseline[index]
            local[index] = max(0.0, 0.82 * local[index] + residual - 0.20)
        strongest = sorted(local, reverse=True)[:2]
        common_evidence = sum(strongest)
        scores.append(_sigmoid(3.0 * common_evidence - 1.45))
        # Fast enough to follow gradual drift, but the shock score is computed
        # first so an abrupt event cannot be adapted away on its onset tick.
        for index, observed in enumerate(pattern):
            baseline[index] += 0.30 * (float(observed) - baseline[index])
    return scores


def _bernoulli_log_likelihood(patterns, rates):
    total = 0.0
    count = len(patterns)
    if not count:
        return total
    for pattern in patterns:
        for observed, rate in zip(pattern, rates):
            p = min(1.0 - 1e-6, max(1e-6, rate))
            total += math.log(p if observed else 1.0 - p)
    return total


def _adaptive_multivariate_glr(observations):
    """Scan 2–4 tick transient windows against a local pre-window baseline."""
    scores = []
    for end in range(len(observations)):
        best = 0.0
        for duration in (2, 3, 4):
            start = end - duration + 1
            if start < 1:
                continue
            pre = observations[max(0, start - 4):start]
            post = observations[start:end + 1]
            if not pre:
                continue
            channel_llrs = []
            for channel in range(3):
                # Empirical pre-window rate shrunk toward the known nominal
                # reference to stabilise short histories.
                pre_success = sum(row[channel] for row in pre)
                p0 = (pre_success + 4.0 * NORMAL_RATES[channel]) / (len(pre) + 4.0)
                post_success = sum(row[channel] for row in post)
                # Alternative is the MLE on the transient window. A positive
                # jump is required; decreases do not support a shock.
                p1 = post_success / len(post)
                p0 = min(1.0 - 1e-6, max(1e-6, p0))
                p1 = min(1.0 - 1e-6, max(1e-6, p1))
                if p1 <= p0:
                    channel_llrs.append(0.0)
                    continue
                llr = _bernoulli_log_likelihood(post, (p1 if i == channel else p0
                    for i in range(3))) - _bernoulli_log_likelihood(post, (p0, p0, p0))
                # The expression above includes other-channel constants; use
                # the exact channel-specific Bernoulli log likelihood ratio.
                llr = post_success * math.log(p1 / p0) + (len(post) - post_success) * math.log((1.0 - p1) / (1.0 - p0))
                channel_llrs.append(max(0.0, llr))
            combined = sum(sorted(channel_llrs, reverse=True)[:2])
            best = max(best, combined)
        scores.append(_sigmoid(0.55 * best - 1.2))
    return scores


PREDICTORS = {
    "temporary_event_cusum": _temporary_event_cusum,
    "adaptive_multivariate_glr": _adaptive_multivariate_glr,
}


def _rows(dataset):
    return {
        name: [
            (regime, observations, labels, predictor(observations))
            for regime, observations, labels in dataset
        ]
        for name, predictor in PREDICTORS.items()
    }


def _select_threshold(rows):
    candidates = sorted({0.0, 1.0, *(p for row in rows for p in row[3])})
    eligible = []
    for threshold in candidates:
        overall = _event_stats(rows, threshold)
        by_regime = _regime_stats(rows, threshold)
        common = by_regime["common_mode"]
        sensitivity = common["event_sensitivity"] or 0.0
        far = overall["nonshock_sequence_false_alarm_rate"] or 0.0
        off_event_far = overall["off_event_alarm_rate"] or 0.0
        drift_far = by_regime["gradual_drift"]["nonshock_sequence_false_alarm_rate"] or 0.0
        latency = common["mean_detection_latency_ticks"]
        if (sensitivity >= MIN_SENSITIVITY and far <= MAX_SEQUENCE_FAR
                and off_event_far <= MAX_SEQUENCE_FAR
                and drift_far <= MAX_DRIFT_SEQUENCE_FAR):
            eligible.append((latency if latency is not None else math.inf,
                             overall["false_alarm_sequences"], -sensitivity, threshold))
    if not eligible:
        return None, {"feasible": False,
                      "reason": "no calibration threshold meets sensitivity, overall FAR, drift FAR and off-event FAR constraints"}
    _, _, _, threshold = min(eligible)
    return threshold, {"feasible": True}


def run_e3_8_20_experiment(*, seeds_per_regime: int = 400) -> dict:
    if isinstance(seeds_per_regime, bool) or not isinstance(seeds_per_regime, int) or seeds_per_regime < 100:
        raise ValueError("seeds_per_regime must be an integer >= 100")
    calibration = _dataset(seeds=seeds_per_regime, seed_offset=829_000_000)
    validation = _dataset(seeds=seeds_per_regime, seed_offset=929_000_000)
    calibration_rows = _rows(calibration)
    validation_rows = _rows(validation)
    results = {}
    for name in APPROACHES:
        threshold, selection = _select_threshold(calibration_rows[name])
        if threshold is None:
            results[name] = {
                "calibration": selection,
                "acceptance_gates": {"calibration_feasible": False, "all_passed": False},
            }
            continue
        overall = _event_stats(validation_rows[name], threshold)
        by_regime = _regime_stats(validation_rows[name], threshold)
        common = by_regime["common_mode"]
        gates = {
            "calibration_feasible": True,
            "common_mode_event_sensitivity_at_least_70_percent":
                (common["event_sensitivity"] or 0.0) >= MIN_SENSITIVITY,
            "nonshock_sequence_false_alarm_rate_at_most_10_percent":
                (overall["nonshock_sequence_false_alarm_rate"] or 0.0) <= MAX_SEQUENCE_FAR,
            "gradual_drift_sequence_false_alarm_rate_at_most_10_percent":
                (by_regime["gradual_drift"]["nonshock_sequence_false_alarm_rate"] or 0.0)
                <= MAX_DRIFT_SEQUENCE_FAR,
            "off_event_alarm_rate_at_most_10_percent":
                (overall["off_event_alarm_rate"] or 0.0) <= MAX_SEQUENCE_FAR,
            "mean_detection_latency_at_most_1_5_ticks":
                common["mean_detection_latency_ticks"] is not None
                and common["mean_detection_latency_ticks"] <= MAX_LATENCY,
        }
        results[name] = {
            "threshold": threshold,
            "calibration": selection,
            "validation": {"overall": overall, "by_regime": by_regime},
            "acceptance_gates": {**gates, "all_passed": all(gates.values())},
        }
    accepted = [name for name, result in results.items()
                if result.get("acceptance_gates", {}).get("all_passed")]
    return {
        "milestone": "E3.8.20",
        "research_iteration": 4,
        "approaches": {
            "temporary_event_cusum": "adaptive per-probe leaky CUSUM with top-two cross-probe aggregation",
            "adaptive_multivariate_glr": "2–4 tick transient generalized likelihood-ratio scan using local pre-window rates",
        },
        "protocol": "fixed candidate algorithms; same disjoint calibration and untouched validation seed namespaces as E3.8.19; calibration-only threshold selection",
        "seeds_per_regime": seeds_per_regime,
        "sequence_length": SEQUENCE_LENGTH,
        "calibration_sequences": len(calibration),
        "validation_sequences": len(validation),
        "seed_namespaces": {"calibration": 829000000, "validation": 929000000},
        "predeclared_gates": {
            "common_mode_event_sensitivity": ">= 0.70",
            "nonshock_sequence_false_alarm_rate": "<= 0.10",
            "gradual_drift_sequence_false_alarm_rate": "<= 0.10",
            "off_event_alarm_rate_on_shock_sequences": "<= 0.10",
            "mean_detection_latency_ticks": "<= 1.5",
        },
        "results": results,
        "accepted_approaches": accepted,
        "selected_approach": accepted[0] if accepted else None,
        "all_passed": bool(accepted),
        "claim_scope": "Synthetic simulator-based detector comparison only; labels are evaluator-only. No real telemetry, causal diagnosis, operational safety, unsupervised learning or AGI claim.",
    }
