from __future__ import annotations

import pytest

from e0_foundation.planning import (
    LearningTask,
    run_task_selection_benchmark,
    run_task_selection_episode,
)


def test_task_selection_episode_is_reproducible_and_leakage_safe():
    first = run_task_selection_episode(seed=7, policy="learning_progress")
    again = run_task_selection_episode(seed=7, policy="learning_progress")
    assert first == again
    assert first["training_steps"] == 60
    assert first["held_out_trials"] == 96
    assert first["evaluation"].startswith("held_out_labels_not_used")
    assert sum(first["selection_counts"].values()) == 60
    assert set(first["per_task"]) == set(first["selection_counts"])


def test_random_and_round_robin_controls_are_available():
    random_run = run_task_selection_episode(seed=4, policy="random")
    round_robin = run_task_selection_episode(seed=4, policy="round_robin")
    assert random_run["policy"] == "random"
    assert round_robin["policy"] == "round_robin"
    assert sum(round_robin["selection_counts"].values()) == 60
    assert max(round_robin["selection_counts"].values()) - min(
        round_robin["selection_counts"].values()
    ) <= 1


def test_learning_progress_warmup_visits_each_task():
    result = run_task_selection_episode(
        seed=3, policy="learning_progress", training_steps=12, warmup_per_task=4
    )
    assert all(result["selection_counts"][name] >= 4 for name in result["selection_counts"])


def test_task_selection_benchmark_reports_paired_seed_uncertainty():
    result = run_task_selection_benchmark(seed_count=4, training_steps=24)
    assert set(result["policies"]) == {"random", "round_robin", "learning_progress"}
    assert set(result["paired_seed_comparisons"]) == {
        "learning_progress_minus_random",
        "learning_progress_minus_round_robin",
    }
    for comparison in result["paired_seed_comparisons"].values():
        assert comparison["paired_seed_count"] == 4
        low, high = comparison["bootstrap_95_percentile_interval"]
        assert low <= comparison["mean_difference"] <= high
    assert result["promotion_decision"] == "not_evaluated; synthetic task-selection experiment only"


@pytest.mark.parametrize("kwargs", [
    {"seed": -1, "policy": "random"},
    {"seed": 1, "policy": "invalid"},
    {"seed": 1, "policy": "random", "training_steps": 0},
    {"seed": 1, "policy": "random", "held_out_trials_per_task": 0},
    {"seed": 1, "policy": "random", "warmup_per_task": 1},
    {"seed": 1, "policy": "random", "exploration_weight": 1.1},
])
def test_task_selection_rejects_invalid_inputs(kwargs):
    with pytest.raises(ValueError):
        run_task_selection_episode(**kwargs)


def test_learning_task_rejects_invalid_curve_parameters():
    with pytest.raises(ValueError):
        LearningTask("", 0.2, 0.1)
    with pytest.raises(ValueError):
        LearningTask("bad", 1.1, 0.1)
    with pytest.raises(ValueError):
        LearningTask("bad", 0.2, -0.1)
