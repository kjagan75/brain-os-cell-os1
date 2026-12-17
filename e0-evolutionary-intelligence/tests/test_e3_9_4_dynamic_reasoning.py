from e0_foundation.e3_9_4_dynamic_reasoning import (
    Edge, execute_with_replanning, plan_route, run_e3_9_4_experiment,
)


def test_dynamic_closure_at_either_short_route_step_causes_replanning():
    edges = (
        Edge("short-1", "s", "a"),
        Edge("short-2", "a", "g"),
        Edge("long-1", "s", "b"),
        Edge("detour-join", "a", "b"),
        Edge("long-2", "b", "c"),
        Edge("long-3", "c", "g"),
    )
    for failed_edge in ("short-1", "short-2"):
        result = execute_with_replanning(
            "s", "g", edges, dynamic_closures=frozenset({failed_edge}))
        assert result.reached_goal
        assert result.replanned
        assert len(result.final_plan) == 3
        assert failed_edge not in result.final_plan


def test_conflicting_evidence_is_not_used():
    result = plan_route(
        "s", "g", (Edge("bad", "s", "g", 1.0, contradictory=True),))
    assert result.status == "abstain"


def test_low_confidence_only_route_is_not_used():
    result = plan_route("s", "g", (Edge("weak", "s", "g", 0.5),))
    assert result.status == "abstain"


def test_unreachable_goal_abstains():
    assert plan_route("s", "g", ()).status == "abstain"


def test_invalid_confidence_threshold_rejected():
    import pytest
    with pytest.raises(ValueError):
        plan_route("s", "g", (), min_confidence=1.1)


def test_full_generated_experiment():
    result = run_e3_9_4_experiment(seed_count=50)
    assert result["acceptance_gates"]["all_passed"]
    assert result["solved_after_replanning"] == 50
