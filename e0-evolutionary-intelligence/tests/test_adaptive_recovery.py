from __future__ import annotations

import pytest

from e0_foundation.adaptive_recovery import (
    FallbackEvidence,
    RecoveryMemory,
    assess_recovery_retry,
    choose_learned_safe_fallback,
    detect_sequential_rate_shift,
    run_sequential_shift_experiment,
    update_recovery_memory,
)


def test_sequential_cusum_detects_downward_shift_and_reports_detection_index():
    outcomes = [True, True, True, False] * 10 + [True] * 18 + [False] * 32
    result = detect_sequential_rate_shift(
        outcomes, baseline_probability=0.75, minimum_observations=20,
        delta=0.15, threshold=5.0,
    )
    assert result.status == "detected"
    assert result.direction == "down"
    assert 41 <= result.detection_index <= len(outcomes)


def test_sequential_detector_distinguishes_insufficient_from_no_shift():
    insufficient = detect_sequential_rate_shift(
        [True] * 5, baseline_probability=0.75, minimum_observations=20,
    )
    stable = detect_sequential_rate_shift(
        [True, False, True, True] * 25, baseline_probability=0.75,
        minimum_observations=20, threshold=100,
    )
    assert insufficient.status == "inconclusive"
    assert stable.status == "no_shift_detected"


def test_sequential_detector_rejects_invalid_inputs():
    with pytest.raises(ValueError):
        detect_sequential_rate_shift([True, 1], baseline_probability=0.75)
    with pytest.raises(ValueError):
        detect_sequential_rate_shift([True] * 30, baseline_probability=1.0)
    with pytest.raises(ValueError):
        detect_sequential_rate_shift([True] * 30, baseline_probability=0.75, threshold=0)


def test_fallback_learning_uses_observed_lower_bound_and_safety_gates():
    result = choose_learned_safe_fallback([
        FallbackEvidence("reliable", 90, 10, 0.2, 0.01, 2.0),
        FallbackEvidence("weak", 25, 25, 0.1, 0.01, 2.0),
        FallbackEvidence("unsafe", 99, 1, 0.1, 0.5, 5.0),
        FallbackEvidence("sparse", 3, 1, 0.1, 0.01, 10.0),
    ], remaining_budget=1.0, maximum_harm_probability=0.05, minimum_trials=20)
    assert result.status == "selected"
    assert result.selected_action_id == "reliable"
    assert result.lower_success_bound is not None
    assert result.lower_success_bound < 0.90
    assert result.conservative_utility is not None


def test_fallback_learning_abstains_without_evidence_or_safe_candidate():
    result = choose_learned_safe_fallback([
        FallbackEvidence("few", 2, 2, 0.1, 0.01, 10.0),
        FallbackEvidence("unsafe", 90, 10, 0.1, 0.5, 10.0),
    ], remaining_budget=1.0, maximum_harm_probability=0.05, minimum_trials=20)
    assert result.status == "abstain"
    assert result.selected_action_id is None


def test_fallback_learning_rejects_malformed_records():
    with pytest.raises(TypeError):
        choose_learned_safe_fallback([object()], remaining_budget=1, maximum_harm_probability=0.1)
    with pytest.raises(ValueError):
        choose_learned_safe_fallback(
            [FallbackEvidence("bad", -1, 10, 0.1, 0.01, 1.0)],
            remaining_budget=1, maximum_harm_probability=0.1,
        )


def test_recovery_blocks_exact_failed_plan_until_cooldown_or_context_changes():
    memory = update_recovery_memory(
        "plan-7", "room-temperature|low-power", current_episode=10,
        cooldown_episodes=3,
    )
    blocked = assess_recovery_retry(
        memory, candidate_plan_id="plan-7",
        candidate_context="room-temperature|low-power", current_episode=12,
    )
    expired = assess_recovery_retry(
        memory, candidate_plan_id="plan-7",
        candidate_context="room-temperature|low-power", current_episode=13,
    )
    changed = assess_recovery_retry(
        memory, candidate_plan_id="plan-7",
        candidate_context="room-temperature|high-power", current_episode=11,
    )
    new_plan = assess_recovery_retry(
        memory, candidate_plan_id="plan-8",
        candidate_context="room-temperature|low-power", current_episode=11,
    )
    assert blocked.status == "blocked" and not blocked.retry_allowed
    assert expired.retry_allowed
    assert changed.retry_allowed
    assert new_plan.retry_allowed


def test_recovery_rejects_invalid_memory():
    with pytest.raises(ValueError):
        update_recovery_memory("", "context", current_episode=1, cooldown_episodes=2)
    with pytest.raises(TypeError):
        assess_recovery_retry(
            object(), candidate_plan_id="p", candidate_context="c", current_episode=1,
        )


def test_sequential_experiment_is_deterministic_and_reports_all_regimes():
    first = run_sequential_shift_experiment(seed_count=12, stream_length=120)
    second = run_sequential_shift_experiment(seed_count=12, stream_length=120)
    assert first == second
    assert set(first["regimes"]) == {"stable", "abrupt_drop", "gradual_drop"}
    assert first["regimes"]["stable"]["false_alarm_rate"] is not None
    assert first["promotion_decision"].startswith("not promoted")
