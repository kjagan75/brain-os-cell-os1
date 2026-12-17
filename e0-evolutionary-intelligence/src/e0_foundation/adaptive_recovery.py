"""E3.7.2 sequential adaptation, outcome-based fallback learning and recovery.

All records are synthetic/simulation-only. This module has no executor and
cannot establish physical safety. Sequential alarms are statistical signals,
not proof of a causal environmental change.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
import math
import random
from typing import Iterable

from .bounded_planner import wilson_interval


@dataclass(frozen=True)
class SequentialShiftAssessment:
    status: str
    direction: str
    observations: int
    upward_score: float
    downward_score: float
    detection_index: int | None
    reason: str


@dataclass(frozen=True)
class FallbackEvidence:
    action_id: str
    successes: int
    failures: int
    cost: float
    harm_probability_bound: float
    guaranteed_minimum_benefit: float
    reversible: bool = True
    simulation_only: bool = True
    model_independent_safe: bool = True


@dataclass(frozen=True)
class LearnedFallbackDecision:
    status: str
    selected_action_id: str | None
    lower_success_bound: float | None
    conservative_utility: float | None
    reason: str


@dataclass(frozen=True)
class RecoveryMemory:
    failed_plan_id: str
    failure_context: str
    cooldown_until_episode: int
    blocked: bool
    reason: str


@dataclass(frozen=True)
class RecoveryDecision:
    status: str
    retry_allowed: bool
    reason: str


def detect_sequential_rate_shift(
    outcomes: Iterable[bool],
    *,
    baseline_probability: float,
    minimum_observations: int = 20,
    delta: float = 0.15,
    threshold: float = 8.0,
) -> SequentialShiftAssessment:
    """Two-sided Bernoulli log-likelihood CUSUM with explicit warm-up.

    The reference probability is fixed by the caller. The alternative rates
    are baseline +/- delta, clipped away from 0 and 1. The threshold is an
    operational alarm threshold, not a universal false-alarm guarantee;
    repeated monitoring requires calibration for the actual stream process.
    """
    for name, value in (("baseline_probability", baseline_probability),
                        ("delta", delta), ("threshold", threshold)):
        if (isinstance(value, bool) or not isinstance(value, (int, float))
                or not math.isfinite(value)):
            raise ValueError(f"{name} must be finite numeric")
    if not 0 < baseline_probability < 1:
        raise ValueError("baseline_probability must be in (0, 1)")
    if not 0 < delta < 1:
        raise ValueError("delta must be in (0, 1)")
    if threshold <= 0:
        raise ValueError("threshold must be positive")
    if (isinstance(minimum_observations, bool)
            or not isinstance(minimum_observations, int)
            or minimum_observations < 2):
        raise ValueError("minimum_observations must be an integer >= 2")
    values = list(outcomes)
    if any(not isinstance(value, bool) for value in values):
        raise ValueError("outcomes must be booleans")
    if len(values) < minimum_observations:
        return SequentialShiftAssessment(
            "inconclusive", "none", len(values), 0.0, 0.0, None,
            "insufficient_evidence",
        )
    low = max(0.01, baseline_probability - delta)
    high = min(0.99, baseline_probability + delta)

    def increment(success: bool, alternative: float) -> float:
        if success:
            return math.log(alternative / baseline_probability)
        return math.log((1.0 - alternative) / (1.0 - baseline_probability))

    up = down = 0.0
    for index, outcome in enumerate(values, start=1):
        up = max(0.0, up + increment(outcome, high))
        down = max(0.0, down + increment(outcome, low))
        if index >= minimum_observations and max(up, down) >= threshold:
            direction = "up" if up >= down else "down"
            return SequentialShiftAssessment(
                "detected", direction, len(values), up, down, index,
                "cusum_log_likelihood_threshold_crossed",
            )
    return SequentialShiftAssessment(
        "no_shift_detected", "none", len(values), up, down, None,
        "threshold_not_crossed",
    )


def choose_learned_safe_fallback(
    candidates: Iterable[FallbackEvidence],
    *,
    remaining_budget: float,
    maximum_harm_probability: float,
    minimum_trials: int = 20,
    z: float = 1.96,
) -> LearnedFallbackDecision:
    """Rank explicitly safe simulated fallbacks using held-in observed outcomes.

    A Wilson lower bound is used instead of the point estimate. Predicted
    success from the main planner is not accepted as input. Caller-declared
    safety flags and harm bounds remain assumptions, not certified safety.
    """
    for name, value in (("remaining_budget", remaining_budget),
                        ("maximum_harm_probability", maximum_harm_probability),
                        ("z", z)):
        if (isinstance(value, bool) or not isinstance(value, (int, float))
                or not math.isfinite(value) or value < 0):
            raise ValueError(f"{name} must be finite and non-negative")
    if maximum_harm_probability > 1 or z <= 0:
        raise ValueError("harm limit must be <= 1 and z must be positive")
    if (isinstance(minimum_trials, bool) or not isinstance(minimum_trials, int)
            or minimum_trials < 1):
        raise ValueError("minimum_trials must be a positive integer")
    items = list(candidates)
    if any(not isinstance(item, FallbackEvidence) for item in items):
        raise TypeError("candidates must be FallbackEvidence values")
    ids = [item.action_id for item in items]
    if len(ids) != len(set(ids)):
        raise ValueError("fallback action IDs must be unique")
    ranked: list[tuple[float, str, float]] = []
    for item in items:
        if not isinstance(item.action_id, str) or not item.action_id.strip():
            raise ValueError("action_id is required")
        for name in ("successes", "failures"):
            value = getattr(item, name)
            if isinstance(value, bool) or not isinstance(value, int) or value < 0:
                raise ValueError(f"{name} must be a non-negative integer")
        if item.successes + item.failures < minimum_trials:
            continue
        for name in ("cost", "harm_probability_bound", "guaranteed_minimum_benefit"):
            value = getattr(item, name)
            if (isinstance(value, bool) or not isinstance(value, (int, float))
                    or not math.isfinite(value) or value < 0):
                raise ValueError(f"{name} must be finite and non-negative")
        if item.harm_probability_bound > 1:
            raise ValueError("harm_probability_bound must be <= 1")
        if not all(isinstance(value, bool) for value in
                   (item.reversible, item.simulation_only, item.model_independent_safe)):
            raise ValueError("safety flags must be booleans")
        if not (item.reversible and item.simulation_only and item.model_independent_safe):
            continue
        if item.cost > remaining_budget or item.harm_probability_bound > maximum_harm_probability:
            continue
        n = item.successes + item.failures
        lower, _ = wilson_interval(item.successes / n, n, z=z)
        utility = item.guaranteed_minimum_benefit * lower - item.cost
        if utility > 0:
            ranked.append((utility, item.action_id, lower))
    if not ranked:
        return LearnedFallbackDecision(
            "abstain", None, None, None,
            "no fallback passed evidence, declared-safety, budget, harm and utility gates",
        )
    utility, action_id, lower = sorted(ranked, key=lambda row: (-row[0], row[1]))[0]
    return LearnedFallbackDecision(
        "selected", action_id, lower, utility,
        "selected by Wilson lower-bound outcome evidence; primary predictor not used",
    )


def update_recovery_memory(
    failed_plan_id: str,
    failure_context: str,
    *,
    current_episode: int,
    cooldown_episodes: int,
) -> RecoveryMemory:
    """Record a failed plan and block exact replay during a bounded cooldown."""
    if not isinstance(failed_plan_id, str) or not failed_plan_id.strip():
        raise ValueError("failed_plan_id is required")
    if not isinstance(failure_context, str) or not failure_context.strip():
        raise ValueError("failure_context is required")
    for name, value in (("current_episode", current_episode),
                        ("cooldown_episodes", cooldown_episodes)):
        if isinstance(value, bool) or not isinstance(value, int) or value < 0:
            raise ValueError(f"{name} must be a non-negative integer")
    return RecoveryMemory(
        failed_plan_id, failure_context, current_episode + cooldown_episodes,
        True, "failed plan blocked until cooldown expires or context changes",
    )


def assess_recovery_retry(
    memory: RecoveryMemory,
    *,
    candidate_plan_id: str,
    candidate_context: str,
    current_episode: int,
) -> RecoveryDecision:
    """Permit retry only after cooldown or when the context materially differs."""
    if not isinstance(memory, RecoveryMemory):
        raise TypeError("memory must be RecoveryMemory")
    if not isinstance(candidate_plan_id, str) or not candidate_plan_id.strip():
        raise ValueError("candidate_plan_id is required")
    if not isinstance(candidate_context, str) or not candidate_context.strip():
        raise ValueError("candidate_context is required")
    if isinstance(current_episode, bool) or not isinstance(current_episode, int) or current_episode < 0:
        raise ValueError("current_episode must be a non-negative integer")
    if candidate_plan_id != memory.failed_plan_id:
        return RecoveryDecision("new_plan", True, "candidate plan differs from failed plan")
    if candidate_context != memory.failure_context:
        return RecoveryDecision("changed_context", True, "failure context has changed")
    if current_episode >= memory.cooldown_until_episode:
        return RecoveryDecision("cooldown_expired", True, "retry cooldown has expired")
    return RecoveryDecision("blocked", False, "exact failed plan/context remains in cooldown")


def run_sequential_shift_experiment(
    *, seed_count: int = 1000, stream_length: int = 160, base_seed: int = 37200,
) -> dict[str, object]:
    """Estimate false alarms and detection delay on fixed synthetic regimes."""
    if isinstance(seed_count, bool) or not isinstance(seed_count, int) or seed_count < 2:
        raise ValueError("seed_count must be an integer >= 2")
    if isinstance(stream_length, bool) or not isinstance(stream_length, int) or stream_length < 40:
        raise ValueError("stream_length must be an integer >= 40")
    regimes = {
        "stable": lambda _i: 0.75,
        "abrupt_drop": lambda i: 0.75 if i < 50 else 0.35,
        "gradual_drop": lambda i: 0.75 if i < 30 else 0.75 - 0.40 * min(1.0, (i - 30) / 80),
    }
    summary = {}
    for regime_index, (name, rate_at) in enumerate(regimes.items()):
        detections = []
        false_alarms = 0
        delays = []
        for seed in range(seed_count):
            rng = random.Random(base_seed + regime_index * 100_000 + seed)
            stream = [rng.random() < rate_at(i) for i in range(stream_length)]
            assessment = detect_sequential_rate_shift(
                stream, baseline_probability=0.75, minimum_observations=20,
                delta=0.15, threshold=8.0,
            )
            if assessment.status == "detected":
                detections.append(assessment.detection_index)
                if name == "stable":
                    false_alarms += 1
                elif assessment.detection_index is not None:
                    delays.append(max(0, assessment.detection_index - 50))
        summary[name] = {
            "seed_count": seed_count,
            "detection_count": len(detections),
            "detection_rate": len(detections) / seed_count,
            "false_alarm_rate": false_alarms / seed_count if name == "stable" else None,
            "mean_detection_index": sum(detections) / len(detections) if detections else None,
            "mean_delay_from_abrupt_change": sum(delays) / len(delays) if delays and name == "abrupt_drop" else None,
        }
    return {
        "protocol": "E3.7.2 sequential Bernoulli CUSUM synthetic evaluation",
        "seed_count": seed_count,
        "stream_length": stream_length,
        "baseline_probability": 0.75,
        "threshold": 5.0,
        "regimes": summary,
        "claim_scope": (
            "Synthetic Bernoulli streams only. False-alarm and detection estimates "
            "are conditional on this generator and fixed threshold; no general "
            "calibration, causal change attribution or real-world transfer claim."
        ),
        "promotion_decision": "not promoted; simulation-only detector",
    }
