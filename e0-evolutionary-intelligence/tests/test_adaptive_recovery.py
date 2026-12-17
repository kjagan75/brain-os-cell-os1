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
        delta=0.15, threshold=8.0,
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


def _transition(name, *, pre=(), add=(), remove=(), depends=(), benefit=5.0):
    from e0_foundation.bounded_planner import CandidateAction
    from e0_foundation.adaptive_recovery import TransitionAction

    candidate = CandidateAction(
        name, "synthetic", "short", 0.9, 100, benefit, 0.2, 0.01,
        reversible=True, simulation_only=True,
    )
    return TransitionAction(
        candidate,
        preconditions=frozenset(pre),
        add_effects=frozenset(add),
        remove_effects=frozenset(remove),
        depends_on=tuple(depends),
    )


def test_dependency_aware_planner_builds_valid_state_transition_chain():
    from e0_foundation.adaptive_recovery import plan_state_transition_sequence

    actions = [
        _transition("prepare", pre={"tools_missing"}, add={"tools_ready"}, remove={"tools_missing"}),
        _transition("inspect", pre={"tools_ready"}, add={"inspected"}, depends=("prepare",)),
        _transition("repair", pre={"inspected"}, add={"safe"}, remove={"fault"},
                    depends=("inspect",), benefit=8.0),
    ]
    result = plan_state_transition_sequence(
        actions, initial_state={"tools_missing", "fault"},
        budget=1.0, maximum_cumulative_risk=0.05, max_steps=3,
    )
    assert result.status == "selected"
    assert result.action_ids == ("prepare", "inspect", "repair")
    assert set(result.final_state) == {"tools_ready", "inspected", "safe"}
    assert result.cumulative_cost <= 1.0
    assert result.cumulative_risk_bound <= 0.05


def test_dependency_aware_planner_respects_preconditions_and_abstains():
    from e0_foundation.adaptive_recovery import plan_state_transition_sequence

    result = plan_state_transition_sequence(
        [_transition("repair", pre={"inspected"}, add={"safe"})],
        initial_state={"fault"}, budget=1.0,
        maximum_cumulative_risk=0.1, max_steps=2,
    )
    assert result.status == "abstain"
    assert result.final_state == ("fault",)


def test_dependency_aware_planner_rejects_missing_and_cyclic_dependencies():
    from e0_foundation.adaptive_recovery import plan_state_transition_sequence

    with pytest.raises(ValueError):
        plan_state_transition_sequence(
            [_transition("a", depends=("missing",))],
            initial_state=set(), budget=1.0,
            maximum_cumulative_risk=0.1, max_steps=2,
        )
    with pytest.raises(ValueError):
        plan_state_transition_sequence(
            [_transition("a", depends=("b",)), _transition("b", depends=("a",))],
            initial_state=set(), budget=1.0,
            maximum_cumulative_risk=0.1, max_steps=2,
        )


def test_dependency_aware_planner_is_deterministic_and_bounded():
    from e0_foundation.adaptive_recovery import plan_state_transition_sequence

    actions = [
        _transition("b", add={"b"}),
        _transition("a", add={"a"}),
    ]
    kwargs = dict(
        initial_state=set(), budget=1.0,
        maximum_cumulative_risk=0.1, max_steps=2,
    )
    assert plan_state_transition_sequence(actions, **kwargs) == plan_state_transition_sequence(
        list(reversed(actions)), **kwargs
    )
    with pytest.raises(ValueError):
        plan_state_transition_sequence(
            actions * 7, initial_state=set(), budget=10,
            maximum_cumulative_risk=1, max_steps=2,
        )


def test_state_transition_demo_is_deterministic_and_not_promoted():
    from e0_foundation.adaptive_recovery import run_state_transition_demo

    first = run_state_transition_demo()
    assert first == run_state_transition_demo()
    assert first["decision"]["status"] == "selected"
    assert first["decision"]["action_ids"] == ("prepare", "inspect", "repair")
    assert first["promotion_decision"].startswith("not promoted")


