"""E3.8.17: temporal Bayesian filtering for persistent common-mode shocks.

The detector sees only probe patterns and their order. Regime names and labels are
used by the synthetic generator/evaluator, never passed to the predictor.
"""
from __future__ import annotations

import math
import random

from .e3_8_16_joint_model import JointPatternBayes, _pattern_index
from .e3_8_commoncause import BayesianCommonCauseDetector

REGIMES = ("stable", "gradual_drift", "common_mode")
SEQUENCE_LENGTH = 12
THRESHOLD = 0.65
ALPHA = 0.5
FALSE_ALARM_COST = 1.0
MISSED_SHOCK_COST = 4.0


def _rates(regime: str, tick: int, onset: int | None, duration: int) -> tuple[float, float, float]:
    normal = (0.08, 0.10, 0.07)
    if regime == "stable":
        return normal
    if regime == "gradual_drift":
        fraction = tick / (SEQUENCE_LENGTH - 1)
        return tuple(a + fraction * (b - a) for a, b in zip(normal, (0.42, 0.46, 0.39)))
    if regime == "common_mode" and onset is not None and onset <= tick < onset + duration:
        return (0.72, 0.78, 0.75)
    return normal


def _make_sequence(rng: random.Random, regime: str):
    onset = None
    duration = 0
    if regime == "common_mode" and rng.random() < 0.20:
        onset = rng.randint(2, 7)
        duration = rng.randint(2, 4)
    observations, labels = [], []
    for tick in range(SEQUENCE_LENGTH):
        truth = onset is not None and onset <= tick < onset + duration
        rates = _rates(regime, tick, onset, duration)
        observations.append(tuple(rng.random() < p for p in rates))
        labels.append(truth)
    return observations, labels


def _dataset(*, seeds: int, seed_offset: int):
    rows = []
    for ri, regime in enumerate(REGIMES):
        for seed in range(seeds):
            rng = random.Random(seed_offset + ri * 1_000_000 + seed)
            observations, labels = _make_sequence(rng, regime)
            rows.append((regime, observations, labels))
    return rows


class TemporalBayesFilter:
    """Two-state HMM filter with learned transition and categorical emissions."""

    def __init__(self, *, alpha: float = ALPHA):
        if isinstance(alpha, bool) or not isinstance(alpha, (int, float)) or not math.isfinite(alpha) or alpha <= 0:
            raise ValueError("alpha must be finite and > 0")
        self.alpha = float(alpha)
        self._transitions = [[0.0, 0.0], [0.0, 0.0]]
        self._emissions = [[0.0] * 8 for _ in range(2)]
        self._initial = [0.0, 0.0]
        self._fitted = False

    def fit(self, sequences):
        initial = [0, 0]
        transitions = [[0, 0], [0, 0]]
        emissions = [[0] * 8 for _ in range(2)]
        sequence_count = 0
        for observations, labels in sequences:
            if len(observations) != len(labels) or not labels:
                raise ValueError("each sequence needs matching non-empty observations and labels")
            if any(not isinstance(label, bool) for label in labels):
                raise ValueError("labels must be booleans")
            states = [int(x) for x in labels]
            initial[states[0]] += 1
            sequence_count += 1
            for index, (pattern, state) in enumerate(zip(observations, states)):
                emissions[state][_pattern_index(pattern)] += 1
                if index:
                    transitions[states[index - 1]][state] += 1
        if not sequence_count or not all(sum(row) for row in emissions):
            raise ValueError("training requires observations from both states")
        a = self.alpha
        self._initial = [(x + a) / (sequence_count + 2 * a) for x in initial]
        self._transitions = [
            [(x + a) / (sum(row) + 2 * a) for x in row] for row in transitions
        ]
        self._emissions = [
            [(x + a) / (sum(row) + 8 * a) for x in row] for row in emissions
        ]
        self._fitted = True
        return self

    def filter(self, observations) -> list[float]:
        if not self._fitted:
            raise RuntimeError("fit must be called before filter")
        posterior = self._initial[:]
        results = []
        for tick, pattern in enumerate(observations):
            index = _pattern_index(pattern)
            if tick:
                posterior = [
                    sum(posterior[previous] * self._transitions[previous][state]
                        for previous in range(2))
                    for state in range(2)
                ]
            weighted = [posterior[state] * self._emissions[state][index]
                        for state in range(2)]
            total = sum(weighted)
            if total <= 0 or not math.isfinite(total):
                raise ArithmeticError("invalid filtering normalizer")
            posterior = [x / total for x in weighted]
            results.append(posterior[1])
        return results


