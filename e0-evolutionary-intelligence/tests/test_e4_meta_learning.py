from e0_foundation.e4_meta_learning import (
    _evaluation_tasks, _identify, hypothesis_space, run_meta_learning_experiment,
)


def test_hypothesis_space_is_complete_and_unique():
    hypotheses = hypothesis_space(8)
    assert len(hypotheses) == 840
    assert len(set(hypotheses)) == 840


def test_active_query_identifies_a_new_rule_with_fewer_queries_than_random():
    rule, features, seed = _evaluation_tasks()[0]
    from e0_foundation.e4_meta_learning import _hidden_hypothesis
    target = _hidden_hypothesis(rule, features)
    active, active_queries, active_remaining = _identify(
        target, len(features), policy="active", weight=0.0, seed=seed
    )
    random_answer, random_queries, random_remaining = _identify(
        target, len(features), policy="random", seed=seed
    )
    assert active == target and active_remaining == 1
    assert random_answer == target and random_remaining == 1
    assert active_queries < random_queries


def test_calibrated_policy_generalises_to_heldout_generations():
    result = run_meta_learning_experiment()
    assert result["calibration_generations"] == 24
    assert result["heldout_generations"] == 60
    assert result["arms"]["calibrated_active"]["exact_identification_rate"] == 1.0
    assert result["arms"]["calibrated_active"]["heldout_transition_accuracy"] == 1.0
    assert result["query_reduction_vs_random"] >= 0.20
    assert result["query_reduction_vs_fixed"] >= 0.20
    assert result["passed"]
