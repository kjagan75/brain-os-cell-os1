"""E3.8 Bayesian inference for a latent common-cause failure episode."""
from __future__ import annotations

from dataclasses import dataclass
import math
import random


@dataclass(frozen=True)
class CommonCauseBelief:
    probability_shock: float
    detected: bool


class BayesianCommonCauseDetector:
    """Infer an episode-level shared shock from three conditionally independent probes."""
    def __init__(
        self, *, prior_shock: float = .20,
        probe_a_failure_normal: float = .08,
        probe_b_failure_normal: float = .10,
        probe_c_failure_normal: float = .07,
        probe_a_failure_shock: float = .72,
        probe_b_failure_shock: float = .78,
        probe_c_failure_shock: float = .75,
        threshold: float = .65,
    ):
        values = (
            ("prior_shock", prior_shock), ("probe_a_failure_normal", probe_a_failure_normal),
            ("probe_b_failure_normal", probe_b_failure_normal),
            ("probe_c_failure_normal", probe_c_failure_normal),
            ("probe_a_failure_shock", probe_a_failure_shock),
            ("probe_b_failure_shock", probe_b_failure_shock),
            ("probe_c_failure_shock", probe_c_failure_shock),
            ("threshold", threshold),
        )
        for name, value in values:
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not 0 < value < 1:
                raise ValueError(f"{name} must be finite and strictly between 0 and 1")
        if threshold <= .5:
            raise ValueError("threshold must be greater than 0.5")
        self.prior_shock = float(prior_shock)
        self.normal = (float(probe_a_failure_normal), float(probe_b_failure_normal), float(probe_c_failure_normal))
        self.shock = (float(probe_a_failure_shock), float(probe_b_failure_shock), float(probe_c_failure_shock))
        self.threshold = float(threshold)

    def infer(self, failures: tuple[bool, bool, bool]) -> CommonCauseBelief:
        if not isinstance(failures, tuple) or len(failures) != 3 or any(not isinstance(x, bool) for x in failures):
            raise ValueError("failures must be a tuple of three booleans")
        likelihood_shock = 1.0
        likelihood_normal = 1.0
        for observed, p_shock, p_normal in zip(failures, self.shock, self.normal):
            likelihood_shock *= p_shock if observed else 1.0 - p_shock
            likelihood_normal *= p_normal if observed else 1.0 - p_normal
        numerator = self.prior_shock * likelihood_shock
        denominator = numerator + (1.0 - self.prior_shock) * likelihood_normal
        posterior = numerator / denominator
        return CommonCauseBelief(posterior, posterior >= self.threshold)


def _metrics(records):
    tp = sum(int(truth and detected) for truth, detected, _ in records)
    fp = sum(int(not truth and detected) for truth, detected, _ in records)
    fn = sum(int(truth and not detected) for truth, detected, _ in records)
    tn = sum(int(not truth and not detected) for truth, detected, _ in records)
    brier = sum((posterior - float(truth)) ** 2 for truth, _, posterior in records) / len(records)
    return {
        "episodes": len(records), "true_positive": tp, "false_positive": fp,
        "false_negative": fn, "true_negative": tn,
        "sensitivity": tp / (tp + fn) if tp + fn else None,
        "specificity": tn / (tn + fp) if tn + fp else None,
        "precision": tp / (tp + fp) if tp + fp else None,
        "accuracy": (tp + tn) / len(records),
        "brier_score": brier,
        "false_alarm_rate": fp / (fp + tn) if fp + tn else None,
    }


def run_common_cause_inference_experiment(*, seed_count: int = 5000):
    if isinstance(seed_count, bool) or not isinstance(seed_count, int) or seed_count < 100:
        raise ValueError("seed_count must be an integer >= 100")
    detector = BayesianCommonCauseDetector()
    results = {}
    for regime_index, regime in enumerate(("normal_only", "mixed_common_mode")):
        rng = random.Random(20900000 + regime_index)
        records = []
        for _ in range(seed_count):
            shock = regime == "mixed_common_mode" and rng.random() < detector.prior_shock
            failures = tuple(
                rng.random() < (detector.shock[i] if shock else detector.normal[i])
                for i in range(3)
            )
            belief = detector.infer(failures)
            records.append((shock, belief.detected, belief.probability_shock))
        results[regime] = _metrics(records)
    return {
        "protocol": "E3.8 Bayesian latent common-cause inference",
        "seed_count_per_regime": seed_count,
        "prior_shock_probability": detector.prior_shock,
        "normal_probe_failure_probabilities": list(detector.normal),
        "shock_probe_failure_probabilities": list(detector.shock),
        "diagnostic_probe_count": 3,
        "detection_threshold": detector.threshold,
        "conditional_independence_assumption": "three diagnostic probes are independent given latent episode state",
        "results": results,
        "claim_scope": ("Posterior inference for a stipulated latent common-cause episode using three diagnostic probes. "
                        "The prior and likelihoods are known inputs, not learned from telemetry. "
                        "No physical failure diagnosis or safety guarantee."),
        "promotion_decision": "not promoted; synthetic latent-cause inference experiment",
    }
