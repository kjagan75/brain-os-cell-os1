import pytest

from e0_foundation.e3_8_17_temporal_model import (
    TemporalBayesFilter,
    run_e3_8_17_temporal_comparison,
)


def test_temporal_filter_learns_and_returns_one_probability_per_tick():
    model = TemporalBayesFilter().fit([
        ([(False, False, False)] * 4, [False] * 4),
        ([(True, True, True)] * 4, [True] * 4),
    ])
    probabilities = model.filter([
        (False, False, False), (True, True, True), (True, True, True)
    ])
    assert len(probabilities) == 3
    assert all(0 <= p <= 1 for p in probabilities)
    assert probabilities[-1] > probabilities[0]


def test_filter_requires_fit_and_both_states():
    with pytest.raises(RuntimeError):
        TemporalBayesFilter().filter([(False, False, False)])
    with pytest.raises(ValueError):
        TemporalBayesFilter().fit([
            ([(False, False, False)], [False])
        ])


def test_filter_rejects_mismatched_sequences():
    with pytest.raises(ValueError):
        TemporalBayesFilter().fit([
            ([(False, False, False)], [False, True])
        ])


@pytest.mark.parametrize("value", [True, 19, 0])
def test_experiment_rejects_invalid_seed_counts(value):
    with pytest.raises(ValueError):
        run_e3_8_17_temporal_comparison(seeds_per_regime=value)


def test_temporal_experiment_is_deterministic_and_leakage_separated():
    first = run_e3_8_17_temporal_comparison(seeds_per_regime=20)
    second = run_e3_8_17_temporal_comparison(seeds_per_regime=20)
    assert first == second
    assert first["training_sequences"] == 60
    assert first["validation_sequences"] == 60
    assert first["training_seed_namespace"] != first["validation_seed_namespace"]
    assert set(first["validation"]["by_regime"]) == {
        "stable", "gradual_drift", "common_mode"
    }
