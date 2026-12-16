"""Primitive internal state, needs, drives, and bounded goal selection."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum


class DriveName(StrEnum):
    INTEGRITY = "integrity"
    LEARNING = "learning"
    CURIOSITY = "curiosity"
    COMPETENCE = "competence"
    ACHIEVEMENT = "achievement"
    ADAPTATION = "adaptation"


@dataclass(frozen=True)
class InternalState:
    integrity: float = 1.0
    knowledge_coverage: float = 0.0
    uncertainty: float = 1.0
    competence: float = 0.0
    unresolved_goals: int = 0
    resource_budget: float = 1.0

    def __post_init__(self) -> None:
        for name in ("integrity", "knowledge_coverage", "uncertainty", "competence", "resource_budget"):
            value = getattr(self, name)
            if not 0.0 <= value <= 1.0:
                raise ValueError(f"{name} must be between 0 and 1")
        if self.unresolved_goals < 0:
            raise ValueError("unresolved_goals cannot be negative")


@dataclass(frozen=True)
class Drive:
    name: DriveName
    intensity: float
    reason: str


@dataclass(frozen=True)
class Goal:
    goal_id: str
    description: str
    drive: DriveName
    expected_benefit: float
    estimated_cost: float


@dataclass
class DriveModel:
    """Transparent baseline drive model; weights are explicit and testable."""

    weights: dict[DriveName, float] = field(default_factory=lambda: {
        DriveName.INTEGRITY: 1.0,
        DriveName.LEARNING: 0.8,
        DriveName.CURIOSITY: 0.7,
        DriveName.COMPETENCE: 0.7,
        DriveName.ACHIEVEMENT: 0.6,
        DriveName.ADAPTATION: 0.6,
    })

    def evaluate(self, state: InternalState) -> list[Drive]:
        raw = {
            DriveName.INTEGRITY: 1.0 - state.integrity,
            DriveName.LEARNING: 1.0 - state.knowledge_coverage,
            DriveName.CURIOSITY: state.uncertainty,
            DriveName.COMPETENCE: 1.0 - state.competence,
            DriveName.ACHIEVEMENT: min(1.0, state.unresolved_goals / 3.0),
            DriveName.ADAPTATION: state.uncertainty * (1.0 - state.competence),
        }
        reasons = {
            DriveName.INTEGRITY: "internal integrity is below its target",
            DriveName.LEARNING: "knowledge coverage is incomplete",
            DriveName.CURIOSITY: "the current world model contains uncertainty",
            DriveName.COMPETENCE: "task competence can be improved",
            DriveName.ACHIEVEMENT: "goals remain unresolved",
            DriveName.ADAPTATION: "uncertainty and limited competence coincide",
        }
        drives = [
            Drive(name, max(0.0, min(1.0, value * self.weights[name])), reasons[name])
            for name, value in raw.items()
        ]
        return sorted(drives, key=lambda item: (-item.intensity, item.name.value))

    def choose_goal(self, state: InternalState, known_gap: str) -> Goal | None:
        if state.integrity < 0.5 or state.resource_budget < 0.1:
            return None
        if not known_gap.strip():
            return None
        drives = self.evaluate(state)
        learning = next(d for d in drives if d.name == DriveName.LEARNING)
        curiosity = next(d for d in drives if d.name == DriveName.CURIOSITY)
        if max(learning.intensity, curiosity.intensity) < 0.1:
            return None
        return Goal(
            goal_id=f"learn:{known_gap.strip()}",
            description=f"Investigate and reduce knowledge gap: {known_gap.strip()}",
            drive=learning.name if learning.intensity >= curiosity.intensity else curiosity.name,
            expected_benefit=round(max(learning.intensity, curiosity.intensity), 4),
            estimated_cost=0.1,
        )
