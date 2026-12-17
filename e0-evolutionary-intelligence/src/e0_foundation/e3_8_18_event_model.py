"""E3.8.18: calibration-only, event-level temporal shock detection.

The HMM is trained on labelled synthetic sequences. A decision threshold is selected
on a disjoint calibration namespace using event recall and sequence false-alarm
constraints, then frozen before untouched validation.
"""
from __future__ import annotations

import math
from .e3_8_17_temporal_model import (
    TemporalBayesFilter, _dataset, REGIMES, SEQUENCE_LENGTH,
    THRESHOLD, FALSE_ALARM_COST, MISSED_SHOCK_COST,
)
from .e3_8_16_joint_model import JointPatternBayes
from .e3_8_commoncause import BayesianCommonCauseDetector

MIN_EVENT_SENSITIVITY = 0.70
MAX_NONSHOCK_SEQUENCE_FAR = 0.10
MAX_MEAN_DETECTION_LATENCY = 1.5


def _event_stats(rows, threshold: float) -> dict:
    shock_events = detected_events = missed_events = 0
    latencies = []
    nonshock_sequences = false_alarm_sequences = 0
    common_mode_false_alarm_sequences = 0
    for regime, observations, labels, probabilities in rows:
        onset = next((i for i, label in enumerate(labels) if label), None)
        if onset is not None:
            shock_events += 1
            end = next((i for i in range(onset, len(labels)) if not labels[i]), len(labels))
            crossings = [i for i in range(onset, end) if probabilities[i] >= threshold]
            if crossings:
                detected_events += 1
                latencies.append(crossings[0] - onset)
            else:
                missed_events += 1
                if any(p >= threshold for p in probabilities):
                    common_mode_false_alarm_sequences += 1
        else:
            nonshock_sequences += 1
            if any(p >= threshold for p in probabilities):
                false_alarm_sequences += 1
                if regime == "common_mode":
                    common_mode_false_alarm_sequences += 1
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
        "common_mode_nonshock_false_alarm_sequences": common_mode_false_alarm_sequences,
    }


def _rows(model, dataset):
    result = []
    for regime, observations, labels in dataset:
        result.append((regime, observations, labels, model.filter(observations)))
    return result


def _select_threshold(calibration_rows) -> tuple[float, dict]:
    probabilities = sorted({p for row in calibration_rows for p in row[3]})
    candidates = [0.0] + probabilities + [1.0]
    eligible = []
    for threshold in candidates:
        stats = _event_stats(calibration_rows, threshold)
        recall = stats["event_sensitivity"] or 0.0
        far = stats["nonshock_sequence_false_alarm_rate"] or 0.0
        latency = stats["mean_detection_latency_ticks"]
        if recall >= MIN_EVENT_SENSITIVITY and far <= MAX_NONSHOCK_SEQUENCE_FAR:
            # Among feasible thresholds, minimise event miss + false-alarm cost.
            cost = MISSED_SHOCK_COST * stats["missed_events"] + FALSE_ALARM_COST * stats["false_alarm_sequences"]
            eligible.append((cost, latency if latency is not None else math.inf, threshold, stats))
    if not eligible:
        # Return the least-cost calibration threshold, but explicitly fail feasibility.
        scored = []
        for threshold in candidates:
            stats = _event_stats(calibration_rows, threshold)
            cost = MISSED_SHOCK_COST * stats["missed_events"] + FALSE_ALARM_COST * stats["false_alarm_sequences"]
            scored.append((cost, threshold, stats))
        _, threshold, stats = min(scored, key=lambda x: (x[0], x[1]))
        return threshold, {"feasible": False, "metrics": stats}
    cost, latency, threshold, stats = min(eligible, key=lambda x: (x[0], x[1], -x[2]))
    return threshold, {"feasible": True, "calibration_cost": cost, "metrics": stats}


def _regime_event_stats(rows, threshold):
    return {
        regime: _event_stats([row for row in rows if row[0] == regime], threshold)
        for regime in REGIMES
    }


