from __future__ import annotations
import pytest
from e0_foundation.e3_8_execution import Action, execute_episode, run_correlated_partial_execution_experiment, validate_plan

def chain():
    return (
        Action("prepare", frozenset({"ready"}), (), frozenset({"prepared", "checked"}),
               frozenset({"prepared"}), "shared_power", .82, .10, .08, .72),
        Action("repair", frozenset({"prepared"}), ("prepare",), frozenset({"repaired"}),
               frozenset({"repair_started"}), "shared_power", .78, .12, .10, .78),
        Action("verify", frozenset({"repaired"}), ("repair",), frozenset({"verified"}),
               frozenset({"verification_pending"}), "shared_power", .88, .07, .05, .70),
    )

def test_partial_effects_update_state_and_allow_only_satisfied_next_preconditions():
    actions = chain()
    # Find a deterministic seed that yields partial prepare and successful repair.
    result = next(execute_episode(actions, ("prepare", "repair", "verify"),
        initial_state=frozenset({"ready"}), shock_probability=0, seed=s) for s in range(1000)
        if (lambda x: len(x.executions) >= 2 and x.executions[0].status == "partial"
            and x.executions[1].status == "success")(execute_episode(actions, ("prepare", "repair", "verify"),
            initial_state=frozenset({"ready"}), shock_probability=0, seed=s)))
    assert "prepared" in result.final_state
    assert "checked" not in result.final_state

def test_failed_precondition_blocks_downstream_actions():
    actions = chain()
    result = execute_episode(actions, ("prepare", "repair", "verify"),
        initial_state=frozenset(), shock_probability=0, seed=3)
    assert result.executions[0].status == "blocked"
    assert result.executions[0].reason == "precondition_not_met"
    assert len(result.executions) == 1

def test_dependency_order_missing_reference_and_cycle_are_rejected():
    actions = chain()
    with pytest.raises(ValueError):
        validate_plan(actions, ("repair", "prepare", "verify"))
    cyclic = (
        Action("a", frozenset(), ("b",), frozenset({"a_done"}), frozenset(), "x", 1, 0, 0, 1),
        Action("b", frozenset(), ("a",), frozenset({"b_done"}), frozenset(), "x", 1, 0, 0, 1),
    )
    with pytest.raises(ValueError, match="cycle"):
        validate_plan(cyclic, ("a", "b"))

def test_common_mode_experiment_is_deterministic_and_reports_dependence():
    a = run_correlated_partial_execution_experiment(seed_count=100)
    b = run_correlated_partial_execution_experiment(seed_count=100)
    assert a == b
    independent, correlated = a["regimes"]
    assert correlated["shared_shock_probe_failure_correlation"] is not None
    assert correlated["shared_shock_probe_failure_correlation"] > independent["shared_shock_probe_failure_correlation"]
    assert correlated["episodes_with_shock_and_plan_failure"] > 0
    assert independent["episodes_with_shock_and_plan_failure"] == 0
    assert all(0 <= x["completed_plan_fraction"] <= 1 for x in a["regimes"])

@pytest.mark.parametrize("kwargs", [{"seed_count": 1}, {"shock_probability": 1.1}])
def test_experiment_rejects_invalid_parameters(kwargs):
    with pytest.raises(ValueError):
        run_correlated_partial_execution_experiment(**kwargs)

def test_common_mode_shock_only_affects_the_selected_failure_domain():
    action = Action("probe", frozenset(), (), frozenset({"done"}), frozenset(),
                    "power", 1.0, 0.0, 0.0, 1.0)
    unaffected = execute_episode((action,), ("probe",), initial_state=frozenset(),
        shock_probability=1.0, shock_domain="network", seed=1)
    affected = execute_episode((action,), ("probe",), initial_state=frozenset(),
        shock_probability=1.0, shock_domain="power", seed=1)
    assert unaffected.executions[0].status == "success"
    assert affected.executions[0].status == "failure"


def test_action_rejects_non_string_state_facts_and_dependency_ids():
    with pytest.raises(ValueError):
        Action("bad", frozenset({1}), (), frozenset(), frozenset(), "x", 1, 0, 0, 1)
    with pytest.raises(ValueError):
        Action("bad", frozenset(), (None,), frozenset(), frozenset(), "x", 1, 0, 0, 1)

def test_plan_contract_rejects_non_tuple_and_empty_action_ids():
    with pytest.raises(ValueError):
        validate_plan(chain(), ["prepare", "repair", "verify"])
    with pytest.raises(ValueError):
        validate_plan(chain(), ("prepare", "", "verify"))
