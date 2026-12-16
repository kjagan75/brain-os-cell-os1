"""A bounded observe-goal-act-evaluate-remember loop."""

from __future__ import annotations

from dataclasses import asdict, dataclass

from .core import DriveModel, InternalState
from .memory import ExperienceMemory


@dataclass(frozen=True)
class StepResult:
    goal: str
    action: str
    outcome: str
    knowledge_coverage_before: float
    knowledge_coverage_after: float
    memory_id: int


class ToyKnowledgeEnvironment:
    """Deterministic teaching environment; deliberately not an open-world simulator."""

    def __init__(self) -> None:
        self._facts = {"water_freezes_at": "0_C"}

    def answer(self, question: str) -> str | None:
        return self._facts.get(question)


class EvolutionaryAgent:
    def __init__(self, memory: ExperienceMemory) -> None:
        self.memory = memory
        self.drives = DriveModel()
        self.state = InternalState()

    def learn_one_gap(self, environment: ToyKnowledgeEnvironment, gap: str) -> StepResult:
        goal = self.drives.choose_goal(self.state, gap)
        if goal is None:
            raise RuntimeError("No safe, useful learning goal can be selected")
        answer = environment.answer(gap)
        if answer is None:
            outcome = "unresolved"
            confidence = 0.0
            coverage = self.state.knowledge_coverage
        else:
            outcome = f"learned:{answer}"
            confidence = 1.0
            coverage = min(1.0, self.state.knowledge_coverage + 0.25)

        memory_id = self.memory.remember(
            context=f"knowledge_gap:{gap}",
            action=goal.description,
            outcome=outcome,
            evidence_source="synthetic_environment",
            confidence=confidence,
            metadata={"goal_id": goal.goal_id, "drive": goal.drive.value},
        )
        before = self.state.knowledge_coverage
        self.state = InternalState(
            integrity=self.state.integrity,
            knowledge_coverage=coverage,
            uncertainty=max(0.0, self.state.uncertainty - (0.25 if answer else 0.0)),
            competence=min(1.0, self.state.competence + (0.1 if answer else 0.0)),
            unresolved_goals=0 if answer else 1,
            resource_budget=max(0.0, self.state.resource_budget - 0.01),
        )
        return StepResult(
            goal=goal.description,
            action="query_synthetic_environment",
            outcome=outcome,
            knowledge_coverage_before=before,
            knowledge_coverage_after=self.state.knowledge_coverage,
            memory_id=memory_id,
        )

    def status(self) -> dict[str, object]:
        return {
            "internal_state": asdict(self.state),
            "drives": [
                {"name": d.name.value, "intensity": d.intensity, "reason": d.reason}
                for d in self.drives.evaluate(self.state)
            ],
            "experience_count": self.memory.count(),
        }
