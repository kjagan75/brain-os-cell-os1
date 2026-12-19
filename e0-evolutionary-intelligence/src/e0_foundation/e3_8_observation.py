"""E3.8 Bayesian belief updates under noisy, partial observations.

Sensor sensitivity/specificity and the prior are supplied inputs. The observer
does not learn sensor reliability; it updates belief from repeated readings and
abstains when confidence is insufficient. Simulation only.
"""
from __future__ import annotations

from dataclasses import dataclass
import math
import random


@dataclass(frozen=True)
class BeliefDecision:
    fact: str
    probability_true: float
    decision: str
    observations: int


class BayesianFactObserver:
    def __init__(
        self, *, prior: float = 0.5, sensitivity: float = 0.85,
        specificity: float = 0.90, threshold: float = 0.85,
    ):
        for name, value in (("prior", prior), ("sensitivity", sensitivity),
                            ("specificity", specificity), ("threshold", threshold)):
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not 0 < value < 1:
                raise ValueError(f"{name} must be finite and strictly between 0 and 1")
        if threshold <= 0.5:
            raise ValueError("threshold must be greater than 0.5")
        self.prior = float(prior)
        self.sensitivity = float(sensitivity)
        self.specificity = float(specificity)
        self.threshold = float(threshold)
        self._beliefs: dict[str, float] = {}
        self._counts: dict[str, int] = {}

    def observe(self, fact: str, sensor_reports_true: bool) -> BeliefDecision:
        if not isinstance(fact, str) or not fact.strip():
            raise ValueError("fact must be a non-empty string")
        if not isinstance(sensor_reports_true, bool):
            raise ValueError("sensor report must be boolean")
        prior = self._beliefs.get(fact, self.prior)
        if sensor_reports_true:
            likelihood_true = self.sensitivity
            likelihood_false = 1.0 - self.specificity
        else:
            likelihood_true = 1.0 - self.sensitivity
            likelihood_false = self.specificity
        numerator = prior * likelihood_true
        denominator = numerator + (1.0 - prior) * likelihood_false
        posterior = numerator / denominator
        self._beliefs[fact] = posterior
        self._counts[fact] = self._counts.get(fact, 0) + 1
        return self.decision(fact)

    def probability(self, fact: str) -> float:
        if not isinstance(fact, str) or not fact.strip():
            raise ValueError("fact must be a non-empty string")
        return self._beliefs.get(fact, self.prior)

    def decision(self, fact: str) -> BeliefDecision:
        probability = self.probability(fact)
        if probability >= self.threshold:
            decision = "confirmed_true"
        elif probability <= 1.0 - self.threshold:
            decision = "confirmed_false"
        else:
            decision = "abstain"
        return BeliefDecision(fact, probability, decision, self._counts.get(fact, 0))


def _sample_sensor(rng: random.Random, truth: bool, sensitivity: float, specificity: float) -> bool:
    return rng.random() < (sensitivity if truth else 1.0 - specificity)


def run_noisy_partial_observation_experiment(
    *, seed_count: int = 1000, readings_per_fact: int = 3, threshold: float = 0.85,
):
    if isinstance(seed_count, bool) or not isinstance(seed_count, int) or seed_count < 100:
        raise ValueError("seed_count must be an integer >= 100")
    if isinstance(readings_per_fact, bool) or not isinstance(readings_per_fact, int) or readings_per_fact < 1:
        raise ValueError("readings_per_fact must be a positive integer")
    if isinstance(threshold, bool) or not isinstance(threshold, (int, float)) or not math.isfinite(threshold) or not 0.5 < threshold < 1:
        raise ValueError("threshold must be between 0.5 and 1")

    sensor_regimes = {
        "moderate_noise": (0.85, 0.90),
        "high_noise": (0.65, 0.65),
        "low_noise": (0.98, 0.98),
    }
    output = {}
    for regime_index, (name, (sensitivity, specificity)) in enumerate(sensor_regimes.items()):
        rng = random.Random(20600000 + regime_index)
        brier, naive_correct = 0.0, 0
        decided = correct = false_activation = missed_true = abstained = 0
        decision_counts = {"confirmed_true": 0, "confirmed_false": 0, "abstain": 0}
        for episode in range(seed_count):
            truth = rng.random() < 0.5
            observer = BayesianFactObserver(
                prior=0.5, sensitivity=sensitivity, specificity=specificity,
                threshold=threshold,
            )
            first_report = None
            for reading in range(readings_per_fact):
                report = _sample_sensor(rng, truth, sensitivity, specificity)
                if first_report is None:
                    first_report = report
                observer.observe("precondition:ready", report)
            belief = observer.probability("precondition:ready")
            decision = observer.decision("precondition:ready").decision
            brier += (belief - float(truth)) ** 2
            naive_correct += int(first_report == truth)
            decision_counts[decision] += 1
            if decision == "abstain":
                abstained += 1
            else:
                decided += 1
                correct += int((decision == "confirmed_true") == truth)
                false_activation += int(decision == "confirmed_true" and not truth)
                missed_true += int(decision == "confirmed_false" and truth)
        output[name] = {
            "sensitivity": sensitivity,
            "specificity": specificity,
            "episodes": seed_count,
            "readings_per_fact": readings_per_fact,
            "naive_single_read_accuracy": naive_correct / seed_count,
            "bayesian_posterior_brier_score": brier / seed_count,
            "decision_counts": decision_counts,
            "decision_coverage": decided / seed_count,
            "accuracy_when_decided": correct / decided if decided else None,
            "false_activation_rate_per_episode": false_activation / seed_count,
            "missed_true_rate_per_episode": missed_true / seed_count,
            "abstention_rate": abstained / seed_count,
        }
    return {
        "protocol": "E3.8 noisy partial observation and Bayesian belief gating",
        "seed_count": seed_count,
        "readings_per_fact": readings_per_fact,
        "decision_threshold": threshold,
        "sensor_reliability": "stipulated and known to the observer; not learned",
        "regimes": output,
        "claim_scope": ("Repeated noisy binary observations update Bayesian belief in a symbolic precondition. "
                        "A threshold gate abstains under uncertainty. This does not learn sensor reliability, "
                        "infer hidden causal state, or authorize real actions."),
        "promotion_decision": "not promoted; synthetic partial-observability experiment",
    }
