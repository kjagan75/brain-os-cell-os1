from __future__ import annotations
import pytest
from e0_foundation.e3_8_observation import BayesianFactObserver, run_noisy_partial_observation_experiment

def test_bayesian_update_moves_belief_in_the_direction_of_sensor_evidence():
    observer = BayesianFactObserver(prior=0.5, sensitivity=0.9, specificity=0.9)
    first = observer.observe("ready", True)
    assert first.probability_true == pytest.approx(0.9)
    second = observer.observe("ready", True)
    assert second.probability_true > first.probability_true
    false = observer.observe("ready", False)
    assert false.probability_true < second.probability_true

def test_uncertain_initial_belief_abstains_and_changed_context_is_separate_fact():
    observer = BayesianFactObserver()
    assert observer.decision("ready").decision == "abstain"
    observer.observe("ready", True)
    assert observer.decision("ready").observations == 1
    assert observer.decision("different_context:ready").observations == 0

def test_observer_rejects_invalid_sensor_contract():
    with pytest.raises(ValueError):
        BayesianFactObserver(threshold=0.5)
    observer = BayesianFactObserver()
    with pytest.raises(ValueError):
        observer.observe("ready", 1)
    with pytest.raises(ValueError):
        observer.observe("", True)

def test_partial_observation_experiment_is_deterministic_and_reports_abstention():
    a = run_noisy_partial_observation_experiment(seed_count=100, readings_per_fact=3)
    b = run_noisy_partial_observation_experiment(seed_count=100, readings_per_fact=3)
    assert a == b
    assert set(a["regimes"]) == {"moderate_noise", "high_noise", "low_noise"}
    assert all(0 <= x["abstention_rate"] <= 1 for x in a["regimes"].values())
    assert all(0 <= x["decision_coverage"] <= 1 for x in a["regimes"].values())

@pytest.mark.parametrize("kwargs", [
    {"seed_count": 1}, {"readings_per_fact": 0}, {"threshold": 0.5},
])
def test_observation_experiment_rejects_invalid_design(kwargs):
    with pytest.raises(ValueError):
        run_noisy_partial_observation_experiment(**kwargs)
