"""E3.7.2 sequential adaptation, outcome-based fallback learning and recovery.

All records are synthetic/simulation-only. This module has no executor and
cannot establish physical safety. Sequential alarms are statistical signals,
not proof of a causal environmental change.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
import math
import random
import sqlite3
import tempfile
from pathlib import Path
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


@dataclass(frozen=True)
class TransitionAction:
    """One deterministic symbolic transition used only by the synthetic planner."""
    candidate: object
    preconditions: frozenset[str] = frozenset()
    add_effects: frozenset[str] = frozenset()
    remove_effects: frozenset[str] = frozenset()
    depends_on: tuple[str, ...] = ()


@dataclass(frozen=True)
class StateSequenceDecision:
    status: str
    action_ids: tuple[str, ...]
    final_state: tuple[str, ...]
    conservative_utility: float
    cumulative_cost: float
    cumulative_risk_bound: float
    reason: str


def plan_state_transition_sequence(
    candidates: Iterable[TransitionAction],
    *,
    initial_state: Iterable[str],
    budget: float,
    maximum_cumulative_risk: float,
    max_steps: int,
    minimum_evidence: int = 20,
    risk_weight: float = 1.0,
    discount: float = 0.95,
) -> StateSequenceDecision:
    """Search a bounded dependency-aware symbolic state-transition plan.

    Preconditions must hold in the current simulated state. Effects update
    that state; explicit dependencies must have been completed earlier. This
    is a supplied deterministic transition model, not a learned world model.
    Search is exhaustive but bounded to 12 actions and 5 steps.
    """
    from .bounded_planner import CandidateAction, _validate_candidate

    for name, value in (("budget", budget),
                        ("maximum_cumulative_risk", maximum_cumulative_risk),
                        ("risk_weight", risk_weight), ("discount", discount)):
        if (isinstance(value, bool) or not isinstance(value, (int, float))
                or not math.isfinite(value) or value < 0):
            raise ValueError(f"{name} must be finite and non-negative")
    if maximum_cumulative_risk > 1:
        raise ValueError("maximum_cumulative_risk must be <= 1")
    if not 0 < discount <= 1:
        raise ValueError("discount must be in (0, 1]")
    if isinstance(max_steps, bool) or not isinstance(max_steps, int) or not 1 <= max_steps <= 5:
        raise ValueError("max_steps must be an integer in [1, 5]")
    if (isinstance(minimum_evidence, bool) or not isinstance(minimum_evidence, int)
            or minimum_evidence < 1):
        raise ValueError("minimum_evidence must be a positive integer")
    start = set(initial_state)
    if any(not isinstance(item, str) or not item.strip() for item in start):
        raise ValueError("initial_state must contain non-empty strings")
    items = list(candidates)
    if len(items) > 12:
        raise ValueError("at most 12 transition actions are supported")
    if any(not isinstance(item, TransitionAction) for item in items):
        raise TypeError("candidates must be TransitionAction values")
    by_id = {}
    for item in items:
        if not isinstance(item.candidate, CandidateAction):
            raise TypeError("transition candidate must wrap a CandidateAction")
        _validate_candidate(item.candidate)
        action_id = item.candidate.action_id
        if action_id in by_id:
            raise ValueError("candidate action IDs must be unique")
        by_id[action_id] = item
        for field_name in ("preconditions", "add_effects", "remove_effects"):
            values = getattr(item, field_name)
            if not isinstance(values, frozenset):
                raise TypeError(f"{field_name} must be a frozenset")
            if any(not isinstance(value, str) or not value.strip() for value in values):
                raise ValueError(f"{field_name} must contain non-empty strings")
        if item.add_effects & item.remove_effects:
            raise ValueError("an action cannot add and remove the same state atom")
        if not isinstance(item.depends_on, tuple):
            raise TypeError("depends_on must be a tuple")
        if any(not isinstance(dep, str) or not dep.strip() for dep in item.depends_on):
            raise ValueError("dependencies must be non-empty action IDs")
        if len(item.depends_on) != len(set(item.depends_on)):
            raise ValueError("duplicate action dependency")
    for action_id, item in by_id.items():
        for dep in item.depends_on:
            if dep not in by_id:
                raise ValueError(f"unknown dependency {dep!r} for {action_id!r}")
            if dep == action_id:
                raise ValueError("an action cannot depend on itself")

    visiting: set[str] = set()
    visited: set[str] = set()

    def check_cycle(action_id: str) -> None:
        if action_id in visiting:
            raise ValueError("dependency graph contains a cycle")
        if action_id in visited:
            return
        visiting.add(action_id)
        for dependency in by_id[action_id].depends_on:
            check_cycle(dependency)
        visiting.remove(action_id)
        visited.add(action_id)

    for action_id in by_id:
        check_cycle(action_id)

    eligible = {}
    for action_id, item in by_id.items():
        candidate = item.candidate
        if (candidate.simulation_only and candidate.reversible
                and candidate.evidence_count >= minimum_evidence):
            lower, _ = wilson_interval(
                candidate.predicted_success_probability, candidate.evidence_count
            )
            utility = (candidate.expected_benefit * lower - candidate.cost
                       - risk_weight * candidate.risk)
            if utility > 0:
                eligible[action_id] = utility

    best_score = 0.0
    best_ids: tuple[str, ...] = ()
    best_state = tuple(sorted(start))
    best_cost = 0.0
    best_risk = 0.0

    def visit(state: set[str], chosen: tuple[str, ...], score: float,
              cost: float, risk: float) -> None:
        nonlocal best_score, best_ids, best_state, best_cost, best_risk
        if chosen and (
            score > best_score + 1e-12
            or (math.isclose(score, best_score, abs_tol=1e-12)
                and (not best_ids or chosen < best_ids))
        ):
            best_score = score
            best_ids = chosen
            best_state = tuple(sorted(state))
            best_cost = cost
            best_risk = risk
        if len(chosen) >= max_steps:
            return
        chosen_set = set(chosen)
        for action_id in sorted(eligible):
            if action_id in chosen_set:
                continue
            item = by_id[action_id]
            candidate = item.candidate
            if not set(item.depends_on).issubset(chosen_set):
                continue
            if not item.preconditions.issubset(state):
                continue
            next_cost = cost + candidate.cost
            next_risk = risk + candidate.risk
            if next_cost > budget or next_risk > maximum_cumulative_risk:
                continue
            next_state = (state - set(item.remove_effects)) | set(item.add_effects)
            next_score = score + (discount ** len(chosen)) * eligible[action_id]
            visit(next_state, chosen + (action_id,), next_score, next_cost, next_risk)

    visit(start, (), 0.0, 0.0, 0.0)
    if not best_ids:
        return StateSequenceDecision(
            "abstain", (), tuple(sorted(start)), 0.0, 0.0, 0.0,
            "no dependency-valid state-transition sequence passed all gates",
        )
    return StateSequenceDecision(
        "selected", best_ids, best_state, best_score, best_cost, best_risk,
        "highest discounted conservative utility among dependency-valid transitions",
    )


def run_state_transition_demo() -> dict[str, object]:
    """Deterministic symbolic example; transitions are supplied, not learned."""
    from .bounded_planner import CandidateAction

    actions = (
        TransitionAction(
            CandidateAction("prepare", "demo", "short", 0.9, 100, 4.0, 0.2, 0.01),
            preconditions=frozenset({"tools_missing"}),
            add_effects=frozenset({"tools_ready"}),
        ),
        TransitionAction(
            CandidateAction("inspect", "demo", "short", 0.9, 100, 5.0, 0.2, 0.01),
            preconditions=frozenset({"tools_ready"}),
            add_effects=frozenset({"inspected"}),
            depends_on=("prepare",),
        ),
        TransitionAction(
            CandidateAction("repair", "demo", "short", 0.9, 100, 8.0, 0.2, 0.01),
            preconditions=frozenset({"inspected"}),
            add_effects=frozenset({"safe"}),
            remove_effects=frozenset({"fault"}),
            depends_on=("inspect",),
        ),
    )
    decision = plan_state_transition_sequence(
        actions, initial_state={"tools_missing", "fault"},
        budget=1.0, maximum_cumulative_risk=0.05, max_steps=3,
    )
    return {
        "protocol": "E3.7.3 supplied symbolic state-transition demonstration",
        "decision": asdict(decision),
        "claim_scope": (
            "Preconditions, effects and dependencies are explicitly supplied "
            "synthetic symbols. This is not a learned world model or real-world plan."
        ),
        "promotion_decision": "not promoted; simulation-only planner",
    }


class RecoveryMemoryStore:
    """Durable SQLite store for failed-plan cooldown records in the E0 sandbox."""

    def __init__(self, database: str | Path):
        if not isinstance(database, (str, Path)) or not str(database).strip():
            raise ValueError("database path is required")
        self.database = str(database)
        with sqlite3.connect(self.database, timeout=10.0) as connection:
            connection.execute("PRAGMA journal_mode=WAL")
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS e37_recovery_memory (
                    failed_plan_id TEXT NOT NULL,
                    failure_context TEXT NOT NULL,
                    cooldown_until_episode INTEGER NOT NULL CHECK(cooldown_until_episode >= 0),
                    PRIMARY KEY (failed_plan_id, failure_context)
                )
                """
            )

    def record_failure(
        self,
        failed_plan_id: str,
        failure_context: str,
        *,
        current_episode: int,
        cooldown_episodes: int,
    ) -> RecoveryMemory:
        memory = update_recovery_memory(
            failed_plan_id, failure_context,
            current_episode=current_episode,
            cooldown_episodes=cooldown_episodes,
        )
        with sqlite3.connect(self.database, timeout=10.0) as connection:
            connection.execute("BEGIN IMMEDIATE")
            connection.execute(
                """
                INSERT INTO e37_recovery_memory
                    (failed_plan_id, failure_context, cooldown_until_episode)
                VALUES (?, ?, ?)
                ON CONFLICT(failed_plan_id, failure_context)
                DO UPDATE SET cooldown_until_episode = excluded.cooldown_until_episode
                """,
                (memory.failed_plan_id, memory.failure_context,
                 memory.cooldown_until_episode),
            )
        return memory

    def get(self, failed_plan_id: str, failure_context: str) -> RecoveryMemory | None:
        if not isinstance(failed_plan_id, str) or not failed_plan_id.strip():
            raise ValueError("failed_plan_id is required")
        if not isinstance(failure_context, str) or not failure_context.strip():
            raise ValueError("failure_context is required")
        with sqlite3.connect(self.database, timeout=10.0) as connection:
            row = connection.execute(
                """
                SELECT failed_plan_id, failure_context, cooldown_until_episode
                FROM e37_recovery_memory
                WHERE failed_plan_id = ? AND failure_context = ?
                """,
                (failed_plan_id, failure_context),
            ).fetchone()
        if row is None:
            return None
        return RecoveryMemory(
            row[0], row[1], int(row[2]), True,
            "loaded durable failed-plan cooldown record",
        )

    def assess_retry(
        self,
        *,
        candidate_plan_id: str,
        candidate_context: str,
        current_episode: int,
    ) -> RecoveryDecision:
        memory = self.get(candidate_plan_id, candidate_context)
        if memory is None:
            return RecoveryDecision(
                "no_matching_failure", True,
                "no exact failed plan/context record exists in recovery memory",
            )
        return assess_recovery_retry(
            memory, candidate_plan_id=candidate_plan_id,
            candidate_context=candidate_context, current_episode=current_episode,
        )


