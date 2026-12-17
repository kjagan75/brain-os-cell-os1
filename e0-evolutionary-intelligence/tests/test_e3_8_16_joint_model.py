import pytest

from e0_foundation.e3_8_16_joint_model import (
    JointPatternBayes,
    run_e3_8_16_model_comparison,
)


def test_joint_pattern_model_learns_correlated_patterns():
    records = []
    records.extend([(False, (False, False, False))] * 40)
    records.extend([(False, (True, True, True))] * 8)
    records.extend([(True, (True, True, True))] * 40)
    records.extend([(True, (False, False, False))] * 2)
    model = JointPatternBayes().fit(records)
    assert model.predict_proba((True, True, True)) > 0.8
    assert model.predict_proba((False, False, False)) < 0.2
    assert len(model.pattern_probabilities(True)) == 8
    assert sum(model.pattern_probabilities(True)) == pytest.approx(1.0)


def test_joint_model_requires_fit_and_both_classes():
    model = JointPatternBayes()
    with pytest.raises(RuntimeError):
        model.predict_proba((False, False, False))
    with pytest.raises(ValueError):
        model.fit([(False, (False, False, False))])


@pytest.mark.parametrize("pattern", [
    (True,), (True, False, 1), [True, False, True]
])
def test_joint_model_rejects_malformed_patterns(pattern):
    model = JointPatternBayes().fit([
        (False, (False, False, False)),
        (True, (True, True, True)),
    ])
    with pytest.raises(ValueError):
        model.predict_proba(pattern)


def test_e3_8_16_comparison_is_deterministic_and_leakage_free():
    a = run_e3_8_16_model_comparison(
        seeds_per_regime=20, episodes_per_seed=10
    )
    b = run_e3_8_16_model_comparison(
        seeds_per_regime=20, episodes_per_seed=10
    )
    assert a == b
    assert a["training_episodes"] == 600
    assert a["validation_episodes"] == 600
    assert a["calibration_seed_namespace"] != a["validation_seed_namespace"]
    assert set(a["validation"]["by_regime"]) == {
        "stable", "gradual_drift", "common_mode"
    }


@pytest.mark.parametrize("value", [9, 0, True])
def test_comparison_rejects_invalid_sample_sizes(value):
    with pytest.raises(ValueError):
        run_e3_8_16_model_comparison(seeds_per_regime=value)
