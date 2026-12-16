"""Evidence-based monitoring of predicted task success and observed outcomes."""

from __future__ import annotations

from dataclasses import dataclass
from math import sqrt
from typing import Any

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

    def compare_task_conditioned_with_pooled(
        self, minimum_prior_trials: int = 2
    ) -> dict[str, Any]:
        """Chronologically backtest task-specific Beta estimates against a pooled baseline.

        Each trial is scored before its outcome is added to either history. The first
        minimum_prior_trials observations are a warm-up and are not scored. This avoids
        using future outcomes to predict the past and gives both estimators the same
        held-out observations.
        """
        if minimum_prior_trials < 1:
            raise ValueError("minimum_prior_trials must be at least 1")

        history: list[int] = []
        by_context: dict[str, list[int]] = {}
        scores: dict[str, dict[str, float | int]] = {}

        for trial in self.memory.prediction_trials():
            context = str(trial["context"])
            outcome = int(trial["success"])
            if len(history) >= minimum_prior_trials:
                local_history = by_context.get(context, [])
                local_prediction = (sum(local_history) + 1) / (len(local_history) + 2)
                pooled_prediction = (sum(history) + 1) / (len(history) + 2)
                bucket = scores.setdefault(
                    context,
                    {
                        "held_out_trials": 0,
                        "task_conditioned_brier_sum": 0.0,
                        "pooled_brier_sum": 0.0,
                    },
                )
                bucket["held_out_trials"] += 1
                bucket["task_conditioned_brier_sum"] += (local_prediction - outcome) ** 2
                bucket["pooled_brier_sum"] += (pooled_prediction - outcome) ** 2

            history.append(outcome)
            by_context.setdefault(context, []).append(outcome)

        held_out = sum(int(item["held_out_trials"]) for item in scores.values())
        if held_out == 0:
            return {
                "minimum_prior_trials": minimum_prior_trials,
                "held_out_trials": 0,
                "task_conditioned_brier_score": None,
                "pooled_brier_score": None,
                "task_conditioned_brier_improvement": None,
                "per_context": {},
            }

        task_sum = sum(float(item["task_conditioned_brier_sum"]) for item in scores.values())
        pooled_sum = sum(float(item["pooled_brier_sum"]) for item in scores.values())
        per_context = {
            context: {
                "held_out_trials": int(item["held_out_trials"]),
                "task_conditioned_brier_score": (
                    float(item["task_conditioned_brier_sum"])
                    / int(item["held_out_trials"])
                ),
                "pooled_brier_score": (
                    float(item["pooled_brier_sum"]) / int(item["held_out_trials"])
                ),
            }
            for context, item in sorted(scores.items())
        }
        task_score = task_sum / held_out
        pooled_score = pooled_sum / held_out
        return {
            "minimum_prior_trials": minimum_prior_trials,
            "held_out_trials": held_out,
            "task_conditioned_brier_score": task_score,
            "pooled_brier_score": pooled_score,
            "task_conditioned_brier_improvement": pooled_score - task_score,
            "per_context": per_context,
        }
