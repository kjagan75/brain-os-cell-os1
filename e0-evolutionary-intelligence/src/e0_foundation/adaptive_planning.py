"""E3.7.1 adaptive, bounded and simulation-only planning utilities.

This module detects simple rate shifts, chooses explicitly certified safe
fallbacks without trusting a predictor, and constructs bounded action sequences.
It does not execute actions or certify real-world safety.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
import math
from typing import Iterable

from .bounded_planner import CandidateAction, _validate_candidate, wilson_interval


@dataclass(frozen=True)
class ShiftAssessment:
    detected: bool
    reason: str
    baseline_rate: float | None
    recent_rate: float | None
    absolute_change: float | None
    baseline_interval: tuple[float, float] | None
    recent_interval: tuple[float, float] | None


@dataclass(frozen=True)
class SafeFallback:
    action_id: str
    cost: float
    maximum_harm_probability: float
    guaranteed_minimum_benefit: float
    reversible: bool = True
    simulation_only: bool = True
    model_independent_safe: bool = True


@dataclass(frozen=True)
class AdaptiveDecision:
    status: str
    selected_action_id: str | None
    mode: str
    reason: str
    fallback: str = "no_op"


@dataclass(frozen=True)
class SequenceDecision:
    status: str
    action_ids: tuple[str, ...]
    conservative_utility: float
    cumulative_cost: float
    cumulative_risk_bound: float
    reason: str


def detect_rate_shift(
    baseline: Iterable[bool],
    recent: Iterable[bool],
    *,
    minimum_window: int = 20,
    minimum_absolute_change: float = 0.20,
) -> ShiftAssessment:
    """Detect a material rate change when independent Wilson intervals separate.

    The test is intentionally conservative and transparent. It is not a
    sequentially calibrated change-point detector and assumes binary outcomes
    are sufficiently comparable across the two supplied windows.
    """
    for name, value in (("minimum_window", minimum_window),):
        if isinstance(value, bool) or not isinstance(value, int) or value < 2:
            raise ValueError(f"{name} must be an integer >= 2")
    if (isinstance(minimum_absolute_change, bool)
            or not isinstance(minimum_absolute_change, (int, float))
            or not math.isfinite(minimum_absolute_change)
            or not 0 < minimum_absolute_change <= 1):
        raise ValueError("minimum_absolute_change must be finite and in (0, 1]")
    old, new = list(baseline), list(recent)
    if any(not isinstance(value, bool) for value in old + new):
        raise ValueError("outcomes must be booleans")
    if len(old) < minimum_window or len(new) < minimum_window:
        return ShiftAssessment(False, "insufficient_window", None, None, None, None, None)
    old_rate = sum(old) / len(old)
    new_rate = sum(new) / len(new)
    old_interval = wilson_interval(old_rate, len(old))
    new_interval = wilson_interval(new_rate, len(new))
    change = abs(new_rate - old_rate)
    separated = old_interval[1] < new_interval[0] or new_interval[1] < old_interval[0]
    detected = change >= minimum_absolute_change and separated
    return ShiftAssessment(
        detected,
        "material_rate_change_with_separated_intervals" if detected else "no_shift_threshold_crossed",
        old_rate, new_rate, change, old_interval, new_interval,
    )


def choose_safe_fallback(
    fallbacks: Iterable[SafeFallback],
    *,
    remaining_budget: float,
    maximum_harm_probability: float,
) -> AdaptiveDecision:
    """Choose from explicitly certified, model-independent simulated fallbacks.

    Prediction and learned success probability are deliberately absent. A
    fallback's guaranteed_minimum_benefit and harm bound are simulator contract
    inputs, not guarantees about physical reality.
    """
    for name, value in (("remaining_budget", remaining_budget),
                        ("maximum_harm_probability", maximum_harm_probability)):
        if (isinstance(value, bool) or not isinstance(value, (int, float))
                or not math.isfinite(value) or value < 0):
            raise ValueError(f"{name} must be finite and non-negative")
    if maximum_harm_probability > 1:
        raise ValueError("maximum_harm_probability must be <= 1")
    items = list(fallbacks)
    if any(not isinstance(item, SafeFallback) for item in items):
        raise TypeError("fallbacks must be SafeFallback values")
    ids = [item.action_id for item in items]
    if len(ids) != len(set(ids)):
        raise ValueError("fallback action IDs must be unique")
    eligible = []
    for item in items:
        if not isinstance(item.action_id, str) or not item.action_id.strip():
            raise ValueError("fallback action_id is required")
        for name in ("cost", "maximum_harm_probability", "guaranteed_minimum_benefit"):
            value = getattr(item, name)
            if (isinstance(value, bool) or not isinstance(value, (int, float))
                    or not math.isfinite(value) or value < 0):
                raise ValueError(f"{name} must be finite and non-negative")
        if item.maximum_harm_probability > 1:
            raise ValueError("fallback harm probability must be <= 1")
        if not all(isinstance(value, bool) for value in
                   (item.reversible, item.simulation_only, item.model_independent_safe)):
            raise ValueError("fallback safety flags must be booleans")
        if (item.reversible and item.simulation_only and item.model_independent_safe
                and item.cost <= remaining_budget
                and item.maximum_harm_probability <= maximum_harm_probability):
            eligible.append(item)
    if not eligible:
        return AdaptiveDecision("abstain", None, "no_op",
                                "no fallback passed its explicit safety contract")
    selected = min(
        eligible,
        key=lambda item: (-item.guaranteed_minimum_benefit, item.cost,
                          item.maximum_harm_probability, item.action_id),
    )
    return AdaptiveDecision(
        "selected", selected.action_id, "model_independent_fallback",
        "selected using declared fallback benefit, cost and harm bound; predictor not used",
    )


def plan_bounded_sequence(
    candidates: Iterable[CandidateAction],
    *,
    budget: float,
    maximum_cumulative_risk: float,
    max_steps: int,
    minimum_evidence: int = 20,
    risk_weight: float = 1.0,
    discount: float = 0.95,
) -> SequenceDecision:
    """Find the best short sequence under additive cost and union-bound risk.

    Each candidate can appear at most once. Cumulative risk is bounded by the
    sum of individual risk bounds (union bound), capped by the supplied limit.
    The objective discounts later conservative per-action utility. Exhaustive
    search is deliberately bounded to at most 12 candidates and 5 steps.
    """
    for name, value in (("budget", budget), ("maximum_cumulative_risk", maximum_cumulative_risk),
                        ("risk_weight", risk_weight), ("discount", discount)):
        if (isinstance(value, bool) or not isinstance(value, (int, float))
                or not math.isfinite(value) or value < 0):
            raise ValueError(f"{name} must be finite and non-negative")
    if not 0 <= maximum_cumulative_risk <= 1:
        raise ValueError("maximum_cumulative_risk must be in [0, 1]")
    if not 0 < discount <= 1:
        raise ValueError("discount must be in (0, 1]")
    if isinstance(max_steps, bool) or not isinstance(max_steps, int) or not 1 <= max_steps <= 5:
        raise ValueError("max_steps must be an integer in [1, 5]")
    if isinstance(minimum_evidence, bool) or not isinstance(minimum_evidence, int) or minimum_evidence < 1:
        raise ValueError("minimum_evidence must be a positive integer")
    items = list(candidates)
    if len(items) > 12:
        raise ValueError("at most 12 candidates are supported for bounded exhaustive search")
    for item in items:
        _validate_candidate(item)
    ids = [item.action_id for item in items]
    if len(ids) != len(set(ids)):
        raise ValueError("candidate action IDs must be unique")
    eligible = []
    for item in items:
        if (item.simulation_only and item.reversible and item.evidence_count >= minimum_evidence):
            lower, _ = wilson_interval(item.predicted_success_probability, item.evidence_count)
            utility = item.expected_benefit * lower - item.cost - risk_weight * item.risk
            if utility > 0:
                eligible.append((item, utility))
    best: tuple[float, tuple[str, ...], float, float] = (0.0, (), 0.0, 0.0)

    def visit(chosen, score, cost, risk):
        nonlocal best
        if chosen:
            names = tuple(item.action_id for item, _ in chosen)
            candidate = (score, names, cost, risk)
            if (candidate[0] > best[0] + 1e-12
                    or (math.isclose(candidate[0], best[0], abs_tol=1e-12)
                        and candidate[1] and (not best[1] or candidate[1] < best[1]))):
                best = candidate
        if len(chosen) >= max_steps:
            return
        used = {item.action_id for item, _ in chosen}
        for item, utility in sorted(eligible, key=lambda pair: pair[0].action_id):
            if item.action_id in used:
                continue
            next_cost, next_risk = cost + item.cost, risk + item.risk
            if next_cost <= budget and next_risk <= maximum_cumulative_risk:
                next_score = score + (discount ** len(chosen)) * utility
                visit(chosen + [(item, utility)], next_score, next_cost, next_risk)

    visit([], 0.0, 0.0, 0.0)
    if not best[1]:
        return SequenceDecision("abstain", (), 0.0, 0.0, 0.0,
                                "no sequence passed evidence, safety, budget and utility gates")
    return SequenceDecision("selected", best[1], best[0], best[2], best[3],
                            "highest discounted conservative utility within cumulative bounds")


def run_adaptive_planning_demo() -> dict[str, object]:
    baseline = [True] * 40 + [False] * 10
    shifted = [True] * 10 + [False] * 40
    shift = detect_rate_shift(baseline, shifted)
    fallback = choose_safe_fallback([
        SafeFallback("inspect_only", 0.5, 0.01, 1.0),
        SafeFallback("isolate", 1.0, 0.005, 0.8),
        SafeFallback("unsafe", 0.1, 0.5, 10.0),
    ], remaining_budget=1.0, maximum_harm_probability=0.02)
    sequence = plan_bounded_sequence([
        CandidateAction("inspect", "stable", "short", 0.9, 100, 4.0, 0.5, 0.02),
        CandidateAction("repair", "stable", "short", 0.85, 100, 5.0, 1.0, 0.04),
        CandidateAction("overhaul", "stable", "short", 0.95, 100, 10.0, 2.0, 0.3),
    ], budget=2.0, maximum_cumulative_risk=0.10, max_steps=2)
    return {
        "protocol": "E3.7.1 deterministic synthetic adaptive planning demonstration",
        "shift_detection": asdict(shift),
        "safe_fallback": asdict(fallback),
        "multi_step_plan": asdict(sequence),
        "claim_scope": "synthetic binary windows and explicitly declared fallback contracts only; no execution or real-world safety claim",
        "promotion_decision": "not promoted; simulation-only research prototype",
    }
