"""Evidence-based monitoring of predicted task success and observed outcomes."""

from __future__ import annotations

from dataclasses import dataclass
from math import sqrt

from .memory import ExperienceMemory


@dataclass(frozen=True)
class CalibrationSummary:
    trials: int
    successes: int
    mean_predicted_success: float | None
    observed_success_rate: float | None
    brier_score: float | None
    absolute_calibration_gap: float | None
    beta_posterior_mean: float | None
    wilson_95_lower: float | None
    wilson_95_upper: float | None


class MetacognitiveMonitor:
    """Persist forecasts and compare them with outcomes; never equate confidence with truth."""

    def __init__(self, memory: ExperienceMemory) -> None:
        self.memory = memory

    def predict_success_probability(self, context: str) -> float:
        """Estimate success using only earlier outcomes in the same task context."""
        if not context.strip():
            raise ValueError("context is required")
        trials = self.memory.prediction_trials(context)
        successes = sum(int(row["success"]) for row in trials)
        return (successes + 1) / (len(trials) + 2)

    def predict_and_record(
        self, *, context: str, predicted_success_probability: float, success: bool
    ) -> int:
        if not context.strip():
            raise ValueError("context is required")
        if not 0.0 <= predicted_success_probability <= 1.0:
            raise ValueError("predicted_success_probability must be between 0 and 1")
        if not isinstance(success, bool):
            raise TypeError("success must be a bool")
        return self.memory.remember_prediction(
            context=context,
            predicted_success_probability=predicted_success_probability,
            success=success,
        )

    def evaluate(self, context: str | None = None) -> CalibrationSummary:
        trials = self.memory.prediction_trials(context)
        n = len(trials)
        if n == 0:
            return CalibrationSummary(0, 0, None, None, None, None, None, None, None)

        successes = sum(int(row["success"]) for row in trials)
        mean_prediction = sum(
            float(row["predicted_success_probability"]) for row in trials
        ) / n
        observed_rate = successes / n
        brier = sum(
            (float(row["predicted_success_probability"]) - int(row["success"])) ** 2
            for row in trials
        ) / n

        # Uniform Beta(1, 1) prior; posterior mean is a smoothed descriptive estimate.
        posterior_mean = (successes + 1) / (n + 2)

        # Wilson score interval for the observed binary success rate.
        z = 1.96
        denominator = 1 + z * z / n
        centre = (observed_rate + z * z / (2 * n)) / denominator
        margin = (
            z
            * sqrt(
                observed_rate * (1 - observed_rate) / n
                + z * z / (4 * n * n)
            )
            / denominator
        )
        return CalibrationSummary(
            trials=n,
            successes=successes,
            mean_predicted_success=mean_prediction,
            observed_success_rate=observed_rate,
            brier_score=brier,
            absolute_calibration_gap=abs(mean_prediction - observed_rate),
            beta_posterior_mean=posterior_mean,
            wilson_95_lower=max(0.0, centre - margin),
            wilson_95_upper=min(1.0, centre + margin),
        )
