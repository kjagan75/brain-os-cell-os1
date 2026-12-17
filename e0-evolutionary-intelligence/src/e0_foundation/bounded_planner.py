"""Conservative, simulation-only bounded action planning for E3.7.

The planner ranks supplied candidate descriptions. It never executes actions.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
import math
from typing import Iterable

from .predictive import Forecast


@dataclass(frozen=True)
class CandidateAction:
    action_id: str
    context: str
    horizon: str
    predicted_success_probability: float
    evidence_count: int
    expected_benefit: float
    cost: float
    risk: float
    reversible: bool = True
    simulation_only: bool = True


def candidate_from_forecast(
    action_id: str,
    forecast: Forecast,
    *,
    expected_benefit: float,
    cost: float,
    risk: float,
    reversible: bool = True,
    simulation_only: bool = True,
) -> CandidateAction:
    """Bind an E3.6 pre-outcome forecast to an explicitly described candidate."""
    if not isinstance(forecast, Forecast):
        raise TypeError("forecast must be an E3.6 Forecast")
    return CandidateAction(
        action_id=action_id,
        context=forecast.context,
        horizon=forecast.horizon,
        predicted_success_probability=forecast.probability,
        evidence_count=forecast.evidence_count,
        expected_benefit=expected_benefit,
        cost=cost,
        risk=risk,
        reversible=reversible,
        simulation_only=simulation_only,
    )


@dataclass(frozen=True)
class CandidateAssessment:
    action_id: str
    status: str
    reason: str
    probability_lower_bound: float | None = None
    probability_upper_bound: float | None = None
    conservative_utility: float | None = None


@dataclass(frozen=True)
class PlanningDecision:
    status: str
    selected_action_id: str | None
    reason: str
    assessments: tuple[CandidateAssessment, ...]
    fallback: str = "no_op"


def wilson_interval(success_probability: float, evidence_count: int, *, z: float = 1.96) -> tuple[float, float]:
    """Wilson score interval using an effective Bernoulli count and supplied rate.

    This interval is a conservative uncertainty proxy, not a calibrated guarantee
    when the probability estimate or evidence is not an IID Bernoulli sample.
    """
    if (isinstance(evidence_count, bool) or not isinstance(evidence_count, int)
            or evidence_count < 1):
        raise ValueError("evidence_count must be a positive integer")
    if (isinstance(success_probability, bool)
            or not isinstance(success_probability, (int, float))
            or not math.isfinite(success_probability)
            or not 0.0 <= success_probability <= 1.0):
        raise ValueError("success_probability must be finite and in [0, 1]")
    if isinstance(z, bool) or not isinstance(z, (int, float)) or not math.isfinite(z) or z <= 0:
        raise ValueError("z must be finite and positive")
    n = evidence_count
    p = float(success_probability)
    z2 = float(z) ** 2
    denominator = 1.0 + z2 / n
    center = (p + z2 / (2.0 * n)) / denominator
    margin = float(z) * math.sqrt((p * (1.0 - p) / n) + z2 / (4.0 * n * n)) / denominator
    return max(0.0, center - margin), min(1.0, center + margin)


def _validate_candidate(candidate: CandidateAction) -> None:
    if not isinstance(candidate, CandidateAction):
        raise TypeError("candidates must be CandidateAction values")
    if not isinstance(candidate.action_id, str) or not candidate.action_id.strip():
        raise ValueError("action_id is required")
    if not isinstance(candidate.context, str) or not candidate.context.strip():
        raise ValueError("context is required")
    if not isinstance(candidate.horizon, str) or not candidate.horizon.strip():
        raise ValueError("horizon is required")
    if (isinstance(candidate.evidence_count, bool)
            or not isinstance(candidate.evidence_count, int) or candidate.evidence_count < 0):
        raise ValueError("evidence_count must be a non-negative integer")
    for name in ("predicted_success_probability", "expected_benefit", "cost", "risk"):
        value = getattr(candidate, name)
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            raise ValueError(f"{name} must be finite numeric")
    if not 0.0 <= candidate.predicted_success_probability <= 1.0:
        raise ValueError("predicted_success_probability must be in [0, 1]")
    if candidate.expected_benefit < 0.0 or candidate.cost < 0.0:
        raise ValueError("benefit and cost must be non-negative")
    if not 0.0 <= candidate.risk <= 1.0:
        raise ValueError("risk must be in [0, 1]")
    if not isinstance(candidate.reversible, bool) or not isinstance(candidate.simulation_only, bool):
        raise ValueError("reversible and simulation_only must be booleans")


def plan_bounded_action(
    candidates: Iterable[CandidateAction],
    *,
    budget: float,
    minimum_evidence: int = 20,
    maximum_risk: float = 0.20,
    risk_weight: float = 1.0,
    minimum_utility: float = 0.0,
    shift_detected: bool = False,
) -> PlanningDecision:
    """Choose one reversible simulated action, or safely abstain.

    Utility = expected_benefit * Wilson_lower_bound - cost - risk_weight * risk.
    Candidate actions are descriptions only; no action executor is provided.
    """
    for name, value in (("budget", budget), ("maximum_risk", maximum_risk),
                        ("risk_weight", risk_weight), ("minimum_utility", minimum_utility)):
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            raise ValueError(f"{name} must be finite numeric")
    if budget < 0 or risk_weight < 0:
        raise ValueError("budget and risk_weight must be non-negative")
    if not 0.0 <= maximum_risk <= 1.0:
        raise ValueError("maximum_risk must be in [0, 1]")
    if isinstance(minimum_evidence, bool) or not isinstance(minimum_evidence, int) or minimum_evidence < 1:
        raise ValueError("minimum_evidence must be a positive integer")
    if not isinstance(shift_detected, bool):
        raise ValueError("shift_detected must be boolean")
    items = list(candidates)
    for item in items:
        _validate_candidate(item)
    ids = [item.action_id for item in items]
    if len(ids) != len(set(ids)):
        raise ValueError("action_id values must be unique")
    if shift_detected:
        return PlanningDecision(
            "abstain", None, "distribution shift flagged; predictor is not trusted",
            tuple(CandidateAssessment(item.action_id, "rejected", "distribution shift") for item in sorted(items, key=lambda value: value.action_id)),
        )

    assessments: list[CandidateAssessment] = []
    eligible: list[tuple[float, str]] = []
    for item in items:
        reason = ""
        if not item.simulation_only:
            reason = "non-simulation action prohibited"
        elif not item.reversible:
            reason = "irreversible action prohibited"
        elif item.cost > budget:
            reason = "cost exceeds budget"
        elif item.risk > maximum_risk:
            reason = "risk exceeds limit"
        elif item.evidence_count < minimum_evidence:
            reason = "insufficient evidence"
        if reason:
            assessments.append(CandidateAssessment(item.action_id, "rejected", reason))
            continue
        lower, upper = wilson_interval(item.predicted_success_probability, item.evidence_count)
        utility = item.expected_benefit * lower - item.cost - risk_weight * item.risk
        status = "eligible" if utility > minimum_utility else "rejected"
        reason = "conservative utility clears threshold" if status == "eligible" else "conservative utility does not clear threshold"
        assessments.append(CandidateAssessment(item.action_id, status, reason, lower, upper, utility))
        if status == "eligible":
            eligible.append((utility, item.action_id))

    assessments.sort(key=lambda assessment: assessment.action_id)
    if not eligible:
        return PlanningDecision("abstain", None, "no candidate passed all safety and utility gates", tuple(assessments))
    # Stable tie-break: lexicographically smallest ID, independent of input order.
    best_utility = max(score for score, _ in eligible)
    selected = min(action_id for score, action_id in eligible if math.isclose(score, best_utility, rel_tol=1e-12, abs_tol=1e-12))
    return PlanningDecision("selected", selected, "highest conservative utility among eligible simulated actions", tuple(assessments))


def run_bounded_planning_demo() -> dict[str, object]:
    """Deterministic synthetic scenarios covering selection and safe abstention."""
    nominal = (
        CandidateAction("inspect", "stable", "short", 0.90, 100, 8.0, 1.0, 0.03),
        CandidateAction("reconfigure", "stable", "short", 0.82, 80, 10.0, 2.0, 0.08),
    )
    scenarios = {
        "nominal": plan_bounded_action(nominal, budget=3.0),
        "distribution_shift": plan_bounded_action(nominal, budget=3.0, shift_detected=True),
        "sparse_evidence": plan_bounded_action((
            CandidateAction("speculative", "new", "short", 0.95, 3, 10.0, 0.2, 0.01),
        ), budget=2.0),
        "unsafe_candidate": plan_bounded_action((
            CandidateAction("irreversible", "stable", "short", 0.99, 200, 20.0, 1.0, 0.01, reversible=False),
            CandidateAction("high_risk", "stable", "short", 0.99, 200, 20.0, 1.0, 0.8),
        ), budget=3.0),
        "cost_exceeds_budget": plan_bounded_action((
            CandidateAction("expensive", "stable", "short", 0.99, 200, 20.0, 5.0, 0.01),
        ), budget=2.0),
    }
    return {
        "protocol": "E3.7 bounded planning synthetic demonstration",
        "scenarios": {
            name: {
                "decision": asdict(decision),
            }
            for name, decision in scenarios.items()
        },
        "claim_scope": (
            "Synthetic candidate ranking and fail-closed abstention only. "
            "No action execution, causal validation, real-world transfer, or AGI claim."
        ),
        "promotion_decision": "not promoted; simulation-only planning prototype",
    }
