import pytest

from e0_foundation.e3_9_6_relational_action_learning import RelFact
from e0_foundation.e3_9_8_to_e4_developmental_cycle import (
    AdaptiveLearningPolicy, BeliefState, DevelopmentalAgent,
    discover_relations, learn_multi_action_schemas, multi_action_training_data,
    run_developmental_evaluation, run_integrated_cycle_smoke,
)


def test_multi_action_schemas_learned_and_composed():
    result = learn_multi_action_schemas(multi_action_training_data())
    assert {"unlock", "enter", "collect"} <= set(result.models)
    assert result.composition_count == 24
    assert result.heldout_compositions_solved == 24
    assert result.invalid_orderings_rejected == 24


def test_partial_observation_preserves_unknown_and_updates_beliefs():
    at = RelFact("at", ("agent", "room"))
    key = RelFact("has_key", ("agent",))
    universe = frozenset({at, key})
    belief = BeliefState(frozenset({at}), frozenset(), universe)
    assert belief.status(key) == "unknown"
    updated = belief.update({key}, set())
    assert updated.status(key) == "true"
    assert belief.status(key) == "unknown"


def test_contradictory_observation_is_rejected():
    fact = RelFact("door_open", ("room",))
    belief = BeliefState(frozenset(), frozenset(), frozenset({fact}))
    with pytest.raises(ValueError):
        belief.update({fact}, {fact})


def test_relation_discovery_requires_recurrent_support():
    episodes = []
    for i in range(6):
        episodes.append({
            RelFact("metal", (f"obj-a-{i}",)),
            RelFact("metal", (f"obj-b-{i}",)),
            RelFact("round", (f"obj-a-{i}",)),
            RelFact("round", (f"obj-b-{i}",)),
        })
    candidates = discover_relations(episodes, min_support=4, min_stability=0.8)
    assert candidates
    assert all(x.promoted for x in candidates)
    noisy = discover_relations([episodes[0]], min_support=4)
    assert all(not x.promoted for x in noisy)


def test_adaptive_policy_changes_learning_parameters_from_feedback():
    policy = AdaptiveLearningPolicy()
    old = policy.evidence_threshold
    policy.update(success_rate=0.4, prediction_error=0.4,
                   retention_rate=0.5, sample_efficiency=0.2)
    assert policy.evidence_threshold > old
    assert policy.exploration_rate > 0.5
    assert policy.memory_replay_weight > 0.5
    assert policy.updates == 1


def test_developmental_agent_records_generations_and_retention():
    agent = DevelopmentalAgent()
    first = agent.learn_episode("maze", 4, 12, success=True,
                                prediction_error=0.1, delayed_recall=True)
    second = agent.learn_episode("warehouse", 2, 8, success=True,
                                 prediction_error=0.05, delayed_recall=True)
    assert first.generation == 1 and second.generation == 2
    assert agent.report()["generation_count"] == 2
    assert agent.report()["memory_families"] == ["maze", "warehouse"]


def test_end_to_end_evaluation_reports_guidance_and_experience_budgets():
    result = run_developmental_evaluation()
    assert result["fixed_baseline"]["successes"] == 6
    assert result["adaptive_generation"]["successes"] == 6
    assert result["guidance_reduction"] > 0
    assert result["experience_reduction"] > 0
    assert result["retention_rate"] == 1.0
    assert result["policy_updates"] == 6


def test_policy_rejects_out_of_range_feedback():
    policy = AdaptiveLearningPolicy()
    with pytest.raises(ValueError):
        policy.update(success_rate=1.2, prediction_error=0,
                      retention_rate=1, sample_efficiency=0.5)



def test_e4_runtime_wires_prediction_belief_planning_memory_revision_and_adaptation():
    result = run_integrated_cycle_smoke()
    assert result["first_step_abstained_without_prior_forecast_evidence"]
    assert result["second_step_used_forecast_and_planner"]
    assert result["belief_gate_confirmed"]
    assert result["prequential_prediction_updated"]
    assert result["episodic_memory_persisted"]
    assert result["relational_model_revision_provenance"]
    assert result["learning_policy_updated"]
