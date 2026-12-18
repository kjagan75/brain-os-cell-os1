from e0_foundation.essay_demo import (
    AIKnowledgeEnvironment,
    TRAINING_ROLE_EXAMPLES,
    compose_essay,
    learn_grammar,
    run_ai_essay_demo,
)
from e0_foundation.agent import EvolutionaryAgent
from e0_foundation.memory import ExperienceMemory


def test_ai_environment_exposes_questions_without_answers():
    environment = AIKnowledgeEnvironment()
    questions = environment.available_questions()
    assert "ai_definition" in questions
    assert environment.answer("not_a_known_question") is None
    assert environment.answer("ai_definition") is not None


def test_grammar_is_inferred_from_labelled_examples():
    grammar = learn_grammar(TRAINING_ROLE_EXAMPLES)
    assert grammar.role_order == ("subject", "verb", "object")
    assert grammar.support == 3


def test_grammar_rejects_malformed_training_examples():
    try:
        learn_grammar((("subject", "object"),))
    except ValueError:
        pass
    else:
        raise AssertionError("malformed grammar examples must be rejected")


def test_e0_learns_ai_propositions_and_generates_exactly_100_words(tmp_path):
    result = run_ai_essay_demo(tmp_path / "ai-essay.sqlite3")
    essay = result["essay"]
    assert essay["word_count"] == 100
    assert len(essay["paragraph"].split()) == 100
    assert essay["sentence_count"] == 7
    assert result["learned_fact_count"] == 7
    assert result["llm_used"] is False
    assert len(result["learning_steps"]) == 7
    assert all(item["evidence_source"] == "synthetic_environment" for item in essay["evidence"])
    assert "Artificial intelligence is a branch of computing" in essay["paragraph"]
    assert "human oversight" in essay["paragraph"]


def test_essay_uses_persisted_facts_after_agent_restart(tmp_path):
    database = tmp_path / "restart.sqlite3"
    memory = ExperienceMemory(database)
    agent = EvolutionaryAgent(memory)
    agent.run_autonomous_cycle(AIKnowledgeEnvironment(), max_steps=20)

    restarted_memory = ExperienceMemory(database)
    grammar = learn_grammar(TRAINING_ROLE_EXAMPLES)
    result = compose_essay(restarted_memory, grammar)
    assert result["word_count"] == 100
    assert all(item["memory_fact_id"] for item in result["evidence"])


def test_missing_fact_blocks_generation_instead_of_fabricating(tmp_path):
    memory = ExperienceMemory(tmp_path / "incomplete.sqlite3")
    memory.remember_fact(
        concept="ai_definition",
        value='{"subject":"AI","verb":"is","object":"a field"}',
        evidence_source="test",
        confidence=1.0,
    )
    grammar = learn_grammar(TRAINING_ROLE_EXAMPLES)
    try:
        compose_essay(memory, grammar)
    except ValueError as error:
        assert "required proposition has not been learned" in str(error)
    else:
        raise AssertionError("essay generation must stop when knowledge is missing")


def test_generation_is_recorded_with_fact_provenance(tmp_path):
    database = tmp_path / "trace.sqlite3"
    result = run_ai_essay_demo(database)
    memory = ExperienceMemory(database)
    records = memory.recent(limit=1)
    assert records[0]["context"] == "language_generation:ai_essay"
    assert records[0]["evidence_source"] == "e0_sqlite_learned_facts"
    assert records[0]["metadata_json"]
    assert result["generation_record_id"] == records[0]["id"]
