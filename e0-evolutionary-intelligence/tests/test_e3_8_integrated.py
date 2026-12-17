from __future__ import annotations
import pytest
from e0_foundation.e3_8_integrated import run_integrated_e3_8_policy_evaluation

def test_integrated_policy_evaluation_is_deterministic_and_covers_all_regimes():
    a = run_integrated_e3_8_policy_evaluation(seed_count=20, episodes=40)
    b = run_integrated_e3_8_policy_evaluation(seed_count=20, episodes=40)
    assert a == b
    assert set(a["results"]) == {"stable", "abrupt_shift", "gradual_drift", "common_mode", "unseen_context"}
    assert set(a["policies"]) == {"e3_8_adaptive", "e3_8_shock_aware", "fixed_repair", "random_safe", "no_op"}
    for result in a["results"].values():
        assert set(result["mean_utility"]) == set(a["policies"])
        for comparison in ("adaptive_minus_fixed_repair", "shock_aware_minus_fixed_repair",
                           "shock_aware_minus_adaptive"):
            low, high = result[comparison]["bootstrap_95_percentile_interval"]
            mean = result[comparison]["mean_difference"]
            assert low <= mean <= high
        assert result["action_counts"]["no_op"] == {"repair": 0, "inspect": 0}
        assert result["common_cause_detector"]["detections"] >= 0
        assert result["common_cause_detector"]["false_alarms"] <= result["common_cause_detector"]["detections"]

@pytest.mark.parametrize("kwargs", [{"seed_count": 1}, {"episodes": 10}])
def test_integrated_evaluation_rejects_invalid_design(kwargs):
    with pytest.raises(ValueError):
        run_integrated_e3_8_policy_evaluation(**kwargs)