def run_recovery_persistence_demo() -> dict[str, object]:
    """Show cooldown survival across SQLite store instances using a temp DB."""
    with tempfile.TemporaryDirectory(prefix="e37-recovery-") as directory:
        database = Path(directory) / "recovery.sqlite3"
        writer = RecoveryMemoryStore(database)
        recorded = writer.record_failure(
            "demo-plan", "synthetic-failure-context",
            current_episode=4, cooldown_episodes=3,
        )
        reader = RecoveryMemoryStore(database)
        loaded = reader.get("demo-plan", "synthetic-failure-context")
        blocked = reader.assess_retry(
            candidate_plan_id="demo-plan",
            candidate_context="synthetic-failure-context",
            current_episode=6,
        )
        expired = reader.assess_retry(
            candidate_plan_id="demo-plan",
            candidate_context="synthetic-failure-context",
            current_episode=7,
        )
        return {
            "protocol": "E3.7.4 SQLite recovery-memory restart demonstration",
            "recorded": asdict(recorded),
            "reloaded": asdict(loaded) if loaded else None,
            "retry_during_cooldown": asdict(blocked),
            "retry_after_cooldown": asdict(expired),
            "claim_scope": "temporary local SQLite database only; no live action execution",
            "promotion_decision": "not promoted; simulation-only recovery",
        }


