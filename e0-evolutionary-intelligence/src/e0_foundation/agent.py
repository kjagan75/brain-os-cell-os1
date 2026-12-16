"""A bounded observe-goal-act-evaluate-remember loop with gap discovery."""

from __future__ import annotations

from dataclasses import asdict, dataclass

from .core import DriveModel, InternalState
from .memory import ExperienceMemory
from .metacognition import MetacognitiveMonitor


@dataclass(frozen=True)
class StepResult:
    goal: str
    action: str
    outcome: str
    knowledge_coverage_before: float
    knowledge_coverage_after: float
    memory_id: int
    predicted_success_probability: float
    observed_success: bool
    prediction_trial_id: int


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
        self.metacognition = MetacognitiveMonitor(memory)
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

        # Forecast before querying the environment. The estimate uses only earlier
        # outcomes from this task family, with a transparent Beta(1, 1) prior.
        task_context = "synthetic_fact_lookup"
        predicted_success = self.metacognition.predict_success_probability(task_context)
        answer = environment.answer(gap)
        observed_success = answer is not None
        prediction_trial_id = self.metacognition.predict_and_record(
            context=task_context,
            predicted_success_probability=predicted_success,
            success=observed_success,
        )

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
            metadata={
                "goal_id": goal.goal_id,
                "drive": goal.drive.value,
                "task_context": task_context,
                "predicted_success_probability": predicted_success,
                "prediction_trial_id": prediction_trial_id,
            },
        )
        inventory_size = len(environment.available_questions())
        known_count = len(self.memory.learned_concepts())
        coverage = self.state.knowledge_coverage
        if answer is not None and inventory_size:
            coverage = max(coverage, min(1.0, known_count / inventory_size))
        self.state = InternalState(
            integrity=self.state.integrity,
            knowledge_coverage=coverage,
            uncertainty=max(0.0, 1.0 - coverage),
            # Competence is no longer increased by a hand-coded constant. The
            # task-conditioned posterior is exposed separately in status().
            competence=self.state.competence,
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
            predicted_success_probability=predicted_success,
            observed_success=observed_success,
            prediction_trial_id=prediction_trial_id,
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
            "task_competence": asdict(
                self.metacognition.evaluate(context="synthetic_fact_lookup")
            ),
        }
