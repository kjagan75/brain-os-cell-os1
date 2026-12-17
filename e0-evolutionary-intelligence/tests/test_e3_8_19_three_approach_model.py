import pytest
from e0_foundation.e3_8_19_three_approach_model import (
    APPROACHES, _approach_1, _approach_2, _approach_3,
    run_e3_8_19_experiment, _event_stats,
)


def test_three_distinct_approaches_are_registered():
    assert set(APPROACHES) == {
        "robust_adaptive_residual",
        "transient_likelihood_scan",
        "hybrid_residual_transient",
    }


@pytest.mark.parametrize("predictor", [_approach_1, _approach_2, _approach_3])
def test_approaches_return_bounded_finite_probabilities(predictor):
    rows = [(False, False, False), (True, True, True), (False, True, False)] * 4
    values = predictor(rows)
    assert len(values) == len(rows)
    assert all(0.0 <= value <= 1.0 for value in values)


def test_experiment_uses_disjoint_calibration_validation_namespaces_and_all_three_approaches():
    result = run_e3_8_19_experiment(seeds_per_regime=100)
    assert set(result["seed_namespaces"]) == {"calibration", "validation"}
    assert len(set(result["seed_namespaces"].values())) == 2
    assert set(result["results"]) == set(APPROACHES)
    assert result["validation_sequences"] == 300
    assert result["predeclared_gates"]["gradual_drift_sequence_false_alarm_rate"] == "<= 0.10"


@pytest.mark.parametrize("value", [True, 99, 0])
def test_experiment_rejects_invalid_seed_counts(value):
    with pytest.raises(ValueError):
        run_e3_8_19_experiment(seeds_per_regime=value)


def test_event_metrics_count_alarms_outside_true_shock_window():
    rows = [
        ("common_mode", [(False, False, False)] * 5,
         [False, False, True, True, False],
         [0.9, 0.1, 0.8, 0.8, 0.9]),
    ]
    stats = _event_stats(rows, 0.7)
    assert stats["event_sensitivity"] == 1.0
    assert stats["off_event_alarm_sequences"] == 1
    assert stats["off_event_alarm_rate"] == 1.0
