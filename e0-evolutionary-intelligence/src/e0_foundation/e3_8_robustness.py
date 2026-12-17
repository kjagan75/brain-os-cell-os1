"""E3.8 stochastic outcome learning with prequential adaptation.

Only observed categorical outcomes update the rolling model. Predictions are
made before each outcome is sampled. This module is simulation-only.
"""
from __future__ import annotations
from collections import defaultdict, deque
from dataclasses import dataclass
import math
import random

OUTCOMES = ("success", "partial", "failure")
UTILITY = {"success": 3.0, "partial": 1.0, "failure": -2.0}

@dataclass(frozen=True)
class OutcomeForecast:
    action: str
    probabilities: tuple[tuple[str, float], ...]
    expected_utility: float
    observations: int

class RollingOutcomeModel:
    """Dirichlet-smoothed categorical model with bounded recent memory."""
    def __init__(self, *, window_size: int = 40, prior: float = 1.0):
        if isinstance(window_size, bool) or not isinstance(window_size, int) or window_size < 1:
            raise ValueError("window_size must be a positive integer")
        if isinstance(prior, bool) or not isinstance(prior, (int, float)) or not math.isfinite(prior) or prior <= 0:
            raise ValueError("prior must be finite and positive")
        self.window_size = window_size
        self.prior = float(prior)
        self._history = defaultdict(lambda: deque(maxlen=self.window_size))

    def observe(self, action: str, outcome: str) -> None:
        if not isinstance(action, str) or not action.strip():
            raise ValueError("action must be a non-empty string")
        if outcome not in OUTCOMES:
            raise ValueError("outcome must be success, partial or failure")
        self._history[action].append(outcome)

    def forecast(self, action: str) -> OutcomeForecast:
        if not isinstance(action, str) or not action.strip():
            raise ValueError("action must be a non-empty string")
        history = self._history[action]
        counts = {outcome: history.count(outcome) for outcome in OUTCOMES}
        denominator = len(history) + self.prior * len(OUTCOMES)
        probabilities = tuple((outcome, (counts[outcome] + self.prior) / denominator)
                              for outcome in OUTCOMES)
        expected = sum(probability * UTILITY[outcome] for outcome, probability in probabilities)
        return OutcomeForecast(action, probabilities, expected, len(history))

    def choose(self, actions: tuple[str, ...]) -> tuple[str, tuple[OutcomeForecast, ...]]:
        if not actions or len(actions) != len(set(actions)) or any(not isinstance(x, str) or not x.strip() for x in actions):
            raise ValueError("actions must be unique non-empty strings")
        forecasts = tuple(self.forecast(action) for action in sorted(actions))
        selected = max(forecasts, key=lambda item: (item.expected_utility, item.action))
        return selected.action, forecasts

def _sample_outcome(rng: random.Random, rates: tuple[float, float, float]) -> str:
    draw = rng.random()
    if draw < rates[0]:
        return "success"
    if draw < rates[0] + rates[1]:
        return "partial"
    return "failure"

def _bootstrap(differences: list[float], *, seed: int, resamples: int = 4000):
    ordered = sorted(differences)
    rng = random.Random(seed)
    means = sorted(sum(rng.choice(differences) for _ in differences) / len(differences)
                   for _ in range(resamples))
    def percentile(p):
        return means[min(len(means)-1, int((len(means)-1) * p))]
    return {"mean_difference": sum(differences) / len(differences),
            "bootstrap_95_percentile_interval": [percentile(0.025), percentile(0.975)],
            "paired_seed_count": len(differences), "resamples": resamples}

