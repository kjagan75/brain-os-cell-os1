"""E3.8 context-aware failure learning and bounded retry recovery.

The learner is updated only after an observed outcome. Failure cooldowns are
scoped to an exact action/context pair; a changed context is not suppressed.
This is a deterministic synthetic policy experiment, not an executor.
"""
from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass
import math
import random

OUTCOMES = ("success", "partial", "failure")
UTILITY = {"success": 3.0, "partial": 1.0, "failure": -2.0}


@dataclass(frozen=True)
class ContextForecast:
    action: str
    context: tuple[str, ...]
    probabilities: tuple[tuple[str, float], ...]
    expected_utility: float
    observations: int


class ContextualOutcomeMemory:
    """Dirichlet-smoothed rolling outcome estimates by action and exact context."""
    def __init__(self, *, window_size: int = 40, prior: float = 1.0):
        if isinstance(window_size, bool) or not isinstance(window_size, int) or window_size < 1:
            raise ValueError("window_size must be a positive integer")
        if isinstance(prior, bool) or not isinstance(prior, (int, float)) or not math.isfinite(prior) or prior <= 0:
            raise ValueError("prior must be finite and positive")
        self.window_size = window_size
        self.prior = float(prior)
        self._history = defaultdict(lambda: deque(maxlen=self.window_size))

    @staticmethod
    def _key(action: str, context: tuple[str, ...]):
        if not isinstance(action, str) or not action.strip():
            raise ValueError("action must be a non-empty string")
        if not isinstance(context, tuple) or any(not isinstance(x, str) or not x.strip() for x in context):
            raise ValueError("context must be a tuple of non-empty strings")
        if len(context) != len(set(context)):
            raise ValueError("context facts must be unique")
        return action, tuple(sorted(context))

    def observe(self, action: str, context: tuple[str, ...], outcome: str) -> None:
        key = self._key(action, context)
        if outcome not in OUTCOMES:
            raise ValueError("outcome must be success, partial or failure")
        self._history[key].append(outcome)

    def forecast(self, action: str, context: tuple[str, ...]) -> ContextForecast:
        key = self._key(action, context)
        history = self._history[key]
        counts = {outcome: history.count(outcome) for outcome in OUTCOMES}
        denominator = len(history) + self.prior * len(OUTCOMES)
        probabilities = tuple((outcome, (counts[outcome] + self.prior) / denominator)
                              for outcome in OUTCOMES)
        expected = sum(p * UTILITY[o] for o, p in probabilities)
        return ContextForecast(action, key[1], probabilities, expected, len(history))

    def choose(self, actions: tuple[str, ...], context: tuple[str, ...]) -> tuple[str, tuple[ContextForecast, ...]]:
        if not actions or len(actions) != len(set(actions)):
            raise ValueError("actions must be non-empty and unique")
        forecasts = tuple(self.forecast(action, context) for action in sorted(actions))
        selected = max(forecasts, key=lambda x: (x.expected_utility, x.action))
        return selected.action, forecasts


class FailureCooldownMemory:
    """Suppress a just-failed action only in the same exact context for a bounded period."""
    def __init__(self, *, cooldown_episodes: int = 4):
        if isinstance(cooldown_episodes, bool) or not isinstance(cooldown_episodes, int) or cooldown_episodes < 1:
            raise ValueError("cooldown_episodes must be a positive integer")
        self.cooldown_episodes = cooldown_episodes
        self._blocked_until = {}

    def record(self, action: str, context: tuple[str, ...], outcome: str, episode: int) -> None:
        key = ContextualOutcomeMemory._key(action, context)
        if isinstance(episode, bool) or not isinstance(episode, int) or episode < 0:
            raise ValueError("episode must be a non-negative integer")
        if outcome not in OUTCOMES:
            raise ValueError("unknown outcome")
        if outcome == "failure":
            self._blocked_until[key] = episode + self.cooldown_episodes + 1
        elif outcome == "success":
            self._blocked_until.pop(key, None)

    def allowed(self, action: str, context: tuple[str, ...], episode: int) -> bool:
        key = ContextualOutcomeMemory._key(action, context)
        if isinstance(episode, bool) or not isinstance(episode, int) or episode < 0:
            raise ValueError("episode must be a non-negative integer")
        until = self._blocked_until.get(key)
        if until is None:
            return True
        if episode >= until:
            self._blocked_until.pop(key, None)
            return True
        return False


