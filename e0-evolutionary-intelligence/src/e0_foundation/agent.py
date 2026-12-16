"""A bounded observe-goal-act-evaluate-remember loop with gap discovery."""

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
    """Small deterministic environment exposing queryable concepts, not their answers."""

    def __init__(self) -> None:
        self._facts = {
            "water_freezes_at": "0_C",
            "water_boils_at_standard_pressure": "100_C",
            "minutes_in_one_hour": "60",
        }

    def available_questions(self) -> tuple[str, ...]:
        """Expose the environment's concept inventory without exposing fact values."""
        return tuple(self._facts)

    def answer(self, question: str) -> str | None:
        return self._facts.get(question)


class EvolutionaryAgent:
    def __init__(self, memory: ExperienceMemory) -> None:
        self.memory = memory
        self.drives = DriveModel()
        saved = memory.load_state()
        self.state = InternalState(**saved) if saved else InternalState()

    def _persist_state(self) -> None:
        self.memory.save_state(asdict(self.state))

    def discover_gaps(self, environment: ToyKnowledgeEnvironment) -> list[str]:
        """Find environment concepts for which no sufficiently trusted fact is stored."""
        return [
            concept for concept in environment.available_questions()
            if self.memory.learned_fact(concept) is None
        ]

    def learn_one_gap(self, environment: ToyKnowledgeEnvironment, gap: str) -> StepResult:
        goal = self.drives.choose_goal(self.state, gap)
        if goal is None:
            raise RuntimeError("No safe, useful learning goal can be selected")
        answer = environment.answer(gap)
        before = self.state.knowledge_coverage
        if answer is None:
            outcome = "unresolved"
            confidence = 0.0
        else:
            outcome = f"learned:{answer}"
            confidence = 1.0
            self.memory.remember_fact(
                concept=gap,
                value=answer,
                evidence_source="synthetic_environment",
                confidence=confidence,
            )

        memory_id = self.memory.remember(
            context=f"knowledge_gap:{gap}",
            action=goal.description,
            outcome=outcome,
            evidence_source="synthetic_environment",
            confidence=confidence,
            metadata={"goal_id": goal.goal_id, "drive": goal.drive.value},
        )
        known_count = len(self.memory.learned_concepts())
        # Coverage is measured against this environment's known inventory in the
        # autonomous loop; for a manually supplied gap it is only a local progress signal.
        coverage = self.state.knowledge_coverage
        if answer is not None:
            coverage = max(coverage, min(1.0, known_count / 3.0))
        self.state = InternalState(
            integrity=self.state.integrity,
            knowledge_coverage=coverage,
            uncertainty=max(0.0, 1.0 - coverage),
            competence=min(1.0, self.state.competence + (0.1 if answer else 0.0)),
            unresolved_goals=0 if answer else self.state.unresolved_goals + 1,
            resource_budget=max(0.0, self.state.resource_budget - 0.01),
        )
        self._persist_state()
        return StepResult(
            goal=goal.description,
            action="query_synthetic_environment",
            outcome=outcome,
            knowledge_coverage_before=before,
            knowledge_coverage_after=self.state.knowledge_coverage,
            memory_id=memory_id,
        )

    def run_autonomous_cycle(
        self, environment: ToyKnowledgeEnvironment, max_steps: int = 10
    ) -> list[StepResult]:
        """Autonomously discover and pursue available knowledge gaps, within a step budget."""
        if max_steps < 1:
            raise ValueError("max_steps must be positive")
        results: list[StepResult] = []
        total = len(environment.available_questions())
        while len(results) < max_steps:
            gaps = self.discover_gaps(environment)
            if not gaps:
                break
            result = self.learn_one_gap(environment, gaps[0])
            results.append(result)
            coverage = len(self.memory.learned_concepts()) / total if total else 1.0
            self.state = InternalState(
                integrity=self.state.integrity,
                knowledge_coverage=min(1.0, coverage),
                uncertainty=max(0.0, 1.0 - coverage),
                competence=self.state.competence,
                unresolved_goals=self.state.unresolved_goals,
                resource_budget=self.state.resource_budget,
            )
            self._persist_state()
        return results

    def status(self) -> dict[str, object]:
        return {
            "internal_state": asdict(self.state),
            "drives": [
                {"name": d.name.value, "intensity": d.intensity, "reason": d.reason}
                for d in self.drives.evaluate(self.state)
            ],
            "experience_count": self.memory.count(),
            "learned_concepts": self.memory.learned_concepts(),
        }