def _metrics(records):
    tp = fp = fn = tn = 0
    brier = log_loss = cost = 0.0
    eps = 1e-12
    for truth, probability in records:
        probability = min(1 - eps, max(eps, probability))
        detected = probability >= THRESHOLD
        tp += int(truth and detected)
        fp += int(not truth and detected)
        fn += int(truth and not detected)
        tn += int(not truth and not detected)
        brier += (probability - float(truth)) ** 2
        log_loss -= math.log(probability if truth else 1 - probability)
        cost += FALSE_ALARM_COST * int(not truth and detected)
        cost += MISSED_SHOCK_COST * int(truth and not detected)
    n = len(records)
    return {
        "observations": n, "true_positive": tp, "false_positive": fp,
        "false_negative": fn, "true_negative": tn,
        "sensitivity": tp / (tp + fn) if tp + fn else None,
        "false_alarm_rate": fp / (fp + tn) if fp + tn else None,
        "brier_score": brier / n, "log_loss": log_loss / n,
        "weighted_error_cost_per_observation": cost / n,
    }


def run_e3_8_17_temporal_comparison(*, seeds_per_regime: int = 400) -> dict:
    if isinstance(seeds_per_regime, bool) or not isinstance(seeds_per_regime, int) or seeds_per_regime < 20:
        raise ValueError("seeds_per_regime must be an integer >= 20")
    train = _dataset(seeds=seeds_per_regime, seed_offset=817_000_000)
    validation = _dataset(seeds=seeds_per_regime, seed_offset=917_000_000)
    labelled_train = [
        (observations, labels) for _, observations, labels in train
    ]
    temporal = TemporalBayesFilter().fit(labelled_train)
    joint = JointPatternBayes().fit(
        (truth, pattern)
        for _, observations, labels in train
        for truth, pattern in zip(labels, observations)
    )
    independent = BayesianCommonCauseDetector()
    by_regime = {}
    all_rows = {name: [] for name in ("independent", "joint_pattern", "temporal_filter")}
    for regime in REGIMES:
        regime_rows = {name: [] for name in all_rows}
        for _, observations, labels in (row for row in validation if row[0] == regime):
            temporal_probabilities = temporal.filter(observations)
            for tick, (pattern, truth) in enumerate(zip(observations, labels)):
                probabilities = {
                    "independent": independent.infer(pattern).probability_shock,
                    "joint_pattern": joint.predict_proba(pattern),
                    "temporal_filter": temporal_probabilities[tick],
                }
                for name, probability in probabilities.items():
                    record = (truth, probability)
                    regime_rows[name].append(record)
                    all_rows[name].append(record)
        by_regime[regime] = {name: _metrics(rows) for name, rows in regime_rows.items()}
    overall = {name: _metrics(rows) for name, rows in all_rows.items()}
    baseline_cost = min(
        overall["independent"]["weighted_error_cost_per_observation"],
        overall["joint_pattern"]["weighted_error_cost_per_observation"],
    )
    candidate = overall["temporal_filter"]
    gates = {
        "improves_brier_over_both_baselines": all(
            candidate["brier_score"] < overall[name]["brier_score"]
            for name in ("independent", "joint_pattern")
        ),
        "improves_log_loss_over_both_baselines": all(
            candidate["log_loss"] < overall[name]["log_loss"]
            for name in ("independent", "joint_pattern")
        ),
        "improves_weighted_cost_over_best_baseline": (
            candidate["weighted_error_cost_per_observation"] < baseline_cost
        ),
    }
    return {
        "milestone": "E3.8.17",
        "protocol": "two-state supervised temporal Bayesian filtering; disjoint seed namespaces",
        "seeds_per_regime": seeds_per_regime,
        "sequence_length": SEQUENCE_LENGTH,
        "training_sequences": len(train),
        "validation_sequences": len(validation),
        "training_seed_namespace": 817_000_000,
        "validation_seed_namespace": 917_000_000,
        "threshold": THRESHOLD,
        "model_input": "ordered three-probe boolean patterns only; no regime or truth labels at inference",
        "models": {
            "independent": "fixed stipulated independent Bernoulli likelihoods",
            "joint_pattern": "E3.8.16 Dirichlet-smoothed joint-pattern likelihood",
            "temporal_filter": "learned two-state transition and categorical emission probabilities",
        },
        "validation": {"overall": overall, "by_regime": by_regime},
        "acceptance_gates": {
            "results": gates,
            "all_passed": all(gates.values()),
            "rule": "temporal candidate must improve Brier, log loss and weighted decision cost against both single-step baselines on untouched validation data",
        },
        "claim_scope": (
            "Synthetic supervised sequence experiment only. Regime and labels are hidden "
            "from inference but generated by a stipulated simulator. No unsupervised "
            "learning, real telemetry validation, causal diagnosis or safety claim."
        ),
    }