def _sample(rng: random.Random, rates: tuple[float, float, float]) -> str:
    draw = rng.random()
    if draw < rates[0]:
        return "success"
    if draw < rates[0] + rates[1]:
        return "partial"
    return "failure"


def _paired_bootstrap(differences: list[float], *, seed: int, resamples: int = 4000):
    rng = random.Random(seed)
    means = sorted(sum(rng.choice(differences) for _ in differences) / len(differences)
                   for _ in range(resamples))
    return {
        "mean_difference": sum(differences) / len(differences),
        "bootstrap_95_percentile_interval": [
            means[int((len(means)-1)*0.025)], means[int((len(means)-1)*0.975)]
        ],
        "paired_seed_count": len(differences),
        "resamples": resamples,
    }


def run_contextual_failure_recovery_experiment(
    *, seed_count: int = 120, episodes: int = 100, cooldown_episodes: int = 4,
):
    if isinstance(seed_count, bool) or not isinstance(seed_count, int) or seed_count < 20:
        raise ValueError("seed_count must be an integer >= 20")
    if isinstance(episodes, bool) or not isinstance(episodes, int) or episodes < 30:
        raise ValueError("episodes must be an integer >= 30")
    if isinstance(cooldown_episodes, bool) or not isinstance(cooldown_episodes, int) or cooldown_episodes < 1:
        raise ValueError("cooldown_episodes must be a positive integer")

    context = ("environment:degraded", "task:restore_service")
    rates = {
        "repair": (0.28, 0.22, 0.50),
        "inspect": (0.66, 0.28, 0.06),
    }
    adaptive_scores, fixed_scores = [], []
    action_counts = {"repair": 0, "inspect": 0}
    suppressed = 0
    no_op_episodes = 0
    for seed in range(seed_count):
        base = 20400000 + seed
        model = ContextualOutcomeMemory(window_size=40)
        cooldown = FailureCooldownMemory(cooldown_episodes=cooldown_episodes)
        adaptive_rng = random.Random(base + 100000)
        fixed_rng = random.Random(base + 200000)
        adaptive_total = fixed_total = 0.0
        for episode in range(episodes):
            available = tuple(action for action in ("repair", "inspect")
                              if cooldown.allowed(action, context, episode))
            if len(available) < 2:
                suppressed += 1
            if not available:
                # Fail closed when every candidate is cooling down.
                no_op_episodes += 1
                adaptive_total += 0.0
            else:
                chosen, _ = model.choose(available, context)
                outcome = _sample(adaptive_rng, rates[chosen])
                adaptive_total += UTILITY[outcome]
                action_counts[chosen] += 1
                # The model and recovery memory are updated strictly after observing
                # the selected action's actual outcome.
                model.observe(chosen, context, outcome)
                cooldown.record(chosen, context, outcome, episode)

            fixed_outcome = _sample(fixed_rng, rates["repair"])
            fixed_total += UTILITY[fixed_outcome]
        adaptive_scores.append(adaptive_total / episodes)
        fixed_scores.append(fixed_total / episodes)
    differences = [a - f for a, f in zip(adaptive_scores, fixed_scores)]
    return {
        "protocol": "E3.8 contextual failure learning and cooldown recovery",
        "independent_seeds": seed_count,
        "episodes_per_seed": episodes,
        "context": list(context),
        "outcome_rates": {k: list(v) for k, v in rates.items()},
        "cooldown_episodes": cooldown_episodes,
        "mean_utility": {
            "contextual_adaptive_recovery": sum(adaptive_scores) / seed_count,
            "fixed_repair_retry": sum(fixed_scores) / seed_count,
        },
        "adaptive_minus_fixed": _paired_bootstrap(differences, seed=20409999),
        "adaptive_action_counts": action_counts,
        "action_suppressions_during_cooldown": suppressed,
        "no_op_episodes_when_all_actions_cooling": no_op_episodes,
        "update_rule": "predict then observe; update only after selected action outcome",
        "claim_scope": ("Synthetic exact-context action outcome learning with bounded suppression after failure. "
                        "A changed context remains eligible. No causal diagnosis, durable memory, live execution "
                        "or real-world safety claim."),
        "promotion_decision": "not promoted; synthetic failure-recovery experiment",
    }
