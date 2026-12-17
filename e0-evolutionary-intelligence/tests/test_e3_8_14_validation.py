from e0_foundation.e3_8_14_validation import (
    run_cross_family_stress_suite, run_three_arm_shock_evaluation,
)


def test_cross_family_stress_suite_is_conservative_under_conflicts():
    report = run_cross_family_stress_suite(seeds=20)
    scenarios = report["scenarios"]
    assert set(scenarios) == {"clean", "sparse", "noisy", "contradictory", "partial"}
    assert scenarios["clean"]["correct_alignment_rate_when_accepted"] == 1.0
    assert scenarios["sparse"]["abstention_rate"] == 1.0
    assert scenarios["contradictory"]["false_alignment_count"] == 0


def test_three_arm_evaluation_uses_matched_regimes_and_reports_uncertainty():
    report = run_three_arm_shock_evaluation(
        seed_count=20, training_per_action=10, episodes=40, resamples=100
    )
    assert report["shared_potential_outcomes"] is True
    assert set(report["arms"]) == {
        "e3_7_bounded", "e3_8_categorical", "e3_8_shock_aware"
    }
    assert set(report["results"]) == {
        "stable", "abrupt_shift", "gradual_drift", "common_mode", "unseen_family"
    }
    for result in report["results"].values():
        assert set(result["mean_utility"]) == set(report["arms"])
        assert result["paired_comparisons"]["shock_aware_minus_categorical"]["independent_seed_count"] == 20
    assert report["results"]["common_mode"]["diagnostic_counts"]["actual_shocks"] > 0
