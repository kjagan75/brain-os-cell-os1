"""E3.8.19: three independent shock-detection approaches.

All predictors consume only ordered three-probe boolean patterns. Regime names and
truth labels are used only by the simulator/evaluator. Thresholds are selected on
a disjoint calibration namespace and frozen before untouched validation.
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from statistics import median

from .e3_8_17_temporal_model import _dataset, REGIMES, SEQUENCE_LENGTH

SHOCK_RATES = (0.72, 0.78, 0.75)
NORMAL_RATES = (0.08, 0.10, 0.07)
DRIFT_END_RATES = (0.42, 0.46, 0.39)
MIN_SENSITIVITY = 0.70
MAX_SEQUENCE_FAR = 0.10
MAX_LATENCY = 1.5
MAX_DRIFT_SEQUENCE_FAR = 0.10


def _sigmoid(value: float) -> float:
    value = max(-30.0, min(30.0, value))
    return 1.0 / (1.0 + math.exp(-value))


def _pattern_probability(pattern, rates):
    probability = 1.0
    for observed, rate in zip(pattern, rates):
        probability *= rate if observed else (1.0 - rate)
    return max(1e-12, probability)


def _nuisance_probability(pattern):
    # Marginalise over the full gradual-drift trajectory rather than treating
    # every elevated correlated pattern as a shock.
    values = []
    for phase in range(SEQUENCE_LENGTH):
        fraction = phase / (SEQUENCE_LENGTH - 1)
        rates = tuple(a + fraction * (b - a)
                      for a, b in zip(NORMAL_RATES, DRIFT_END_RATES))
        values.append(_pattern_probability(pattern, rates))
    return max(1e-12, sum(values) / len(values))


def _approach_1(observations):
    """Robust adaptive-baseline residual: abrupt common movement, not level."""
    scores = []
    history_counts = []
    baseline = sum(NORMAL_RATES)
    for pattern in observations:
        count = sum(pattern)
        prior = median(history_counts[-3:]) if history_counts else baseline
        # Robust short-window baseline resists a single noisy observation.
        residual = count - prior
        agreement = (sum(pattern) / 3.0)
        logit = 2.4 * residual + 0.85 * agreement - 0.55
        scores.append(_sigmoid(logit))
        history_counts.append(count)
    return scores


def _approach_2(observations):
    """Transient likelihood scan: shock pulse versus normal+drift nuisance."""
    increments = []
    for pattern in observations:
        shock = _pattern_probability(pattern, SHOCK_RATES)
        nuisance = _nuisance_probability(pattern)
        increments.append(math.log(shock / nuisance))
    scores = []
    for end in range(len(increments)):
        windows = []
        for duration in (2, 3, 4):
            start = end - duration + 1
            if start >= 0:
                windows.append(sum(increments[start:end + 1]))
        best = max(windows, default=-4.0)
        scores.append(_sigmoid(0.85 * best - 1.1))
    return scores


def _approach_3(observations):
    """Hybrid: abrupt robust residual gated by transient likelihood evidence."""
    a = _approach_1(observations)
    b = _approach_2(observations)
    result = []
    for index, (pa, pb) in enumerate(zip(a, b)):
        # Combine independent evidence in log-odds space; cap neither signal
        # nor threshold after validation. The formula is fixed in advance.
        la = math.log(max(1e-9, pa) / max(1e-9, 1.0 - pa))
        lb = math.log(max(1e-9, pb) / max(1e-9, 1.0 - pb))
        result.append(_sigmoid(0.55 * la + 0.85 * lb - 0.35))
    return result


APPROACHES = {
    "robust_adaptive_residual": _approach_1,
    "transient_likelihood_scan": _approach_2,
    "hybrid_residual_transient": _approach_3,
}


def _rows(dataset):
    result = {name: [] for name in APPROACHES}
    for regime, observations, labels in dataset:
        for name, predictor in APPROACHES.items():
            result[name].append((regime, observations, labels, predictor(observations)))
    return result


def _event_stats(rows, threshold: float) -> dict:
    """Score event detection and alarms both inside and outside true event windows."""
    shock_events = detected_events = missed_events = 0
    latencies = []
    nonshock_sequences = false_alarm_sequences = 0
    off_event_alarm_sequences = 0
    for regime, observations, labels, probabilities in rows:
        onset = next((i for i, label in enumerate(labels) if label), None)
        alarms = [i for i, probability in enumerate(probabilities)
                  if probability >= threshold]
        if onset is not None:
            shock_events += 1
            end = next((i for i in range(onset, len(labels)) if not labels[i]), len(labels))
            crossings = [i for i in alarms if onset <= i < end]
            if crossings:
                detected_events += 1
                latencies.append(crossings[0] - onset)
            else:
                missed_events += 1
            if any(i < onset or i >= end for i in alarms):
                off_event_alarm_sequences += 1
        else:
            nonshock_sequences += 1
            if alarms:
                false_alarm_sequences += 1
    return {
        "shock_events": shock_events,
        "detected_events": detected_events,
        "missed_events": missed_events,
        "event_sensitivity": detected_events / shock_events if shock_events else None,
        "mean_detection_latency_ticks": sum(latencies) / len(latencies) if latencies else None,
        "nonshock_sequences": nonshock_sequences,
        "false_alarm_sequences": false_alarm_sequences,
        "nonshock_sequence_false_alarm_rate": (
            false_alarm_sequences / nonshock_sequences if nonshock_sequences else None
        ),
        "off_event_alarm_sequences": off_event_alarm_sequences,
        "off_event_alarm_rate": (
            off_event_alarm_sequences / shock_events if shock_events else None
        ),
    }


def _regime_stats(rows, threshold):
    return {
        regime: _event_stats([row for row in rows if row[0] == regime], threshold)
        for regime in REGIMES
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
        latency = common["mean_detection_latency_ticks"]
        off_event_far = overall["off_event_alarm_rate"] or 0.0
        drift_far = by_regime["gradual_drift"]["nonshock_sequence_false_alarm_rate"] or 0.0
        if (sensitivity >= MIN_SENSITIVITY and far <= MAX_SEQUENCE_FAR
                and off_event_far <= MAX_SEQUENCE_FAR
                and drift_far <= MAX_DRIFT_SEQUENCE_FAR):
            latency_cost = latency if latency is not None else math.inf
            # Calibration-only selection: sensitivity/FAR are hard constraints;
            # among feasible choices prefer lower latency, then fewer false alarms.
            eligible.append((latency_cost, overall["false_alarm_sequences"],
                             -sensitivity, threshold, overall, by_regime))
    if not eligible:
        return None, {"feasible": False, "reason": "no calibration threshold meets predeclared sensitivity and FAR constraints"}
    latency, false_alarms, neg_sensitivity, threshold, overall, by_regime = min(eligible)
    return threshold, {
        "feasible": True,
        "metrics": overall,
        "common_mode": by_regime["common_mode"],
    }


def run_e3_8_19_experiment(*, seeds_per_regime: int = 400) -> dict:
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
            "off_event_alarm_rate_at_most_10_percent":
                (overall["off_event_alarm_rate"] or 0.0) <= MAX_SEQUENCE_FAR,
            "gradual_drift_sequence_false_alarm_rate_at_most_10_percent":
                (by_regime["gradual_drift"]["nonshock_sequence_false_alarm_rate"] or 0.0)
                <= MAX_DRIFT_SEQUENCE_FAR,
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
    # Prefer the simplest accepted approach; if none pass, retain all evidence
    # and explicitly do not promote. No validation-driven threshold changes.
    selected = accepted[0] if accepted else None
    return {
        "milestone": "E3.8.19",
        "protocol": "three fixed candidate algorithms; calibration and untouched validation use disjoint deterministic seed namespaces; no fitted model parameters; calibration-only threshold selection",
        "approaches": {
            "robust_adaptive_residual": "median adaptive baseline plus abrupt cross-probe residual",
            "transient_likelihood_scan": "duration-2-to-4 likelihood scan against a nuisance mixture spanning gradual drift",
            "hybrid_residual_transient": "fixed log-odds combination of robust residual and transient scan",
        },
        "seeds_per_regime": seeds_per_regime,
        "sequence_length": SEQUENCE_LENGTH,
        "calibration_sequences": len(calibration),
        "validation_sequences": len(validation),
        "seed_namespaces": {"calibration": 829000000, "validation": 929000000},
        "model_input": "ordered three-probe boolean patterns only; no regime or truth labels at inference",
        "predeclared_gates": {"common_mode_event_sensitivity": ">= 0.70",
                              "nonshock_sequence_false_alarm_rate": "<= 0.10",
                              "off_event_alarm_rate_on_shock_sequences": "<= 0.10",
                              "gradual_drift_sequence_false_alarm_rate": "<= 0.10",
                              "mean_detection_latency_ticks": "<= 1.5"},
        "results": results,
        "accepted_approaches": accepted,
        "selected_approach": selected,
        "all_passed": bool(accepted),
        "claim_scope": "Synthetic supervised simulator-based experiment only. Does not establish real-world robustness, causal diagnosis, operational safety, unsupervised learning or AGI.",
    }


if __name__ == "__main__":
    result = run_e3_8_19_experiment()
    Path("e3-8-19-three-approach-experiment.json").write_text(
        json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps({"milestone": result["milestone"],
                      "accepted_approaches": result["accepted_approaches"],
                      "selected_approach": result["selected_approach"],
                      "all_passed": result["all_passed"],
                      "results": result["results"]}, indent=2, sort_keys=True))
