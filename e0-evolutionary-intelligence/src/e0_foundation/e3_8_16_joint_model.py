"""E3.8.16: compare naive conditional independence with a learned joint probe model.

The joint model estimates P(probe-pattern | latent class) directly over all
2^3 patterns. It can represent correlated failures without assuming probe
independence. Training and validation use disjoint deterministic seed streams.
"""
from __future__ import annotations

import math
import random
from collections import Counter

from .e3_8_commoncause import BayesianCommonCauseDetector

REGIMES = ("stable", "gradual_drift", "common_mode")
ALPHA = 0.5
FALSE_ALARM_COST = 1.0
MISSED_SHOCK_COST = 4.0


def _pattern_index(pattern: tuple[bool, bool, bool]) -> int:
    if (not isinstance(pattern, tuple) or len(pattern) != 3
            or any(not isinstance(value, bool) for value in pattern)):
        raise ValueError("pattern must be a tuple of three booleans")
    return sum((1 << i) for i, failed in enumerate(pattern) if failed)


class JointPatternBayes:
    """Smoothed categorical Bayes model over the complete three-probe pattern."""

    def __init__(self, *, alpha: float = ALPHA):
        if (isinstance(alpha, bool) or not isinstance(alpha, (int, float))
                or not math.isfinite(alpha) or alpha <= 0):
            raise ValueError("alpha must be finite and > 0")
        self.alpha = float(alpha)
        self._counts = {False: [0] * 8, True: [0] * 8}
        self._class_counts = Counter()
        self._fitted = False

    def fit(self, records) -> "JointPatternBayes":
        counts = {False: [0] * 8, True: [0] * 8}
        classes = Counter()
        for truth, pattern in records:
            if not isinstance(truth, bool):
                raise ValueError("truth labels must be booleans")
            counts[truth][_pattern_index(pattern)] += 1
            classes[truth] += 1
        if not classes[False] or not classes[True]:
            raise ValueError("training requires examples from both classes")
        self._counts, self._class_counts = counts, classes
        self._fitted = True
        return self

    def predict_proba(self, pattern: tuple[bool, bool, bool]) -> float:
        if not self._fitted:
            raise RuntimeError("fit must be called before predict_proba")
        index = _pattern_index(pattern)
        total = sum(self._class_counts.values())
        prior = (self._class_counts[True] + self.alpha) / (
            total + 2 * self.alpha
        )
        shock_likelihood = (
            self._counts[True][index] + self.alpha
        ) / (self._class_counts[True] + 8 * self.alpha)
        normal_likelihood = (
            self._counts[False][index] + self.alpha
        ) / (self._class_counts[False] + 8 * self.alpha)
        numerator = prior * shock_likelihood
        denominator = numerator + (1.0 - prior) * normal_likelihood
        return numerator / denominator

    def pattern_probabilities(self, truth: bool) -> list[float]:
        if not self._fitted:
            raise RuntimeError("fit must be called before reading probabilities")
        if not isinstance(truth, bool):
            raise ValueError("truth must be boolean")
        denominator = self._class_counts[truth] + 8 * self.alpha
        return [(count + self.alpha) / denominator
                for count in self._counts[truth]]


def _episode(rng: random.Random, regime: str):
    shock = regime == "common_mode" and rng.random() < 0.20
    # Ordinary drift is a shared nuisance condition, not a latent shock.
    # It induces correlated probe failures and intentionally violates naive Bayes.
    drift = regime == "gradual_drift" and rng.random() < 0.30
    if shock:
        rates = (0.72, 0.78, 0.75)
    elif drift:
        rates = (0.48, 0.52, 0.45)
    else:
        rates = (0.08, 0.10, 0.07)
    return shock, tuple(rng.random() < p for p in rates)


def _records(*, seeds: int, episodes_per_seed: int, seed_offset: int):
    rows = []
    for regime_index, regime in enumerate(REGIMES):
        for seed in range(seeds):
            rng = random.Random(seed_offset + regime_index * 1_000_000 + seed)
            for _ in range(episodes_per_seed):
                truth, pattern = _episode(rng, regime)
                rows.append((regime, truth, pattern))
    return rows