def run_e3_8_18_event_experiment(*, seeds_per_regime: int = 400) -> dict:
    if isinstance(seeds_per_regime, bool) or not isinstance(seeds_per_regime, int) or seeds_per_regime < 20:
        raise ValueError("seeds_per_regime must be an integer >= 20")
    # Small smoke-test requests may contain no rare shock event. Keep a minimum
    # training sample so both HMM states are represented deterministically.
    training_seeds = max(seeds_per_regime, 100)
    train = _dataset(seeds=training_seeds, seed_offset=818_000_000)
    calibration = _dataset(seeds=seeds_per_regime, seed_offset=828_000_000)
    validation = _dataset(seeds=seeds_per_regime, seed_offset=928_000_000)
    temporal = TemporalBayesFilter().fit(
        (observations, labels) for _, observations, labels in train
    )
    calibration_rows = _rows(temporal, calibration)
    threshold, calibration_selection = _select_threshold(calibration_rows)
    validation_rows = _rows(temporal, validation)
    event = _event_stats(validation_rows, threshold)
    by_regime = _regime_event_stats(validation_rows, threshold)

    # Same validation sequences, independent and joint single-step baselines at
    # their previously declared fixed 0.65 threshold, scored as sequence events.
    joint = JointPatternBayes().fit(
        (truth, pattern)
        for _, observations, labels in train
        for truth, pattern in zip(labels, observations)
    )
    independent = BayesianCommonCauseDetector()
    baseline_rows = {"independent": [], "joint_pattern": []}
    for regime, observations, labels in validation:
        for name, predictor in (
            ("independent", lambda pattern: independent.infer(pattern).probability_shock),
            ("joint_pattern", joint.predict_proba),
        ):
            probs = [predictor(pattern) for pattern in observations]
            baseline_rows[name].append((regime, observations, labels, probs))
    baseline_events = {
        name: _event_stats(rows, THRESHOLD) for name, rows in baseline_rows.items()
    }

    gates = {
        "calibration_threshold_feasible": calibration_selection["feasible"],
        "validation_common_mode_event_sensitivity_at_least_70_percent": (
            (by_regime["common_mode"]["event_sensitivity"] or 0.0) >= MIN_EVENT_SENSITIVITY
        ),
        "validation_nonshock_sequence_false_alarm_rate_at_most_10_percent": (
            (event["nonshock_sequence_false_alarm_rate"] or 0.0) <= MAX_NONSHOCK_SEQUENCE_FAR
        ),
        "validation_mean_detection_latency_at_most_1_5_ticks": (
            by_regime["common_mode"]["mean_detection_latency_ticks"] is not None
            and by_regime["common_mode"]["mean_detection_latency_ticks"] <= MAX_MEAN_DETECTION_LATENCY
        ),
        "validation_common_mode_event_sensitivity_improves_over_joint_baseline": (
            (by_regime["common_mode"]["event_sensitivity"] or 0.0)
            > (baseline_events["joint_pattern"]["event_sensitivity"] or 0.0)
        ),
    }
    return {
        "milestone": "E3.8.18",
        "protocol": "supervised temporal filter; train/calibration/validation use disjoint deterministic seed namespaces",
        "seeds_per_regime": seeds_per_regime,
        "training_seeds_per_regime": training_seeds,
        "sequence_length": SEQUENCE_LENGTH,
        "training_sequences": len(train),
        "calibration_sequences": len(calibration),
        "validation_sequences": len(validation),
        "seed_namespaces": {"training": 818000000, "calibration": 828000000, "validation": 928000000},
        "model_input": "ordered three-probe boolean patterns only; no regime or truth labels at inference",
        "threshold": threshold,
        "threshold_selection": {
            "method": "minimise event miss/false-alarm cost subject to predeclared calibration recall and sequence-FAR constraints",
            "minimum_event_sensitivity": MIN_EVENT_SENSITIVITY,
            "maximum_nonshock_sequence_far": MAX_NONSHOCK_SEQUENCE_FAR,
            "maximum_mean_detection_latency_ticks": MAX_MEAN_DETECTION_LATENCY,
            "calibration": calibration_selection,
        },
        "validation": {
            "temporal_filter": {"overall_event_metrics": event, "by_regime": by_regime},
            "fixed_threshold_baselines": baseline_events,
        },
        "acceptance_gates": {"results": gates, "all_passed": all(gates.values())},
        "claim_scope": "Synthetic supervised event-detection experiment only; not real telemetry, causal diagnosis, operational safety, unsupervised learning or general intelligence.",
    }
