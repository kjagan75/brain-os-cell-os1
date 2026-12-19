from __future__ import annotations
import pytest
from e0_foundation.e3_8_robustness import RollingOutcomeModel, run_stochastic_outcome_adaptation

def test_dirichlet_forecast_is_valid_and_updates_after_observation():
    model = RollingOutcomeModel(window_size=3)
    prior = model.forecast("repair")
    assert sum(p for _, p in prior.probabilities) == pytest.approx(1.0)
    assert prior.observations == 0
    model.observe("repair", "success")
    after = model.forecast("repair")
    assert after.observations == 1
    assert dict(after.probabilities)["success"] > dict(prior.probabilities)["success"]

def test_rolling_window_forgets_old_outcomes_and_keeps_partial_failure_categories():
    model = RollingOutcomeModel(window_size=2)
    model.observe("repair", "failure")
    model.observe("repair", "partial")
    model.observe("repair", "success")
    forecast = model.forecast("repair")
    assert forecast.observations == 2
    assert dict(forecast.probabilities)["failure"] < dict(forecast.probabilities)["success"]

def test_invalid_observation_and_selection_inputs_fail_closed():
    model = RollingOutcomeModel()
    with pytest.raises(ValueError):
        model.observe("repair", "unknown")
    with pytest.raises(ValueError):
        model.choose(())
    with pytest.raises(ValueError):
        RollingOutcomeModel(window_size=0)

def test_adaptation_experiment_is_deterministic_and_prequential():
    a = run_stochastic_outcome_adaptation(seed_count=20, warmup_per_action=10,
        evaluation_episodes=40, window_size=10)
    b = run_stochastic_outcome_adaptation(seed_count=20, warmup_per_action=10,
        evaluation_episodes=40, window_size=10)
    assert a == b
    assert set(a["regimes"]) == {"stable", "abrupt_shift", "gradual_drift", "unseen_context"}
    assert a["model"]["update_rule"] == "observe only after action outcome"
    for result in a["regimes"].values():
        low, high = result["adaptive_minus_fixed"]["bootstrap_95_percentile_interval"]
        mean = result["adaptive_minus_fixed"]["mean_difference"]
        assert low <= mean <= high

@pytest.mark.parametrize("kwargs", [
    {"seed_count": 1}, {"warmup_per_action": 1}, {"evaluation_episodes": 10}, {"window_size": 2},
])
def test_experiment_rejects_invalid_design(kwargs):
    with pytest.raises(ValueError):
        run_stochastic_outcome_adaptation(**kwargs)
