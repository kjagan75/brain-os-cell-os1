from e0_foundation.e3_8_matched_evaluation import run_matched_e37_e38_evaluation


def test_matched_e37_e38_protocol_shares_outcomes_and_reports_all_regimes():
    report = run_matched_e37_e38_evaluation(
        seed_count=20, training_per_action=10, episodes=40, resamples=100
    )
    assert report["shared_outcomes"] is True
    assert set(report["results"]) == {
        "stable", "abrupt_shift", "gradual_drift", "common_mode", "unseen_family"
    }
    for result in report["results"].values():
        assert result["independent_seeds"] == 20
        assert set(result["mean_utility"]) == {"e3_7_bounded", "e3_8_categorical"}
        assert result["e3_8_minus_e3_7"]["independent_seed_count"] == 20
