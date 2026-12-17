"""E3.8 stateful stochastic execution with partial effects and common-mode shocks.

A simulation-only transition model. It separates action outcome probabilities
from state effects and models a shared episode-level shock that can correlate
failures across actions in the same failure domain.
"""
from __future__ import annotations

from dataclasses import dataclass
import math
import random
from typing import Iterable


@dataclass(frozen=True, order=True)
class Action:
    action_id: str
    requires: frozenset[str]
    depends_on: tuple[str, ...]
    success_effects: frozenset[str]
    partial_effects: frozenset[str]
    failure_domain: str
    success_probability: float
    partial_probability: float
    failure_probability: float
    shock_failure_probability: float

    def __post_init__(self):
        if not isinstance(self.action_id, str) or not self.action_id.strip():
            raise ValueError("action_id must be non-empty")
        if not isinstance(self.failure_domain, str) or not self.failure_domain.strip():
            raise ValueError("failure_domain must be non-empty")
        if not isinstance(self.requires, frozenset) or not isinstance(self.success_effects, frozenset) or not isinstance(self.partial_effects, frozenset):
            raise ValueError("requires and effects must be frozensets")
        for facts in (self.requires, self.success_effects, self.partial_effects):
            if any(not isinstance(fact, str) or not fact.strip() for fact in facts):
                raise ValueError("state facts must be non-empty strings")
        if (not isinstance(self.depends_on, tuple)
                or any(not isinstance(dep, str) or not dep.strip() for dep in self.depends_on)
                or len(self.depends_on) != len(set(self.depends_on))):
            raise ValueError("depends_on must be a tuple of unique non-empty action IDs")
        probabilities = (self.success_probability, self.partial_probability, self.failure_probability, self.shock_failure_probability)
        if any(isinstance(p, bool) or not isinstance(p, (int, float)) or not math.isfinite(p) or p < 0 or p > 1 for p in probabilities):
            raise ValueError("probabilities must be finite values in [0, 1]")
        if not math.isclose(self.success_probability + self.partial_probability + self.failure_probability, 1.0, abs_tol=1e-9):
            raise ValueError("base outcome probabilities must sum to 1")


@dataclass(frozen=True)
class ActionExecution:
    action_id: str
    status: str
    applied_effects: tuple[str, ...]
    state_before: tuple[str, ...]
    state_after: tuple[str, ...]
    reason: str | None = None


@dataclass(frozen=True)
class EpisodeResult:
    final_state: tuple[str, ...]
    executions: tuple[ActionExecution, ...]
    common_shock_active: bool
    completed: bool


def validate_plan(actions: Iterable[Action], plan: tuple[str, ...]) -> dict[str, Action]:
    by_id = {}
    for action in actions:
        if not isinstance(action, Action):
            raise ValueError("actions must contain Action values")
        if action.action_id in by_id:
            raise ValueError("action IDs must be unique")
        by_id[action.action_id] = action
    if (not isinstance(plan, tuple) or not plan
            or any(not isinstance(action_id, str) or not action_id.strip() for action_id in plan)
            or len(plan) != len(set(plan))):
        raise ValueError("plan must contain unique non-empty action IDs")
    if any(action_id not in by_id for action_id in plan):
        raise ValueError("plan references an unknown action")
    # Check graph validity before plan order so cycles receive an explicit rejection.
    visiting, visited = set(), set()
    def visit(node):
        if node in visiting:
            raise ValueError("action dependency graph contains a cycle")
        if node in visited:
            return
        visiting.add(node)
        for dependency in by_id[node].depends_on:
            if dependency not in by_id:
                raise ValueError("action references an unknown dependency")
            visit(dependency)
        visiting.remove(node)
        visited.add(node)
    for node in by_id:
        visit(node)
    completed = set()
    for action_id in plan:
        action = by_id[action_id]
        if any(dependency not in completed for dependency in action.depends_on):
            raise ValueError("plan violates action dependency order")
        completed.add(action_id)
    return by_id


def execute_episode(
    actions: Iterable[Action],
    plan: tuple[str, ...],
    *,
    initial_state: frozenset[str],
    shock_probability: float,
    seed: int,
    shock_domain: str | None = None,
) -> EpisodeResult:
    if not isinstance(initial_state, frozenset) or any(not isinstance(x, str) or not x.strip() for x in initial_state):
        raise ValueError("initial_state must be a frozenset of non-empty facts")
    if isinstance(shock_probability, bool) or not isinstance(shock_probability, (int, float)) or not math.isfinite(shock_probability) or not 0 <= shock_probability <= 1:
        raise ValueError("shock_probability must be in [0, 1]")
    if isinstance(seed, bool) or not isinstance(seed, int):
        raise ValueError("seed must be an integer")
    if shock_domain is not None and (not isinstance(shock_domain, str) or not shock_domain.strip()):
        raise ValueError("shock_domain must be None or a non-empty string")
    by_id = validate_plan(actions, plan)
    rng = random.Random(seed)
    shock = rng.random() < shock_probability
    state = set(initial_state)
    executed = set()
    records = []
    for action_id in plan:
        action = by_id[action_id]
        before = tuple(sorted(state))
        if not set(action.depends_on).issubset(executed):
            records.append(ActionExecution(action_id, "blocked", (), before, before, "dependency_not_completed"))
            break
        if not action.requires.issubset(state):
            records.append(ActionExecution(action_id, "blocked", (), before, before, "precondition_not_met"))
            break
        draw = rng.random()
        if shock and (shock_domain is None or action.failure_domain == shock_domain) and rng.random() < action.shock_failure_probability:
            outcome = "failure"
        elif draw < action.success_probability:
            outcome = "success"
        elif draw < action.success_probability + action.partial_probability:
            outcome = "partial"
        else:
            outcome = "failure"
        effects = action.success_effects if outcome == "success" else action.partial_effects if outcome == "partial" else frozenset()
        state.update(effects)
        records.append(ActionExecution(action_id, outcome, tuple(sorted(effects)), before, tuple(sorted(state))))
        executed.add(action_id)
        if outcome == "failure":
            break
    completed = bool(records) and all(record.status == "success" for record in records) and len(records) == len(plan)
    return EpisodeResult(tuple(sorted(state)), tuple(records), shock, completed)


