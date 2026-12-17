"""Repeatable-seed and distribution-shift experiments for E3.6."""
from __future__ import annotations

import random
from statistics import mean
from typing import Any

from .predictive import evaluate_prequential


def _mean_bootstrap_interval(values: list[float], *, seed: int, resamples: int = 5000) -> list[float]:
    if not values:
        raise ValueError("values must not be empty")
    rng = random.Random(seed)
    means = sorted(mean(rng.choice(values) for _ in values) for _ in range(resamples))
    def percentile(q: float) -> float:
        position = (len(means) - 1) * q
        lower = int(position)
        upper = min(lower + 1, len(means) - 1)
        fraction = position - lower
        return means[lower] * (1 - fraction) + means[upper] * fraction
    return [percentile(0.025), percentile(0.975)]


def run_predictive_robustness(
    *, seed_count: int = 30, training_per_context: int = 200,
    held_out_per_context: int = 100, base_seed: int = 3600,
) -> dict[str, Any]:
    """Compare context-conditioned forecasts with a pooled baseline.

    Nominal regime keeps context rates stable. Shifted regime reverses both
    context rates after training. Each seed is an independent generated task.
    """
    for name, value, minimum in (
        ("seed_count", seed_count, 2),
        ("training_per_context", training_per_context, 2),
        ("held_out_per_context", held_out_per_context, 2),
    ):
        if isinstance(value, bool) or not isinstance(value, int) or value < minimum:
            raise ValueError(f"{name} must be an integer >= {minimum}")

    regimes: dict[str, Any] = {}
    for regime_index, regime in enumerate(("nominal", "shifted")):
        paired_improvements: list[float] = []
        brier_scores: list[float] = []
        baseline_scores: list[float] = []
        calibration_gaps: list[float] = []
        log_losses: list[float] = []
        for seed_index in range(seed_count):
            rng = random.Random(base_seed + regime_index * 100_000 + seed_index)
            train: list[tuple[str, str, bool]] = []
            held_out: list[tuple[str, str, bool]] = []
            training_rates = {"A": 0.8, "B": 0.2}
            test_rates = (training_rates if regime == "nominal"
                          else {"A": 0.2, "B": 0.8})
            for context in ("A", "B"):
                train.extend(
                    (context, "short", rng.random() < training_rates[context])
                    for _ in range(training_per_context)
                )
                held_out.extend(
                    (context, "short", rng.random() < test_rates[context])
                    for _ in range(held_out_per_context)
                )
            rng.shuffle(train)
            # Fixed context order makes the prequential adaptation path reproducible.
            report = evaluate_prequential(train, held_out)
            paired_improvements.append(float(report.improvement_over_baseline))
            brier_scores.append(float(report.brier_score))
            baseline_scores.append(float(report.baseline_brier_score))
            calibration_gaps.append(float(report.calibration_gap))
            log_losses.append(float(report.log_loss))

        regimes[regime] = {
            "independent_seeds": seed_count,
            "training_trials": seed_count * training_per_context * 2,
            "held_out_trials": seed_count * held_out_per_context * 2,
            "mean_context_model_brier": mean(brier_scores),
            "mean_pooled_baseline_brier": mean(baseline_scores),
            "mean_improvement_over_pooled": mean(paired_improvements),
            "paired_seed_improvement_95_percentile_interval":
                _mean_bootstrap_interval(paired_improvements, seed=base_seed + regime_index),
            "mean_log_loss": mean(log_losses),
            "mean_calibration_gap": mean(calibration_gaps),
            "promotion_decision": "not promoted; synthetic controlled benchmark only",
        }

    return {
        "protocol": "E3.6.9-12 repeated-seed prequential robustness",
        "seed_count": seed_count,
        "training_per_context": training_per_context,
        "held_out_per_context": held_out_per_context,
        "training_rates": {"A": 0.8, "B": 0.2},
        "nominal_held_out_rates": {"A": 0.8, "B": 0.2},
        "shifted_held_out_rates": {"A": 0.2, "B": 0.8},
        "improvement_definition": "pooled baseline Brier minus context model Brier; positive favours context model",
        "regimes": regimes,
        "claim_scope": (
            "Synthetic binary outcomes with known context rates; repeated-seed "
            "robustness and one abrupt rate-reversal stress test only. No external "
            "validity, causal understanding, or policy-promotion claim."
        ),
    }
