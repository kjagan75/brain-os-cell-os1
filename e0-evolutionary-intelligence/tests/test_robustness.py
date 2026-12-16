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
    }
    for scenario in result["scenarios"].values():
        assert scenario["training_steps_per_policy_seed"] == 24
        assert set(scenario["policy_results"]) == {
            "random", "round_robin", "learning_progress"
        }
        assert set(scenario["paired_contrasts"]) == {
            "learning_progress_minus_random",
            "learning_progress_minus_round_robin",
        }
        for contrast in scenario["paired_contrasts"].values():
            low, high = contrast["bootstrap_95_percentile_interval"]
            assert low <= contrast["mean_difference"] <= high
        assert scenario["promotion_decision"] == "not_evaluated; robustness stress test only"
    assert result["promotion_decision"].startswith("not_evaluated")


def test_robustness_matrix_rejects_insufficient_design():
    with pytest.raises(ValueError):
        run_task_selection_robustness(seed_count=1)
    with pytest.raises(ValueError):
        run_task_selection_robustness(seed_count=4, training_steps=8)
