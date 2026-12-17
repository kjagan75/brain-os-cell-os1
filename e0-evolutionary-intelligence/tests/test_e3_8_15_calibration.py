from e0_foundation.e3_8_15_calibration import run_e3_8_15_calibration


def test_calibration_is_deterministic_and_uses_disjoint_seed_streams():
    a = run_e3_8_15_calibration(seeds_per_regime=20, episodes_per_seed=10)
    b = run_e3_8_15_calibration(seeds_per_regime=20, episodes_per_seed=10)
    assert a == b
    assert a["calibration_seed_range"][0] != a["validation_seed_range"][0]
    assert a["selected_threshold"] > 0.5
    assert set(a["held_out_validation"]["by_regime"]) == {
        "stable", "gradual_drift", "common_mode"
    }


def test_calibration_rejects_small_or_boolean_sample_sizes():
    import pytest
    with pytest.raises(ValueError):
        run_e3_8_15_calibration(seeds_per_regime=9)
    with pytest.raises(ValueError):
        run_e3_8_15_calibration(seeds_per_regime=True)
