import pytest

from e0_foundation.e3_9_5_learned_world_models import (
    Fact, Transition, learn_action_models, plan_with_learned_model,
    run_e3_9_5_experiment,
)


def test_learns_effects_from_transitions_not_declared_schemas():
    examples = tuple(
        Transition("switch", frozenset({Fact("power", "off"), Fact("noise", str(i))}),
                   frozenset({Fact("power", "on"), Fact("noise", str(i))}))
        for i in range(5)
    )
    models, rejected = learn_action_models(examples)
    assert not rejected
    assert models["switch"].adds == frozenset({Fact("power", "on")})
    assert models["switch"].deletes == frozenset({Fact("power", "off")})
    assert models["switch"].requires == frozenset({Fact("power", "off")})


def test_conflicting_effect_observations_are_rejected():
    examples = (
        Transition("unstable", frozenset({Fact("ready", "yes")}),
                   frozenset({Fact("ready", "yes"), Fact("outcome", "a")})),
        Transition("unstable", frozenset({Fact("ready", "yes")}),
                   frozenset({Fact("ready", "yes"), Fact("outcome", "b")})),
    )
    models, rejected = learn_action_models(examples, min_support=2)
    assert "unstable" not in models
    assert "unstable" in rejected


def test_insufficient_observations_are_rejected():
    observation = Transition("rare", frozenset({Fact("x", "1")}),
                             frozenset({Fact("x", "1"), Fact("y", "1")}))
    models, rejected = learn_action_models((observation,), min_support=2)
    assert not models
    assert "rare" in rejected


def test_planner_abstains_when_learned_precondition_is_missing():
    observation = tuple(
        Transition("switch", frozenset({Fact("power", "off")}),
                   frozenset({Fact("power", "on")}))
        for _ in range(3)
    )
    models, _ = learn_action_models(observation)
    result = plan_with_learned_model(frozenset({Fact("power", "unknown")}),
                                     frozenset({Fact("power", "on")}), models)
    assert result.status == "abstain"


def test_rejects_invalid_depth():
    with pytest.raises(ValueError):
        plan_with_learned_model(frozenset(), frozenset({Fact("x", "1")}), {}, max_depth=-1)


def test_full_heldout_experiment():
    result = run_e3_9_5_experiment(seed_count=80)
    assert result["acceptance_gates"]["all_passed"]
    assert result["solved_worlds"] == 80