def run_integrated_adaptive_planning_demo() -> dict[str, object]:
    """Exercise detector -> planner/fallback -> recovery in two synthetic regimes."""
    from .bounded_planner import CandidateAction

    stable_stream = [True, True, True, False] * 25
    shifted_stream = ([True, True, True, False] * 10
                      + [True] * 18 + [False] * 32)
    scenarios = {}
    for name, stream in (("stable", stable_stream), ("shifted", shifted_stream)):
        shift = detect_sequential_rate_shift(
            stream, baseline_probability=0.75,
            minimum_observations=20, delta=0.15, threshold=8.0,
        )
        if shift.status == "detected":
            fallback = choose_learned_safe_fallback(
                [
                    FallbackEvidence("inspect_only", 85, 15, 0.2, 0.01, 1.5),
                    FallbackEvidence("isolate", 90, 10, 0.4, 0.005, 1.0),
                ],
                remaining_budget=1.0, maximum_harm_probability=0.02,
                minimum_trials=20,
            )
            route = {"mode": "learned_safe_fallback", "decision": asdict(fallback)}
        else:
            plan = run_state_transition_demo()
            route = {"mode": "dependency_aware_plan", "decision": plan["decision"]}
        recovery = update_recovery_memory(
            "repair-sequence", "sensor=stale",
            current_episode=4, cooldown_episodes=3,
        )
        retry = assess_recovery_retry(
            recovery, candidate_plan_id="repair-sequence",
            candidate_context="sensor=stale", current_episode=6,
        )
        scenarios[name] = {
            "shift_assessment": asdict(shift),
            "selected_route": route,
            "recovery_guard": {
                "memory": asdict(recovery),
                "retry": asdict(retry),
            },
        }
    return {
        "protocol": "E3.7 integrated synthetic adaptation-planning-recovery loop",
        "scenarios": scenarios,
        "claim_scope": (
            "Synthetic observations, declared fallback evidence and supplied "
            "symbolic transitions only. No action execution or real-world guarantee."
        ),
        "promotion_decision": "not promoted; simulation-only integrated prototype",
    }
