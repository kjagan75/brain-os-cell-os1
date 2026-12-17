from __future__ import annotations
import pytest
from e0_foundation.e3_8_failure import (
    ContextualOutcomeMemory, FailureCooldownMemory,
    run_contextual_failure_recovery_experiment,
)

def test_contextual_outcome_model_separates_same_action_across_contexts():
    model = ContextualOutcomeMemory()
    model.observe("repair", ("environment:normal",), "success")
    model.observe("repair", ("environment:degraded",), "failure")
    normal = model.forecast("repair", ("environment:normal",))
    degraded = model.forecast("repair", ("environment:degraded",))
    assert dict(normal.probabilities)["success"] > dict(degraded.probabilities)["success"]
    assert normal.observations == degraded.observations == 1

def test_failure_cooldown_is_context_scoped_and_expires():
    memory = FailureCooldownMemory(cooldown_episodes=3)
    memory.record("repair", ("degraded",), "failure", 10)
    assert not memory.allowed("repair", ("degraded",), 11)
    assert not memory.allowed("repair", ("degraded",), 13)
    assert memory.allowed("repair", ("degraded",), 14)
    assert memory.allowed("repair", ("normal",), 11)

def test_success_clears_same_context_cooldown():
    memory = FailureCooldownMemory(cooldown_episodes=5)
    memory.record("repair", ("degraded",), "failure", 2)
    memory.record("repair", ("degraded",), "success", 3)
    assert memory.allowed("repair", ("degraded",), 4)

def test_failure_recovery_experiment_is_deterministic_and_leakage_safe():
    a = run_contextual_failure_recovery_experiment(seed_count=20, episodes=40)
    b = run_contextual_failure_recovery_experiment(seed_count=20, episodes=40)
    assert a == b
    assert a["adaptive_action_counts"]["inspect"] > 0
    assert a["update_rule"] == "predict then observe; update only after selected action outcome"
    low, high = a["adaptive_minus_fixed"]["bootstrap_95_percentile_interval"]
    assert low <= a["adaptive_minus_fixed"]["mean_difference"] <= high

@pytest.mark.parametrize("kwargs", [
    {"seed_count": 1}, {"episodes": 10}, {"cooldown_episodes": 0},
])
def test_failure_recovery_rejects_invalid_design(kwargs):
    with pytest.raises(ValueError):
        run_contextual_failure_recovery_experiment(**kwargs)

def test_all_actions_can_be_temporarily_suppressed_without_forcing_a_retry():
    memory = FailureCooldownMemory(cooldown_episodes=2)
    memory.record("repair", ("degraded",), "failure", 5)
    memory.record("inspect", ("degraded",), "failure", 5)
    assert not memory.allowed("repair", ("degraded",), 6)
    assert not memory.allowed("inspect", ("degraded",), 6)
