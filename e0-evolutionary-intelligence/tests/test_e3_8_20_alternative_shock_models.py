import pytest

from e0_foundation.e3_8_20_alternative_shock_models import (
    APPROACHES, _adaptive_multivariate_glr, _temporary_event_cusum,
    run_e3_8_20_experiment,
)


@pytest.mark.parametrize("predictor", [_temporary_event_cusum, _adaptive_multivariate_glr])
def test_alternative_predictors_return_finite_bounded_probabilities(predictor):
    observations = [
        (False, False, False), (False, True, False), (True, True, True),
        (True, True, False), (False, False, False), (False, False, False),
    ]
    values = predictor(observations)
    assert len(values) == len(observations)
    assert all(0.0 <= value <= 1.0 for value in values)


def test_two_research_alternatives_are_registered():
    assert set(APPROACHES) == {"temporary_event_cusum", "adaptive_multivariate_glr"}


def test_experiment_uses_disjoint_calibration_validation_and_strict_drift_gate():
    result = run_e3_8_20_experiment(seeds_per_regime=100)
    assert result["validation_sequences"] == 300
    assert result["seed_namespaces"] == {
        "calibration": 829000000, "validation": 929000000
    }
    assert result["predeclared_gates"]["gradual_drift_sequence_false_alarm_rate"] == "<= 0.10"
    assert set(result["results"]) == set(APPROACHES)


@pytest.mark.parametrize("value", [True, 99, 0])
def test_experiment_rejects_invalid_seed_counts(value):
    with pytest.raises(ValueError):
        run_e3_8_20_experiment(seeds_per_regime=value)
