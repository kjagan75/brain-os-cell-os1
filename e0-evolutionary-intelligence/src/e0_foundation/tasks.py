"""Controlled synthetic task families with explicit training and held-out trials.

This module supplies benchmark data, not a claim that the agent solved open-world tasks.
"""

from __future__ import annotations

from dataclasses import dataclass
import random


@dataclass(frozen=True)
class TaskFamily:
    name: str
    difficulty: float
    training_outcomes: tuple[bool, ...]
    held_out_outcomes: tuple[bool, ...]

    def __post_init__(self) -> None:
        if not self.name.strip():
            raise ValueError("task family name is required")
        if not 0.0 <= self.difficulty <= 1.0:
            raise ValueError("difficulty must be between 0 and 1")
        if not self.training_outcomes:
            raise ValueError("each task family needs training outcomes")
        if not self.held_out_outcomes:
            raise ValueError("each task family needs held-out outcomes")
        if any(not isinstance(value, bool) for value in self.training_outcomes):
            raise TypeError("training outcomes must be booleans")
        if any(not isinstance(value, bool) for value in self.held_out_outcomes):
            raise TypeError("held-out outcomes must be booleans")


class ControlledTaskEnvironment:
    """Finite, deterministic benchmark with separated training and held-out trials."""

    def __init__(self, families: tuple[TaskFamily, ...] | None = None) -> None:
        self.families = families or (
            TaskFamily(
                name="symbol_recall",
                difficulty=0.2,
                training_outcomes=(True, True, False, True, True, False, True, True),
                held_out_outcomes=(True, False, True, True),
            ),
            TaskFamily(
                name="relational_inference",
                difficulty=0.65,
                training_outcomes=(True, False, False, True, False, False, True, False),
                held_out_outcomes=(False, True, False, False),
            ),
            TaskFamily(
                name="compositional_planning",
                difficulty=0.9,
                training_outcomes=(False, False, True, False, False, False, True, False),
                held_out_outcomes=(False, False, True, False),
            ),
        )
        names = [family.name for family in self.families]
        if len(names) != len(set(names)):
            raise ValueError("task family names must be unique")

    def training_data(self) -> dict[str, tuple[bool, ...]]:
        return {family.name: family.training_outcomes for family in self.families}

    def held_out_data(self) -> dict[str, tuple[bool, ...]]:
        return {family.name: family.held_out_outcomes for family in self.families}

    def difficulty_by_family(self) -> dict[str, float]:
        return {family.name: family.difficulty for family in self.families}

    @classmethod
    def from_seed(cls, seed: int, *, regime: str = "nominal",
                  training_trials: int = 32, held_out_trials: int = 32
                  ) -> "ControlledTaskEnvironment":
        """Build a reproducible synthetic split; regime probabilities are stipulated."""
        if not isinstance(seed, int) or isinstance(seed, bool) or seed < 0:
            raise ValueError("seed must be a non-negative integer")
        if regime not in {"nominal", "shifted"}:
            raise ValueError("regime must be 'nominal' or 'shifted'")
        if any(not isinstance(n, int) or isinstance(n, bool) or n < 1
               for n in (training_trials, held_out_trials)):
            raise ValueError("trial counts must be positive integers")
        probabilities = (
            {"symbol_recall": 0.82, "relational_inference": 0.62,
             "compositional_planning": 0.42}
            if regime == "nominal" else
            {"symbol_recall": 0.68, "relational_inference": 0.48,
             "compositional_planning": 0.28}
        )
        difficulty = {"symbol_recall": 0.2, "relational_inference": 0.65,
                      "compositional_planning": 0.9}
        rng = random.Random(seed)
        families = []
        for name, probability in probabilities.items():
            train = tuple(rng.random() < probability for _ in range(training_trials))
            heldout = tuple(rng.random() < probability for _ in range(held_out_trials))
            families.append(TaskFamily(name, difficulty[name], train, heldout))
        return cls(tuple(families))
