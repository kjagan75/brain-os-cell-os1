"""Leakage-safe synthetic task-selection experiments for E0.

This is a controlled simulator, not a live general-purpose learning policy.
"""
from __future__ import annotations

from dataclasses import dataclass
import math
import random


@dataclass(frozen=True)
class LearningTask:
    name: str
    initial_success: float
    learning_rate: float
    ceiling: float = 0.95

    def __post_init__(self) -> None:
        if not self.name.strip():
            raise ValueError("task name is required")
        if not 0.0 <= self.initial_success <= 1.0:
            raise ValueError("initial_success must be between 0 and 1")
        if not 0.0 <= self.learning_rate <= 1.0:
            raise ValueError("learning_rate must be between 0 and 1")
        if not 0.0 < self.ceiling <= 1.0:
            raise ValueError("ceiling must be in (0, 1]")
        if self.initial_success > self.ceiling:
            raise ValueError("initial_success cannot exceed ceiling")


DEFAULT_LEARNING_TASKS = (
    LearningTask("symbol_recall", 0.48, 0.055),
    LearningTask("relational_inference", 0.30, 0.085),
    LearningTask("compositional_planning", 0.18, 0.11),
)


def _success_probability(task: LearningTask, practice_count: int) -> float:
    return min(task.ceiling, task.initial_success + task.learning_rate * math.sqrt(practice_count))


def run_task_selection_episode(
    *, seed: int, policy: str, training_steps: int = 60,
    held_out_trials_per_task: int = 32, tasks: tuple[LearningTask, ...] = DEFAULT_LEARNING_TASKS,
    warmup_per_task: int = 4, exploration_weight: float = 0.12,
) -> dict[str, object]:
    """Train with one policy, then freeze selection and evaluate each task separately."""
    if not isinstance(seed, int) or isinstance(seed, bool) or seed < 0:
        raise ValueError("seed must be a non-negative integer")
    if policy not in {"random", "round_robin", "learning_progress"}:
        raise ValueError("unknown task-selection policy")
    if training_steps < 1 or held_out_trials_per_task < 1 or warmup_per_task < 2:
        raise ValueError("training/held-out counts must be positive and warmup must be >= 2")
    if not tasks or len({task.name for task in tasks}) != len(tasks):
        raise ValueError("tasks must be non-empty with unique names")
    if not 0.0 <= exploration_weight <= 1.0:
        raise ValueError("exploration_weight must be between 0 and 1")

    rng = random.Random(seed)
    histories: dict[str, list[bool]] = {task.name: [] for task in tasks}
    task_by_name = {task.name: task for task in tasks}
    selections = {task.name: 0 for task in tasks}

    for step in range(training_steps):
        if policy == "random":
            selected = rng.choice(tasks).name
        elif policy == "round_robin":
            selected = tasks[step % len(tasks)].name
        else:
            under_sampled = [task.name for task in tasks
                             if len(histories[task.name]) < warmup_per_task]
            if under_sampled:
                selected = under_sampled[0]
            else:
                total = step + 1
                scores = {}
                for task in tasks:
                    outcomes = histories[task.name]
                    if len(outcomes) >= 2 * warmup_per_task:
                        recent = outcomes[-warmup_per_task:]
                        previous = outcomes[-2 * warmup_per_task:-warmup_per_task]
                        progress = (sum(recent) / len(recent)) - (sum(previous) / len(previous))
                    else:
                        progress = 0.0
                    uncertainty_bonus = exploration_weight * math.sqrt(
                        math.log(total + 1) / (len(outcomes) + 1)
                    )
                    scores[task.name] = progress + uncertainty_bonus
                best = max(scores.values())
                tied = [name for name, score in scores.items()
                        if math.isclose(score, best, rel_tol=1e-12, abs_tol=1e-12)]
                selected = rng.choice(tied)

        task = task_by_name[selected]
        practice = len(histories[selected])
        outcome = rng.random() < _success_probability(task, practice)
        histories[selected].append(outcome)
        selections[selected] += 1

    # Held-out evaluation is conducted only after the training policy is frozen.
    # Held-out labels never influence task choice or the reported training history.
    held_out: dict[str, dict[str, float | int]] = {}
    total_successes = 0
    total_trials = 0
    for task in tasks:
        practice = len(histories[task.name])
        probability = _success_probability(task, practice)
        outcomes = [rng.random() < probability for _ in range(held_out_trials_per_task)]
        successes = sum(outcomes)
        total_successes += successes
        total_trials += len(outcomes)
        held_out[task.name] = {
            "training_practice": practice,
            "held_out_trials": len(outcomes),
            "held_out_successes": successes,
            "held_out_success_rate": successes / len(outcomes),
            "frozen_success_probability": probability,
        }

    return {
        "policy": policy,
        "seed": seed,
        "training_steps": training_steps,
        "held_out_trials": total_trials,
        "held_out_successes": total_successes,
        "held_out_success_rate": total_successes / total_trials,
        "selection_counts": selections,
        "per_task": held_out,
        "evaluation": "held_out_labels_not_used_for_selection; policy_frozen_before_evaluation",
    }


