"""E3.4 controlled intervention effect estimation.

The estimator accepts only explicitly randomized, context-matched pairs. Passive
co-occurrence is never treated as causal evidence.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
import math
import random
from typing import Iterable


@dataclass(frozen=True)
class InterventionTrial:
    trial_id: str
    pair_id: str
    context: str
    intervention: bool
    outcome: bool
    assignment_mode: str = "randomized"

    def __post_init__(self) -> None:
        for name in ("trial_id", "pair_id", "context"):
            value = getattr(self, name)
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"{name} must be a non-empty string")
        if not isinstance(self.intervention, bool) or not isinstance(self.outcome, bool):
            raise TypeError("intervention and outcome must be booleans")
        if self.assignment_mode not in {"randomized", "observational"}:
            raise ValueError("assignment_mode must be randomized or observational")


@dataclass(frozen=True)
class InterventionEffect:
    paired_trials: int
    treated_successes: int
    control_successes: int
    average_treatment_effect: float
    standard_error: float
    confidence_interval_95: tuple[float, float]
    discordant_pairs: int
    assignment_mode: str
    interpretation: str


def estimate_paired_intervention_effect(
    trials: Iterable[InterventionTrial],
) -> InterventionEffect:
    """Estimate paired risk difference; reject observational or malformed pairs."""
    items = list(trials)
    if any(not isinstance(item, InterventionTrial) for item in items):
        raise TypeError("trials must contain InterventionTrial values")
    if len(items) < 4:
        raise ValueError("at least two matched pairs are required")
    if any(item.assignment_mode != "randomized" for item in items):
        raise ValueError("causal effect estimation requires randomized assignment")
    trial_ids = [item.trial_id for item in items]
    if len(trial_ids) != len(set(trial_ids)):
        raise ValueError("trial_id values must be unique")

    grouped: dict[str, list[InterventionTrial]] = {}
    for item in items:
        grouped.setdefault(item.pair_id, []).append(item)
    differences: list[float] = []
    treated_successes = control_successes = discordant = 0
    for pair_id, pair in grouped.items():
        if len(pair) != 2 or {item.intervention for item in pair} != {False, True}:
            raise ValueError(f"pair {pair_id!r} must contain one treated and one control trial")
        if pair[0].context != pair[1].context:
            raise ValueError(f"pair {pair_id!r} must use the same context")
        treated = next(item for item in pair if item.intervention)
        control = next(item for item in pair if not item.intervention)
        treated_successes += int(treated.outcome)
        control_successes += int(control.outcome)
        difference = float(treated.outcome) - float(control.outcome)
        differences.append(difference)
        discordant += int(difference != 0.0)

    count = len(differences)
    if count < 2:
        raise ValueError("at least two complete matched pairs are required")
    estimate = sum(differences) / count
    variance = sum((value - estimate) ** 2 for value in differences) / (count - 1)
    standard_error = math.sqrt(variance / count)
    lower = max(-1.0, estimate - 1.96 * standard_error)
    upper = min(1.0, estimate + 1.96 * standard_error)
    return InterventionEffect(
        paired_trials=count,
        treated_successes=treated_successes,
        control_successes=control_successes,
        average_treatment_effect=estimate,
        standard_error=standard_error,
        confidence_interval_95=(lower, upper),
        discordant_pairs=discordant,
        assignment_mode="randomized",
        interpretation=(
            "paired average risk difference under randomized assignment; "
            "not a general causal-discovery mechanism"
        ),
    )


def simulate_randomized_intervention_study(
    *,
    seed: int,
    pair_count: int = 100,
    baseline_success_probability: float = 0.3,
    treated_success_probability: float = 0.6,
) -> tuple[InterventionTrial, ...]:
    """Generate a reproducible synthetic randomized matched-pair study."""
    if isinstance(seed, bool) or not isinstance(seed, int) or seed < 0:
        raise ValueError("seed must be a non-negative integer")
    if isinstance(pair_count, bool) or not isinstance(pair_count, int) or pair_count < 2:
        raise ValueError("pair_count must be an integer >= 2")
    for name, value in (
        ("baseline_success_probability", baseline_success_probability),
        ("treated_success_probability", treated_success_probability),
    ):
        if (isinstance(value, bool) or not isinstance(value, (int, float))
                or not math.isfinite(value) or not 0.0 <= value <= 1.0):
            raise ValueError(f"{name} must be a finite probability in [0, 1]")

    rng = random.Random(seed)
    trials: list[InterventionTrial] = []
    for index in range(pair_count):
        pair_id = f"pair-{index:04d}"
        context = "synthetic-task"
        treatment_first = bool(rng.getrandbits(1))
        outcomes = {
            True: rng.random() < treated_success_probability,
            False: rng.random() < baseline_success_probability,
        }
        order = (True, False) if treatment_first else (False, True)
        for position, intervention in enumerate(order):
            trials.append(InterventionTrial(
                trial_id=f"{pair_id}-unit-{position}",
                pair_id=pair_id,
                context=context,
                intervention=intervention,
                outcome=outcomes[intervention],
                assignment_mode="randomized",
            ))
    return tuple(trials)


def intervention_study_report(*, seed: int = 314159, pair_count: int = 100) -> dict[str, object]:
    trials = simulate_randomized_intervention_study(seed=seed, pair_count=pair_count)
    effect = estimate_paired_intervention_effect(trials)
    return {
        "design": "synthetic randomized matched pairs",
        "seed": seed,
        "pair_count": pair_count,
        "stipulated_baseline_probability": 0.3,
        "stipulated_treated_probability": 0.6,
        "stipulated_effect": 0.3,
        "estimated_effect": asdict(effect),
        "claim_scope": "controlled synthetic intervention estimate; no passive causal discovery",
    }
