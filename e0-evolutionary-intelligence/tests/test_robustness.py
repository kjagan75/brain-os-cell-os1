from __future__ import annotations

import pytest

from e0_foundation.planning import (
    run_task_selection_episode,
    run_task_selection_robustness,
)


def test_noise_and_shift_episode_is_deterministic_and_explicit():
    first = run_task_selection_episode(
        seed=31, policy="round_robin", feedback_noise=0.15, evaluation_shift=-0.1
    )
    again = run_task_selection_episode(
        seed=31, policy="round_robin", feedback_noise=0.15, evaluation_shift=-0.1
    )
    assert first == again
    assert first["held_out_trials"] == 96
    assert first["evaluation"].startswith("held_out_labels_not_used")
    posterior = run_task_selection_episode(seed=31, policy="posterior_progress")
    assert posterior == run_task_selection_episode(seed=31, policy="posterior_progress")
    info_gain = run_task_selection_episode(seed=31, policy="information_gain")
    assert info_gain == run_task_selection_episode(seed=31, policy="information_gain")
    utility_gain = run_task_selection_episode(seed=31, policy="utility_information_gain")
    assert utility_gain == run_task_selection_episode(seed=31, policy="utility_information_gain")
    assert utility_gain["training_cost"] > 0
    assert utility_gain["utility_per_training_cost"] > 0


@pytest.mark.parametrize("kwargs", [
    {"feedback_noise": -0.01},
    {"feedback_noise": 0.51},
    {"evaluation_shift": -0.51},
    {"evaluation_shift": 0.51},
])
def test_noise_and_shift_parameters_fail_closed(kwargs):
    with pytest.raises(ValueError):
        run_task_selection_episode(seed=1, policy="random", **kwargs)


def test_robustness_matrix_covers_curve_noise_and_shift_scenarios():
    result = run_task_selection_robustness(seed_count=4, training_steps=24)
    assert set(result["scenarios"]) == {
        "balanced_clean",
        "early_saturation",
        "late_bloomer",
        "noisy_feedback",
        "downward_distribution_shift",
        "upward_distribution_shift",
        "utility_cost_tradeoff",
    }
    for scenario in result["scenarios"].values():
        assert scenario["training_steps_per_policy_seed"] == 24
        assert set(scenario["policy_results"]) == {
            "random", "round_robin", "learning_progress", "posterior_progress", "information_gain", "utility_information_gain"
        }
        assert set(scenario["paired_contrasts"]) == {
            "learning_progress_minus_random",
            "learning_progress_minus_round_robin",
            "posterior_progress_minus_random",
            "posterior_progress_minus_round_robin",
            "information_gain_minus_random",
            "information_gain_minus_round_robin",
            "utility_information_gain_minus_random",
            "utility_information_gain_minus_round_robin",
        }
        for contrast in scenario["paired_contrasts"].values():
            low, high = contrast["bootstrap_95_percentile_interval"]
            assert low <= contrast["mean_difference"] <= high
        assert scenario["promotion_decision"] == "not_evaluated; robustness stress test only"
        assert set(scenario["utility_efficiency_contrasts"]) == {
            "information_gain_minus_random", "information_gain_minus_round_robin",
            "utility_information_gain_minus_random", "utility_information_gain_minus_round_robin",
        }
    assert result["promotion_decision"].startswith("not_evaluated")


def test_robustness_matrix_rejects_insufficient_design():
    with pytest.raises(ValueError):
        run_task_selection_robustness(seed_count=1)
    with pytest.raises(ValueError):
        run_task_selection_robustness(seed_count=4, training_steps=8)


def test_cli_demo_includes_six_scenario_robustness_report(tmp_path):
    from e0_foundation.cli import run_demo

    result = run_demo(tmp_path / "robustness-demo.sqlite3", max_steps=10)
    robustness = result["task_selection_robustness"]
    assert len(robustness["scenarios"]) == 7
    assert robustness["independent_seeds_per_policy_scenario"] == 32
    assert robustness["promotion_decision"].startswith("not_evaluated")


def test_beta_bernoulli_information_gain_is_symmetric_and_decreases_with_evidence():
    from e0_foundation.planning import _beta_bernoulli_information_gain

    prior_gain = _beta_bernoulli_information_gain(0, 0)
    assert prior_gain > 0.0
    assert prior_gain == pytest.approx(_beta_bernoulli_information_gain(0, 0))
    assert _beta_bernoulli_information_gain(8, 0) == pytest.approx(
        _beta_bernoulli_information_gain(0, 8)
    )
    assert prior_gain > _beta_bernoulli_information_gain(8, 0)


def test_learning_task_rejects_invalid_utility_and_action_cost():
    from e0_foundation.planning import LearningTask

    with pytest.raises(ValueError):
        LearningTask("bad-utility", 0.2, 0.1, utility_weight=0.0)
    with pytest.raises(ValueError):
        LearningTask("bad-cost", 0.2, 0.1, action_cost=-1.0)