def run_task_selection_benchmark(seed_count: int = 24, training_steps: int = 60) -> dict[str, object]:
    """Compare adaptive learning-progress selection with random and round-robin controls."""
    if seed_count < 2:
        raise ValueError("seed_count must be at least 2")
    policies = ("random", "round_robin", "learning_progress")
    episodes = {
        policy: [run_task_selection_episode(seed=seed, policy=policy,
                    training_steps=training_steps) for seed in range(seed_count)]
        for policy in policies
    }
    summary = {}
    for policy, runs in episodes.items():
        summary[policy] = {
            "independent_seeds": seed_count,
            "training_steps_per_seed": training_steps,
            "mean_held_out_success_rate": sum(
                float(run["held_out_success_rate"]) for run in runs
            ) / seed_count,
            "mean_selection_counts": {
                name: sum(int(run["selection_counts"][name]) for run in runs) / seed_count
                for name in runs[0]["selection_counts"]
            },
            "seed_results": runs,
        }
    comparisons = {}
    for baseline in ("random", "round_robin"):
        differences = [
            float(adaptive["held_out_success_rate"]) - float(control["held_out_success_rate"])
            for adaptive, control in zip(episodes["learning_progress"], episodes[baseline])
        ]
        mean = sum(differences) / len(differences)
        # Deterministic paired-seed percentile bootstrap, with seeds as the resampling unit.
        boot_rng = random.Random(20261216 + (0 if baseline == "random" else 1))
        bootstrap_means = sorted(
            sum(boot_rng.choice(differences) for _ in differences) / len(differences)
            for _ in range(10_000)
        )
        def percentile(p: float) -> float:
            position = (len(bootstrap_means) - 1) * p
            low = int(position)
            high = min(low + 1, len(bootstrap_means) - 1)
            frac = position - low
            return bootstrap_means[low] * (1 - frac) + bootstrap_means[high] * frac
        comparisons[f"learning_progress_minus_{baseline}"] = {
            "paired_seed_count": seed_count,
            "mean_difference": mean,
            "bootstrap_95_percentile_interval": [percentile(0.025), percentile(0.975)],
            "resamples": 10_000,
        }
    return {
        "design": "synthetic_curriculum_with_practice_dependent_success_probability",
        "policies": summary,
        "paired_seed_comparisons": comparisons,
        "promotion_decision": "not_evaluated; synthetic task-selection experiment only",
        "limitations": [
            "stipulated synthetic learning curves; no real learner is updated",
            "the adaptive policy uses a short-window empirical progress heuristic",
            "held-out evaluation measures within-task practice, not transfer to unseen tasks",
            "24 seeds are exploratory and do not establish policy superiority",
        ],
    }
