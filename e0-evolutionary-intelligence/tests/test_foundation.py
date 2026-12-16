import pytest

from e0_foundation.agent import EvolutionaryAgent, ToyKnowledgeEnvironment
from e0_foundation.core import DriveModel, InternalState
from e0_foundation.memory import ExperienceMemory
from e0_foundation.metacognition import MetacognitiveMonitor


def test_drive_model_prioritises_learning_when_knowledge_is_missing():
    drives = DriveModel().evaluate(InternalState())
    assert drives[0].name.value in {"learning", "curiosity"}
    assert all(0.0 <= drive.intensity <= 1.0 for drive in drives)


def test_integrity_guard_blocks_goal_generation():
    state = InternalState(integrity=0.2)
    assert DriveModel().choose_goal(state, "unknown") is None


def test_empty_gap_does_not_create_goal():
    assert DriveModel().choose_goal(InternalState(), "  ") is None


def test_agent_learns_and_persists_experience(tmp_path):
    memory = ExperienceMemory(tmp_path / "memory.sqlite3")
    agent = EvolutionaryAgent(memory)
    result = agent.learn_one_gap(ToyKnowledgeEnvironment(), "water_freezes_at")

    assert result.outcome == "learned:0_C"
    assert result.knowledge_coverage_after == 1 / 3
    assert memory.count() == 1
    record = memory.recent()[0]
    assert record["evidence_source"] == "synthetic_environment"
    assert record["confidence"] == 1.0
    assert memory.learned_fact("water_freezes_at")["value"] == "0_C"


def test_failed_lookup_is_remembered_without_fabricating_knowledge(tmp_path):
    memory = ExperienceMemory(tmp_path / "memory.sqlite3")
    agent = EvolutionaryAgent(memory)
    result = agent.learn_one_gap(ToyKnowledgeEnvironment(), "unknown_fact")

    assert result.outcome == "unresolved"
    assert result.knowledge_coverage_after == 0.0
    assert memory.count() == 1
    assert memory.recent()[0]["confidence"] == 0.0
    assert memory.learned_fact("unknown_fact") is None


def test_agent_discovers_and_learns_multiple_gaps_without_supplied_goal_list(tmp_path):
    memory = ExperienceMemory(tmp_path / "memory.sqlite3")
    agent = EvolutionaryAgent(memory)
    environment = ToyKnowledgeEnvironment()

    results = agent.run_autonomous_cycle(environment)

    assert len(results) == 3
    assert all(result.outcome.startswith("learned:") for result in results)
    assert agent.status()["internal_state"]["knowledge_coverage"] == 1.0
    assert len(agent.status()["learned_concepts"]) == 3


def test_learning_and_internal_state_survive_agent_restart(tmp_path):
    database = tmp_path / "persistent.sqlite3"
    first_memory = ExperienceMemory(database)
    first_agent = EvolutionaryAgent(first_memory)
    first_agent.run_autonomous_cycle(ToyKnowledgeEnvironment(), max_steps=1)
    first_state = first_agent.status()["internal_state"]

    second_agent = EvolutionaryAgent(ExperienceMemory(database))
    assert second_agent.status()["internal_state"] == first_state
    remaining = second_agent.run_autonomous_cycle(ToyKnowledgeEnvironment())
    assert len(remaining) == 2
    assert second_agent.status()["internal_state"]["knowledge_coverage"] == 1.0


def test_completed_environment_does_not_repeat_learning(tmp_path):
    database = tmp_path / "memory.sqlite3"
    memory = ExperienceMemory(database)
    agent = EvolutionaryAgent(memory)
    environment = ToyKnowledgeEnvironment()
    agent.run_autonomous_cycle(environment)

    restarted = EvolutionaryAgent(ExperienceMemory(database))
    assert restarted.run_autonomous_cycle(environment) == []


def test_inventory_coverage_is_not_hard_coded_to_one_environment_size(tmp_path):
    class TwoFactEnvironment:
        def available_questions(self):
            return ("first", "second")

        def answer(self, question):
            return {"first": "a", "second": "b"}.get(question)

    agent = EvolutionaryAgent(ExperienceMemory(tmp_path / "two.sqlite3"))
    result = agent.learn_one_gap(TwoFactEnvironment(), "first")
    assert result.knowledge_coverage_after == 0.5


def test_invalid_fact_confidence_is_rejected(tmp_path):
    memory = ExperienceMemory(tmp_path / "memory.sqlite3")
    try:
        memory.remember_fact(
            concept="x", value="y", evidence_source="test", confidence=1.5
        )
    except ValueError:
        pass
    else:
        raise AssertionError("invalid confidence should be rejected")


def test_metacognitive_monitor_scores_prediction_calibration(tmp_path):
    monitor = MetacognitiveMonitor(ExperienceMemory(tmp_path / "monitor.sqlite3"))
    for probability, success in ((0.9, True), (0.8, True), (0.7, False), (0.6, False)):
        monitor.predict_and_record(
            context="basic-recall",
            predicted_success_probability=probability,
            success=success,
        )

    result = monitor.evaluate()
    assert result.trials == 4
    assert result.successes == 2
    assert result.mean_predicted_success == pytest.approx(0.75)
    assert result.observed_success_rate == pytest.approx(0.5)
    assert result.brier_score == pytest.approx(0.225)
    assert result.absolute_calibration_gap == pytest.approx(0.25)
    assert result.beta_posterior_mean == pytest.approx(0.5)
    assert 0.0 <= result.wilson_95_lower < 0.5 < result.wilson_95_upper <= 1.0


def test_metacognitive_monitor_empty_state_is_explicit(tmp_path):
    result = MetacognitiveMonitor(
        ExperienceMemory(tmp_path / "empty-monitor.sqlite3")
    ).evaluate()
    assert result.trials == 0
    assert result.brier_score is None
    assert result.wilson_95_lower is None


def test_prediction_trials_persist_across_memory_restart(tmp_path):
    database = tmp_path / "predictions.sqlite3"
    first = MetacognitiveMonitor(ExperienceMemory(database))
    first.predict_and_record(
        context="novel-task",
        predicted_success_probability=0.4,
        success=False,
    )

    restarted = MetacognitiveMonitor(ExperienceMemory(database))
    result = restarted.evaluate()
    assert result.trials == 1
    assert result.observed_success_rate == 0.0
    assert result.mean_predicted_success == pytest.approx(0.4)


def test_invalid_prediction_probability_is_rejected(tmp_path):
    monitor = MetacognitiveMonitor(ExperienceMemory(tmp_path / "invalid.sqlite3"))
    try:
        monitor.predict_and_record(
            context="bad", predicted_success_probability=1.2, success=True
        )
    except ValueError:
        pass
    else:
        raise AssertionError("out-of-range prediction should be rejected")
