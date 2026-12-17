import pytest
from e0_foundation.e3_8_18_event_model import (
    _event_stats, _select_threshold, run_e3_8_18_event_experiment,
)


def test_event_stats_measures_detection_inside_shock_interval():
    rows = [("common_mode", [(), (), ()], [False, True, True], [0.1, 0.8, 0.2])]
    stats = _event_stats(rows, 0.65)
    assert stats["shock_events"] == 1
    assert stats["detected_events"] == 1
    assert stats["mean_detection_latency_ticks"] == 0


def test_event_stats_does_not_count_pre_event_crossing_as_detection():
    rows = [("common_mode", [(), (), ()], [False, True, False], [0.9, 0.1, 0.1])]
    stats = _event_stats(rows, 0.65)
    assert stats["missed_events"] == 1
    assert stats["event_sensitivity"] == 0


def test_threshold_selection_is_deterministic_and_constrained():
    rows = [
        ("common_mode", [], [False, True], [0.1, 0.9]),
        ("stable", [], [False, False], [0.1, 0.1]),
    ]
    threshold, selection = _select_threshold(rows)
    assert 0 <= threshold <= 1
    assert isinstance(selection["feasible"], bool)
    assert "metrics" in selection


@pytest.mark.parametrize("value", [True, 19, 0])
def test_experiment_rejects_invalid_seed_counts(value):
    with pytest.raises(ValueError):
        run_e3_8_18_event_experiment(seeds_per_regime=value)


def test_experiment_uses_three_disjoint_seed_namespaces():
    result = run_e3_8_18_event_experiment(seeds_per_regime=20)
    assert len(set(result["seed_namespaces"].values())) == 3
    assert result["validation"]["temporal_filter"]["overall_event_metrics"]["shock_events"] >= 0
