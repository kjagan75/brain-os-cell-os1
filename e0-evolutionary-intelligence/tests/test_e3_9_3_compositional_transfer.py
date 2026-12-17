import pytest

from e0_foundation.e3_9_3_compositional_transfer import (
    ActionSchema, Fact, _primitive_schemas, transfer_schema, solve,
    run_e3_9_3_compositional_experiment,
)


def test_transferred_primitive_schemas_compose_into_unseen_two_step_plan():
    mapping = {"phase": "material_phase", "temperature": "thermal_state",
               "pressure": "mechanical_pressure"}
    actions = tuple(transfer_schema(s, mapping) for s in _primitive_schemas())
    result = solve({Fact("material_phase", "liquid")},
                   {Fact("mechanical_pressure", "high")}, actions)
    assert result.status == "solved"
    assert result.actions == ("warm", "compress")


def test_three_step_composition_reaches_goal():
    mapping = {"phase": "material_phase", "temperature": "thermal_state",
               "pressure": "mechanical_pressure"}
    actions = tuple(transfer_schema(s, mapping) for s in _primitive_schemas())
    result = solve({Fact("material_phase", "liquid")},
                   {Fact("mechanical_pressure", "low")}, actions)
    assert result.status == "solved"
    assert result.actions == ("warm", "compress", "release")


def test_incomplete_mapping_abstains_instead_of_partially_transferring():
    assert transfer_schema(_primitive_schemas()[0], {"phase": "material_phase"}) is None


def test_unreachable_goal_abstains():
    result = solve({Fact("material_phase", "liquid")},
                   {Fact("unknown", "true")}, (), max_depth=3)
    assert result.status == "abstain"


def test_planner_rejects_negative_depth():
    with pytest.raises(ValueError):
        solve(set(), set(), (), max_depth=-1)


def test_full_compositional_experiment():
    result = run_e3_9_3_compositional_experiment(seed_count=20)
    assert result["acceptance_gates"]["all_passed"] is True
    assert result["solved_queries"] == 80
