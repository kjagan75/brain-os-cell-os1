from __future__ import annotations

import pytest

from e0_foundation.predictive import Forecast
from e0_foundation.bounded_planner import (
    CandidateAction,
    candidate_from_forecast,
    plan_bounded_action,
    run_bounded_planning_demo,
    wilson_interval,
)


def action(action_id="a", **overrides):
    values = dict(
        action_id=action_id, context="stable", horizon="short",
        predicted_success_probability=0.9, evidence_count=100,
        expected_benefit=8.0, cost=1.0, risk=0.03,
        reversible=True, simulation_only=True,
    )
    values.update(overrides)
    return CandidateAction(**values)


def test_candidate_factory_preserves_e36_forecast_provenance_and_evidence():
    forecast = Forecast("trial-1", "context-a", "short", 0.8, 16, 4, 3, 20)
    candidate = candidate_from_forecast(
        "action-1", forecast, expected_benefit=5, cost=1, risk=0.05
    )
    assert candidate.context == forecast.context
    assert candidate.horizon == forecast.horizon
    assert candidate.predicted_success_probability == forecast.probability
    assert candidate.evidence_count == forecast.evidence_count
    prior_only = Forecast("trial-2", "new-context", "short", 0.5, 0, 0, 0, 0)
    no_evidence = candidate_from_forecast(
        "action-2", prior_only, expected_benefit=10, cost=0, risk=0
    )
    assert plan_bounded_action([no_evidence], budget=1).status == "abstain"


def test_wilson_interval_is_bounded_and_tightens_with_evidence():
    low = wilson_interval(0.8, 20)
    high = wilson_interval(0.8, 200)
    assert 0 <= low[0] <= 0.8 <= low[1] <= 1
    assert high[1] - high[0] < low[1] - low[0]


def test_selects_highest_conservative_utility_deterministically():
    candidates = [action("z", expected_benefit=8), action("a", expected_benefit=8)]
    first = plan_bounded_action(candidates, budget=2)
    second = plan_bounded_action(list(reversed(candidates)), budget=2)
    assert first == second
    assert first.status == "selected"
    assert first.selected_action_id == "a"
    assert first.fallback == "no_op"


def test_abstains_on_distribution_shift():
    result = plan_bounded_action([action()], budget=2, shift_detected=True)
    assert result.status == "abstain"
    assert result.selected_action_id is None
    assert "shift" in result.reason


@pytest.mark.parametrize("candidate, reason", [
    (action("sparse", evidence_count=2), "insufficient evidence"),
    (action("risky", risk=0.8), "risk exceeds limit"),
    (action("irreversible", reversible=False), "irreversible"),
    (action("external", simulation_only=False), "non-simulation"),
    (action("expensive", cost=4), "cost exceeds budget"),
    (action("negative-value", expected_benefit=0.1, cost=2), "does not clear threshold"),
])
def test_rejects_candidates_that_fail_a_gate(candidate, reason):
    result = plan_bounded_action([candidate], budget=2)
    assert result.status == "abstain"
    assert reason in result.assessments[0].reason


def test_empty_candidates_and_zero_evidence_fail_closed():
    assert plan_bounded_action([], budget=1).status == "abstain"
    with pytest.raises(ValueError):
        wilson_interval(0.5, 0)


def test_rejects_duplicate_ids_and_invalid_values():
    with pytest.raises(ValueError):
        plan_bounded_action([action("same"), action("same")], budget=2)
    with pytest.raises(ValueError):
        plan_bounded_action([action(risk=1.1)], budget=2)
    with pytest.raises(ValueError):
        plan_bounded_action([action(evidence_count=True)], budget=2)
    with pytest.raises(ValueError):
        plan_bounded_action([action()], budget=float("nan"))


def test_demo_covers_nominal_shift_sparse_and_safety_cases():
    first = run_bounded_planning_demo()
    assert first == run_bounded_planning_demo()
    scenarios = first["scenarios"]
    assert scenarios["nominal"]["decision"]["status"] == "selected"
    for name in ("distribution_shift", "sparse_evidence", "unsafe_candidate", "cost_exceeds_budget"):
        assert scenarios[name]["decision"]["status"] == "abstain"
    assert first["promotion_decision"].startswith("not promoted")



def test_repeated_seed_planning_comparison_is_reproducible_and_shift_safe():
    from e0_foundation.bounded_planner import run_planning_robustness

    first = run_planning_robustness(
        seed_count=4, training_per_action=30, held_out_per_action=20, base_seed=77
    )
    second = run_planning_robustness(
        seed_count=4, training_per_action=30, held_out_per_action=20, base_seed=77
    )
    assert first == second
    stable = first["regimes"]["stable"]["policies"]
    shifted = first["regimes"]["shifted"]["policies"]
    assert stable["conservative_planner"]["selection_rate"] > 0
    assert shifted["conservative_planner"]["selection_rate"] == 0
    assert shifted["conservative_planner"]["abstentions"] == 4
    assert stable["no_op"]["mean_realized_utility"] == 0
    assert first["promotion_decision"].startswith("not promoted")


def test_planning_robustness_rejects_invalid_counts():
    from e0_foundation.bounded_planner import run_planning_robustness

    with pytest.raises(ValueError):
        run_planning_robustness(seed_count=1)
    with pytest.raises(ValueError):
        run_planning_robustness(training_per_action=True)