def test_recovery_memory_persists_across_store_restart(tmp_path):
    from e0_foundation.adaptive_recovery import RecoveryMemoryStore

    database = tmp_path / "recovery.sqlite3"
    first = RecoveryMemoryStore(database)
    recorded = first.record_failure(
        "plan-x", "temperature=high", current_episode=20, cooldown_episodes=4,
    )
    assert recorded.cooldown_until_episode == 24
    restarted = RecoveryMemoryStore(database)
    loaded = restarted.get("plan-x", "temperature=high")
    assert loaded is not None
    assert loaded.cooldown_until_episode == 24
    blocked = restarted.assess_retry(
        candidate_plan_id="plan-x", candidate_context="temperature=high",
        current_episode=23,
    )
    expired = restarted.assess_retry(
        candidate_plan_id="plan-x", candidate_context="temperature=high",
        current_episode=24,
    )
    changed = restarted.assess_retry(
        candidate_plan_id="plan-x", candidate_context="temperature=low",
        current_episode=21,
    )
    assert blocked.status == "blocked" and not blocked.retry_allowed
    assert expired.retry_allowed
    assert changed.status == "no_matching_failure" and changed.retry_allowed


def test_recovery_memory_upsert_extends_cooldown_and_validates_inputs(tmp_path):
    from e0_foundation.adaptive_recovery import RecoveryMemoryStore

    store = RecoveryMemoryStore(tmp_path / "recovery.sqlite3")
    store.record_failure(
        "plan-y", "context", current_episode=2, cooldown_episodes=3,
    )
    updated = store.record_failure(
        "plan-y", "context", current_episode=10, cooldown_episodes=5,
    )
    assert updated.cooldown_until_episode == 15
    assert store.get("plan-y", "context").cooldown_until_episode == 15
    with pytest.raises(ValueError):
        store.get("", "context")


def test_recovery_persistence_demo_is_deterministic_and_not_promoted():
    from e0_foundation.adaptive_recovery import run_recovery_persistence_demo

    first = run_recovery_persistence_demo()
    assert first == run_recovery_persistence_demo()
    assert first["reloaded"]["cooldown_until_episode"] == 7
    assert first["retry_during_cooldown"]["retry_allowed"] is False
    assert first["retry_after_cooldown"]["retry_allowed"] is True
    assert first["promotion_decision"].startswith("not promoted")


def test_integrated_adaptive_planning_routes_shift_to_fallback_and_stable_to_planner():
    from e0_foundation.adaptive_recovery import run_integrated_adaptive_planning_demo

    result = run_integrated_adaptive_planning_demo()
    assert result == run_integrated_adaptive_planning_demo()
    stable = result["scenarios"]["stable"]
    shifted = result["scenarios"]["shifted"]
    assert stable["shift_assessment"]["status"] == "no_shift_detected"
    assert stable["selected_route"]["mode"] == "dependency_aware_plan"
    assert stable["selected_route"]["decision"]["action_ids"] == (
        "prepare", "inspect", "repair"
    )
    assert shifted["shift_assessment"]["status"] == "detected"
    assert shifted["selected_route"]["mode"] == "learned_safe_fallback"
    assert shifted["selected_route"]["decision"]["selected_action_id"] == "inspect_only"
    assert shifted["recovery_guard"]["retry"]["retry_allowed"] is False
    assert result["promotion_decision"].startswith("not promoted")


def test_integrated_policy_evaluation_is_held_out_paired_and_deterministic():
    from e0_foundation.adaptive_recovery import run_integrated_policy_evaluation

    kwargs = dict(seed_count=12, held_out_per_action=30, bootstrap_resamples=100)
    first = run_integrated_policy_evaluation(**kwargs)
    assert first == run_integrated_policy_evaluation(**kwargs)
    assert set(first["regimes"]) == {"stable", "abrupt_shift", "gradual_drift"}
    for regime in first["regimes"].values():
        assert regime["independent_seeds"] == 12
        assert set(regime["mean_realized_utility"]) == {
            "integrated_adaptive", "fixed_plan", "random_safe", "no_op"
        }
        assert set(regime["paired_seed_comparisons"]) == {
            "fixed_plan", "random_safe", "no_op"
        }
        for comparison in regime["paired_seed_comparisons"].values():
            lower, upper = comparison["bootstrap_95_percentile_interval"]
            assert lower <= upper
    assert first["regimes"]["stable"]["stable_false_alarm_rate"] is not None
    assert first["promotion_decision"].startswith("not promoted")


def test_integrated_policy_evaluation_rejects_too_small_seed_count():
    from e0_foundation.adaptive_recovery import run_integrated_policy_evaluation

    with pytest.raises(ValueError):
        run_integrated_policy_evaluation(seed_count=1)
