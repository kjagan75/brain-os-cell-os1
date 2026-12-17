import pytest

from e0_foundation.e3_9_6_relational_action_learning import (
    RelFact, RelationalTransition, learn_lifted_action_models,
    apply_lifted_model, plan_relational, run_e3_9_6_experiment,
)


def transition(item, source, target, edges):
    before = {RelFact("at", (item, source))}
    before.update(RelFact("edge", edge) for edge in edges)
    after = {RelFact("at", (item, target))}
    after.update(RelFact("edge", edge) for edge in edges)
    return RelationalTransition("move", (item, source, target),
                                frozenset(before), frozenset(after))


def training():
    return tuple(transition(f"item{i}", f"a{i}", f"b{i}",
                             {(f"a{i}", f"b{i}"), (f"b{i}", f"a{i}")})
                 for i in range(5))


def test_learns_variable_bound_relational_schema_across_object_ids():
    models, rejected = learn_lifted_action_models(training())
    assert not rejected
    model = models["move"]
    assert model.arity == 3
    assert RelFact("at", ("$arg0", "$arg1")) in model.requires
    assert RelFact("edge", ("$arg1", "$arg2")) in model.requires
    assert RelFact("at", ("$arg0", "$arg2")) in model.adds
    assert RelFact("at", ("$arg0", "$arg1")) in model.deletes


def test_lifted_model_applies_to_unseen_object_identity():
    model = learn_lifted_action_models(training())[0]["move"]
    state = frozenset({RelFact("at", ("new-object", "new-a")),
                       RelFact("edge", ("new-a", "new-b"))})
    result = apply_lifted_model(state, model, ("new-object", "new-a", "new-b"))
    assert result is not None
    assert RelFact("at", ("new-object", "new-b")) in result
    assert RelFact("at", ("new-object", "new-a")) not in result


def test_planner_solves_a_new_relational_graph():
    model = learn_lifted_action_models(training())[0]
    state = frozenset({
        RelFact("at", ("robot-9", "n0")),
        RelFact("edge", ("n0", "n1")), RelFact("edge", ("n1", "n2")),
        RelFact("edge", ("n2", "n3")),
    })
    result = plan_relational(state, frozenset({RelFact("at", ("robot-9", "n3"))}), model)
    assert result.status == "solved"
    assert len(result.actions) == 3


def test_rejects_contradictory_lifted_effects():
    first = training()[0]
    second = transition("other", "x", "y", {("x", "y")})
    bad_after = set(second.after)
    bad_after.add(RelFact("unexpected", ("other",)))
    second = RelationalTransition(second.action, second.action_arguments,
                                  second.before, frozenset(bad_after))
    models, rejected = learn_lifted_action_models((first, second), min_support=2)
    assert "move" not in models
    assert "move" in rejected


def test_rejects_insufficient_support_and_invalid_depth():
    models, rejected = learn_lifted_action_models(training()[:1], min_support=2)
    assert not models and "move" in rejected
    with pytest.raises(ValueError):
        plan_relational(frozenset(), frozenset(), {}, max_depth=-1)


def test_full_heldout_graph_experiment():
    result = run_e3_9_6_experiment(seed_count=80)
    assert result["acceptance_gates"]["all_passed"]
    assert result["solved_worlds"] == 80