def _metrics(rows, predictor, threshold: float = 0.65):
    tp = fp = fn = tn = 0
    brier = log_loss = cost = 0.0
    eps = 1e-12
    for _, truth, pattern in rows:
        probability = min(1.0 - eps, max(eps, predictor(pattern)))
        detected = probability >= threshold
        tp += int(truth and detected)
        fp += int(not truth and detected)
        fn += int(truth and not detected)
        tn += int(not truth and not detected)
        brier += (probability - float(truth)) ** 2
        log_loss -= (math.log(probability) if truth
                     else math.log(1.0 - probability))
        cost += (FALSE_ALARM_COST if not truth and detected else 0.0)
        cost += (MISSED_SHOCK_COST if truth and not detected else 0.0)
    n = len(rows)
    return {
        "episodes": n, "true_positive": tp, "false_positive": fp,
        "false_negative": fn, "true_negative": tn,
        "sensitivity": tp / (tp + fn) if tp + fn else None,
        "false_alarm_rate": fp / (fp + tn) if fp + tn else None,
        "brier_score": brier / n, "log_loss": log_loss / n,
        "weighted_error_cost_per_episode": cost / n,
    }


def _reliability(rows, predictor, bins: int = 10):
    buckets = [[] for _ in range(bins)]
    for _, truth, pattern in rows:
        p = predictor(pattern)
        buckets[min(bins - 1, int(p * bins))].append((truth, p))
    ece = 0.0
    details = []
    for index, bucket in enumerate(buckets):
        if not bucket:
            continue
        mean_p = sum(p for _, p in bucket) / len(bucket)
        observed = sum(int(t) for t, _ in bucket) / len(bucket)
        ece += len(bucket) / sum(len(x) for x in buckets) * abs(mean_p - observed)
        details.append({"bin": index, "count": len(bucket),
                        "mean_predicted_probability": mean_p,
                        "observed_shock_rate": observed})
    return {"expected_calibration_error": ece, "bins": details}


def run_e3_8_16_model_comparison(
    *, seeds_per_regime: int = 400, episodes_per_seed: int = 10,
) -> dict:
    """Fit on calibration streams; compare models once on untouched validation."""
    for name, value in (("seeds_per_regime", seeds_per_regime),
                        ("episodes_per_seed", episodes_per_seed)):
        if isinstance(value, bool) or not isinstance(value, int) or value < 10:
            raise ValueError(f"{name} must be an integer >= 10")
    train = _records(seeds=seeds_per_regime,
                     episodes_per_seed=episodes_per_seed,
                     seed_offset=816_000_000)
    validation = _records(seeds=seeds_per_regime,
                          episodes_per_seed=episodes_per_seed,
                          seed_offset=916_000_000)
    joint = JointPatternBayes().fit((truth, pattern)
                                    for _, truth, pattern in train)
    naive = BayesianCommonCauseDetector()
    naive_predict = lambda pattern: naive.infer(pattern).probability_shock
    joint_predict = joint.predict_proba
    by_regime = {}
    for regime in REGIMES:
        subset = [row for row in validation if row[0] == regime]
        by_regime[regime] = {
            "conditional_independence": _metrics(subset, naive_predict),
            "joint_pattern": _metrics(subset, joint_predict),
        }
    naive_all = _metrics(validation, naive_predict)
    joint_all = _metrics(validation, joint_predict)
    improvements = {
        "brier_score": joint_all["brier_score"] < naive_all["brier_score"],
        "log_loss": joint_all["log_loss"] < naive_all["log_loss"],
        "weighted_error_cost": (
            joint_all["weighted_error_cost_per_episode"]
            < naive_all["weighted_error_cost_per_episode"]
        ),
    }
    return {
        "milestone": "E3.8.16",
        "protocol": "disjoint-seed supervised joint-pattern likelihood comparison",
        "seeds_per_regime": seeds_per_regime,
        "episodes_per_seed": episodes_per_seed,
        "calibration_seed_namespace": 816_000_000,
        "validation_seed_namespace": 916_000_000,
        "training_episodes": len(train),
        "validation_episodes": len(validation),
        "models": {
            "baseline": "stipulated independent Bernoulli probe likelihoods",
            "candidate": "Dirichlet-smoothed categorical likelihood over all 8 joint patterns",
        },
        "dirichlet_alpha": ALPHA,
        "validation": {
            "overall": {"conditional_independence": naive_all,
                        "joint_pattern": joint_all},
            "by_regime": by_regime,
            "posterior_reliability": {
                "conditional_independence": _reliability(validation, naive_predict),
                "joint_pattern": _reliability(validation, joint_predict),
            },
        },
        "acceptance_gates": {
            "results": improvements,
            "all_passed": all(improvements.values()),
            "rule": "candidate must improve Brier score, log loss and weighted decision cost on the same untouched validation records",
        },
        "claim_scope": (
            "Synthetic supervised model comparison only. The joint model learns "
            "from labelled synthetic episodes; it does not establish real-world "
            "causal diagnosis, unsupervised learning, operational safety or policy promotion."
        ),
    }
