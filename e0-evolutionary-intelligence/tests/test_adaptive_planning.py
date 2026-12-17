from __future__ import annotations

import pytest

from e0_foundation.bounded_planner import CandidateAction
from e0_foundation.adaptive_planning import (
    SafeFallback,
    choose_safe_fallback,
    detect_rate_shift,
    plan_bounded_sequence,
    run_adaptive_planning_demo,
)


def candidate(name, **changes):
    values = dict(
        action_id=name, context="ctx", horizon="short",
        predicted_success_probability=0.9, evidence_count=100,
        expected_benefit=5.0, cost=0.5, risk=0.02,
        reversible=True, simulation_only=True,
    )
    values.update(changes)
    return CandidateAction(**values)


def test_rate_shift_detector_detects_large_change_and_rejects_small_change():
    baseline = [True] * 45 + [False] * 5
    shifted = [True] * 5 + [False] * 45
    result = detect_rate_shift(baseline, shifted)
    assert result.detected
    assert result.baseline_rate == 0.9
    assert result.recent_rate == 0.1
    stable = detect_rate_shift(baseline, [True] * 44 + [False] * 6)
    assert not stable.detected


def test_shift_detector_fails_closed_on_small_windows_and_invalid_values():
    assert detect_rate_shift([True] * 3, [False] * 3).reason == "insufficient_window"
    with pytest.raises(ValueError):
        detect_rate_shift([1, 0] * 20, [0, 1] * 20)
    with pytest.raises(ValueError):
        detect_rate_shift([True] * 20, [False] * 20, minimum_absolute_change=0)


def test_model_independent_fallback_ignores_predictor_and_selects_declared_safe_option():
    result = choose_safe_fallback([
        SafeFallback("low_benefit", 0.2, 0.01, 0.5),
        SafeFallback("best", 0.5, 0.01, 1.0),
        SafeFallback("too_harmful", 0.1, 0.5, 10.0),
        SafeFallback("not_certified", 0.1, 0.001, 20.0, model_independent_safe=False),
    ], remaining_budget=1.0, maximum_harm_probability=0.02)
    assert result.status == "selected"
    assert result.selected_action_id == "best"
    assert result.mode == "model_independent_fallback"


def test_fallback_abstains_when_no_candidate_meets_explicit_contract():
    result = choose_safe_fallback([
        SafeFallback("irreversible", 0.1, 0.001, 2.0, reversible=False),
    ], remaining_budget=1.0, maximum_harm_probability=0.02)
    assert result.status == "abstain"
    assert result.selected_action_id is None


def test_sequence_respects_cumulative_budget_risk_and_step_limit():
    result = plan_bounded_sequence([
        candidate("a", expected_benefit=5, cost=0.5, risk=0.02),
        candidate("b", expected_benefit=5, cost=0.5, risk=0.02),
        candidate("risky", expected_benefit=20, cost=0.5, risk=0.5),
    ], budget=1.0, maximum_cumulative_risk=0.05, max_steps=2)
    assert result.status == "selected"
    assert len(result.action_ids) == 2
    assert set(result.action_ids) == {"a", "b"}
    assert result.cumulative_cost <= 1.0
    assert result.cumulative_risk_bound <= 0.05


def test_sequence_abstains_when_constraints_prevent_any_action():
    result = plan_bounded_sequence(
        [candidate("a", cost=2.0)], budget=1.0,
        maximum_cumulative_risk=0.05, max_steps=2,
    )
    assert result.status == "abstain"
    assert result.action_ids == ()


def test_sequence_is_deterministic_and_validates_search_bounds():
    actions = [candidate("b"), candidate("a")]
    assert plan_bounded_sequence(
        actions, budget=2, maximum_cumulative_risk=0.1, max_steps=2
    ) == plan_bounded_sequence(
        list(reversed(actions)), budget=2, maximum_cumulative_risk=0.1, max_steps=2
    )
    with pytest.raises(ValueError):
        plan_bounded_sequence(actions * 7, budget=2, maximum_cumulative_risk=0.1, max_steps=2)
    with pytest.raises(ValueError):
        plan_bounded_sequence(actions, budget=2, maximum_cumulative_risk=0.1, max_steps=6)


def test_demo_is_deterministic_and_not_promoted():
    result = run_adaptive_planning_demo()
    assert result == run_adaptive_planning_demo()
    assert result["shift_detection"]["detected"]
    assert result["safe_fallback"]["mode"] == "model_independent_fallback"
    assert result["multi_step_plan"]["status"] == "selected"
    assert result["promotion_decision"].startswith("not promoted")



def test_fallback_rejects_malformed_contract_types_cleanly():
    with pytest.raises(TypeError):
        choose_safe_fallback([object()], remaining_budget=1, maximum_harm_probability=0.1)
    with pytest.raises(ValueError):
        choose_safe_fallback(
            [SafeFallback("", 0.1, 0.01, 1.0)],
            remaining_budget=1, maximum_harm_probability=0.1,
        )
    with pytest.raises(ValueError):
        choose_safe_fallback(
            [SafeFallback("bad", 0.1, 1.1, 1.0)],
            remaining_budget=1, maximum_harm_probability=0.1,
        )
