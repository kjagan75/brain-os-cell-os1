from e0_foundation.agent import EvolutionaryAgent, ToyKnowledgeEnvironment
from e0_foundation.core import DriveModel, InternalState
from e0_foundation.memory import ExperienceMemory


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
    assert result.knowledge_coverage_after > result.knowledge_coverage_before
    assert memory.count() == 1
    record = memory.recent()[0]
    assert record["evidence_source"] == "synthetic_environment"
    assert record["confidence"] == 1.0


def test_failed_lookup_is_remembered_without_fabricating_knowledge(tmp_path):
    memory = ExperienceMemory(tmp_path / "memory.sqlite3")
    agent = EvolutionaryAgent(memory)
    result = agent.learn_one_gap(ToyKnowledgeEnvironment(), "unknown_fact")

    assert result.outcome == "unresolved"
    assert result.knowledge_coverage_after == 0.0
    assert memory.count() == 1
    assert memory.recent()[0]["confidence"] == 0.0