def _correlation(pairs: list[tuple[int, int]]) -> float | None:
    if len(pairs) < 2:
        return None
    xs = [x for x, _ in pairs]
    ys = [y for _, y in pairs]
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    vx = sum((x - mx) ** 2 for x in xs)
    vy = sum((y - my) ** 2 for y in ys)
    if vx == 0 or vy == 0:
        return None
    return sum((x - mx) * (y - my) for x, y in pairs) / math.sqrt(vx * vy)


def run_correlated_partial_execution_experiment(*, seed_count: int = 500, shock_probability: float = 0.20):
    if isinstance(seed_count, bool) or not isinstance(seed_count, int) or seed_count < 50:
        raise ValueError("seed_count must be an integer >= 50")
    if isinstance(shock_probability, bool) or not isinstance(shock_probability, (int, float)) or not math.isfinite(shock_probability) or not 0 <= shock_probability <= 1:
        raise ValueError("shock_probability must be in [0, 1]")
    actions = (
        Action("prepare", frozenset({"ready"}), (), frozenset({"prepared", "checked"}),
               frozenset({"prepared"}), "shared_power", .82, .10, .08, .72),
        Action("repair", frozenset({"prepared"}), ("prepare",), frozenset({"repaired"}),
               frozenset({"repair_started"}), "shared_power", .78, .12, .10, .78),
        Action("verify", frozenset({"repaired"}), ("repair",), frozenset({"verified"}),
               frozenset({"verification_pending"}), "shared_power", .88, .07, .05, .70),
    )
    plan = ("prepare", "repair", "verify")
    results = []
    for correlated in (False, True):
        all_records = []
        completed = partial_episodes = blocked_episodes = shock_failures = 0
        pairwise_failures = []
        for seed in range(seed_count):
            episode = execute_episode(
                actions, plan, initial_state=frozenset({"ready"}),
                shock_probability=shock_probability if correlated else 0.0,
                seed=20261230 + seed,
                shock_domain="shared_power",
                shock_domain="shared_power",
            )
            all_records.append(episode)
            completed += int(episode.completed)
            partial_episodes += int(any(x.status == "partial" for x in episode.executions))
            blocked_episodes += int(any(x.status == "blocked" for x in episode.executions))
            shock_failures += int(episode.common_shock_active and any(x.status == "failure" for x in episode.executions))
            # Separate diagnostic probes keep both failure observations available
            # even when the dependent plan correctly stops after an earlier failure.
            # Both probes share only the episode-level latent shock.
            probe_rng = random.Random(20300000 + seed)
            probe_failures = []
            for base_failure, shock_failure in ((.08, .72), (.10, .78)):
                failed = (probe_rng.random() < shock_failure) if episode.common_shock_active else (probe_rng.random() < base_failure)
                probe_failures.append(int(failed))
            pairwise_failures.append((probe_failures[0], probe_failures[1]))
        executed = sum(len(x.executions) for x in all_records)
        status_counts = {status: sum(record.status == status for episode in all_records for record in episode.executions)
                         for status in ("success", "partial", "failure", "blocked")}
        results.append({
            "regime": "shared_common_mode_shock" if correlated else "independent_action_outcomes",
            "episodes": seed_count,
            "completed_plan_fraction": completed / seed_count,
            "episodes_with_partial_execution_fraction": partial_episodes / seed_count,
            "episodes_with_blocked_downstream_action_fraction": blocked_episodes / seed_count,
            "action_outcome_counts": status_counts,
            "executed_action_count": executed,
            "shared_shock_probe_failure_correlation": _correlation(pairwise_failures),
            "paired_probe_observation_count": len(pairwise_failures),
            "episodes_with_shock_and_plan_failure": shock_failures,
        })
    return {
        "protocol": "E3.8 stateful partial execution and common-mode failure simulation",
        "seed_count": seed_count,
        "shock_probability": shock_probability,
        "action_plan": list(plan),
        "regimes": results,
        "claim_scope": ("Simulation of ordered preconditions/dependencies, distinct success/partial/failure effects, "
                        "and a shared episode-level failure shock. The dependent plan stops after failure; "
                        "separate paired diagnostic probes share the episode shock to estimate dependence without "
                        "treating blocked actions as observed outcomes. No real-world reliability or safety guarantee."),
        "promotion_decision": "not promoted; synthetic transition robustness experiment",
    }