def run_stochastic_outcome_adaptation(
    *, seed_count: int = 120, warmup_per_action: int = 30,
    evaluation_episodes: int = 120, window_size: int = 40,
):
    """Compare online categorical adaptation with a fixed repair policy."""
    if isinstance(seed_count, bool) or not isinstance(seed_count, int) or seed_count < 20:
        raise ValueError("seed_count must be an integer >= 20")
    if isinstance(warmup_per_action, bool) or not isinstance(warmup_per_action, int) or warmup_per_action < 10:
        raise ValueError("warmup_per_action must be an integer >= 10")
    if isinstance(evaluation_episodes, bool) or not isinstance(evaluation_episodes, int) or evaluation_episodes < 40:
        raise ValueError("evaluation_episodes must be an integer >= 40")
    if isinstance(window_size, bool) or not isinstance(window_size, int) or window_size < 5:
        raise ValueError("window_size must be an integer >= 5")

    stable = {"repair": (0.78, 0.12, 0.10), "inspect": (0.65, 0.30, 0.05)}
    shifted = {"repair": (0.28, 0.22, 0.50), "inspect": (0.65, 0.30, 0.05)}
    regimes = {
        "stable": ("stable", None),
        "abrupt_shift": ("abrupt", evaluation_episodes // 3),
        "gradual_drift": ("gradual", 0),
        "unseen_context": ("unseen", None),
    }
    output = {}
    for regime_index, (regime, (kind, change_at)) in enumerate(regimes.items()):
        adaptive_scores, fixed_scores = [], []
        selected_counts = {"repair": 0, "inspect": 0}
        post_shift_inspect = []
        for seed in range(seed_count):
            base = 20261219 + regime_index * 100000 + seed
            train_rng = random.Random(base)
            model = RollingOutcomeModel(window_size=window_size)
            for action in ("repair", "inspect"):
                for _ in range(warmup_per_action):
                    model.observe(action, _sample_outcome(train_rng, stable[action]))

            adaptive_rng = random.Random(base + 1_000_000)
            fixed_rng = random.Random(base + 2_000_000)
            adaptive_total = fixed_total = 0.0
            inspect_after_change = []
            for episode in range(evaluation_episodes):
                if kind == "stable":
                    rates = stable
                elif kind == "abrupt":
                    rates = stable if episode < change_at else shifted
                elif kind == "gradual":
                    fraction = episode / max(1, evaluation_episodes - 1)
                    rates = {
                        "repair": tuple(stable["repair"][i] * (1-fraction) + shifted["repair"][i] * fraction for i in range(3)),
                        "inspect": stable["inspect"],
                    }
                else:
                    # An unseen task context changes the repair outcome distribution.
                    rates = {"repair": (0.25, 0.25, 0.50), "inspect": (0.62, 0.28, 0.10)}

                chosen, _forecasts = model.choose(("repair", "inspect"))
                selected_counts[chosen] += 1
                adaptive_outcome = _sample_outcome(adaptive_rng, rates[chosen])
                adaptive_total += UTILITY[adaptive_outcome]
                model.observe(chosen, adaptive_outcome)

                fixed_outcome = _sample_outcome(fixed_rng, rates["repair"])
                fixed_total += UTILITY[fixed_outcome]
                if kind in ("abrupt", "gradual") and episode >= (change_at or 0):
                    inspect_after_change.append(chosen == "inspect")
            adaptive_scores.append(adaptive_total / evaluation_episodes)
            fixed_scores.append(fixed_total / evaluation_episodes)
            if inspect_after_change:
                post_shift_inspect.append(sum(inspect_after_change) / len(inspect_after_change))

        differences = [a - f for a, f in zip(adaptive_scores, fixed_scores)]
        output[regime] = {
            "independent_seeds": seed_count,
            "warmup_observations_per_action": warmup_per_action,
            "evaluation_episodes_per_seed": evaluation_episodes,
            "mean_utility": {
                "adaptive": sum(adaptive_scores) / seed_count,
                "fixed_repair": sum(fixed_scores) / seed_count,
            },
            "adaptive_minus_fixed": _bootstrap(differences, seed=20261220 + regime_index),
            "adaptive_action_selection_counts": dict(selected_counts),
            "mean_inspect_selection_fraction_after_change": (
                sum(post_shift_inspect) / len(post_shift_inspect) if post_shift_inspect else None
            ),
        }
    return {
        "protocol": "E3.8 prequential stochastic outcome adaptation",
        "regimes": output,
        "outcomes": list(OUTCOMES),
        "utility": dict(UTILITY),
        "model": {"type": "Dirichlet-smoothed categorical frequencies", "memory": "rolling window",
                  "window_size": window_size, "update_rule": "observe only after action outcome"},
        "claim_scope": ("Synthetic categorical action outcomes with success, partial and failure. "
                        "Predictions precede each outcome; online updates use only selected-action observations. "
                        "No live execution, causal effect discovery, or real-world safety claim."),
        "promotion_decision": "not promoted; synthetic stochastic adaptation experiment",
    }
