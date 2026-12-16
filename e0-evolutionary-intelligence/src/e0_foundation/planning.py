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
    utility_weight: float = 1.0
    action_cost: float = 1.0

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
        if not math.isfinite(self.utility_weight) or self.utility_weight <= 0.0:
            raise ValueError("utility_weight must be finite and positive")
        if not math.isfinite(self.action_cost) or self.action_cost <= 0.0:
            raise ValueError("action_cost must be finite and positive")


DEFAULT_LEARNING_TASKS = (
    LearningTask("symbol_recall", 0.48, 0.055),
    LearningTask("relational_inference", 0.30, 0.085),
    LearningTask("compositional_planning", 0.18, 0.11),
)



def _digamma(value: float) -> float:
    """Digamma approximation for positive values using recurrence and asymptotics."""
    if value <= 0.0:
        raise ValueError("digamma input must be positive")
    result = 0.0
    while value < 8.0:
        result -= 1.0 / value
        value += 1.0
    inverse = 1.0 / value
    inverse2 = inverse * inverse
    return result + math.log(value) - 0.5 * inverse - inverse2 * (
        1.0 / 12.0 - inverse2 * (1.0 / 120.0 - inverse2 / 252.0)
    )


def _beta_bernoulli_information_gain(successes: int, failures: int) -> float:
    """Mutual information between a Beta-distributed success rate and one Bernoulli result."""
    if successes < 0 or failures < 0:
        raise ValueError("successes and failures must be non-negative")
    alpha = successes + 1.0
    beta = failures + 1.0
    total = alpha + beta
    mean = alpha / total

    def binary_entropy(probability: float) -> float:
        if probability <= 0.0 or probability >= 1.0:
            return 0.0
        return -probability * math.log(probability) - (1.0 - probability) * math.log(1.0 - probability)

    expected_conditional_entropy = -(
        mean * (_digamma(alpha + 1.0) - _digamma(total + 1.0))
        + (1.0 - mean) * (_digamma(beta + 1.0) - _digamma(total + 1.0))
    )
    return max(0.0, binary_entropy(mean) - expected_conditional_entropy)


def _success_probability(task: LearningTask, practice_count: int) -> float:
    return min(task.ceiling, task.initial_success + task.learning_rate * math.sqrt(practice_count))


def run_task_selection_episode(
    *, seed: int, policy: str, training_steps: int = 60,
    held_out_trials_per_task: int = 32, tasks: tuple[LearningTask, ...] = DEFAULT_LEARNING_TASKS,
    warmup_per_task: int = 4, exploration_weight: float = 0.12,
    feedback_noise: float = 0.0, evaluation_shift: float = 0.0,
) -> dict[str, object]:
    """Train with one policy, then freeze selection and evaluate each task separately."""
    if not isinstance(seed, int) or isinstance(seed, bool) or seed < 0:
        raise ValueError("seed must be a non-negative integer")
    if policy not in {"random", "round_robin", "learning_progress", "posterior_progress", "information_gain", "utility_information_gain"}:
        raise ValueError("unknown task-selection policy")
    if training_steps < 1 or held_out_trials_per_task < 1 or warmup_per_task < 2:
        raise ValueError("training/held-out counts must be positive and warmup must be >= 2")
    if not tasks or len({task.name for task in tasks}) != len(tasks):
        raise ValueError("tasks must be non-empty with unique names")
    if not 0.0 <= exploration_weight <= 1.0:
        raise ValueError("exploration_weight must be between 0 and 1")
    if not 0.0 <= feedback_noise <= 0.5:
        raise ValueError("feedback_noise must be between 0 and 0.5")
    if not -0.5 <= evaluation_shift <= 0.5:
        raise ValueError("evaluation_shift must be between -0.5 and 0.5")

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
                    if policy in {"information_gain", "utility_information_gain"}:
                        successes = sum(outcomes)
                        information_gain = _beta_bernoulli_information_gain(
                            successes, len(outcomes) - successes
                        )
                        if policy == "utility_information_gain":
                            information_gain *= task.utility_weight / task.action_cost
                        scores[task.name] = information_gain
                        continue
                    recent = outcomes[-warmup_per_task:] if len(outcomes) >= 2 * warmup_per_task else []
                    previous = outcomes[-2 * warmup_per_task:-warmup_per_task] if recent else []
                    if recent:
                        progress = (sum(recent) / len(recent)) - (sum(previous) / len(previous))
                    else:
                        progress = 0.0
                    uncertainty_bonus = exploration_weight * math.sqrt(
                        math.log(total + 1) / (len(outcomes) + 1)
                    )
                    if policy == "posterior_progress":
                        recent_successes = sum(recent) if len(outcomes) >= 2 * warmup_per_task else 0
                        previous_successes = sum(previous) if len(outcomes) >= 2 * warmup_per_task else 0
                        recent_n = len(recent) if len(outcomes) >= 2 * warmup_per_task else 0
                        previous_n = len(previous) if len(outcomes) >= 2 * warmup_per_task else 0
                        recent_mean = (recent_successes + 1) / (recent_n + 2)
                        previous_mean = (previous_successes + 1) / (previous_n + 2)
                        recent_var = (recent_successes + 1) * (recent_n - recent_successes + 1) / (
                            (recent_n + 2) ** 2 * (recent_n + 3)
                        )
                        previous_var = (previous_successes + 1) * (previous_n - previous_successes + 1) / (
                            (previous_n + 2) ** 2 * (previous_n + 3)
                        )
                        progress = recent_mean - previous_mean
                        uncertainty_bonus = 0.5 * math.sqrt(recent_var + previous_var)
                    scores[task.name] = progress + uncertainty_bonus
                best = max(scores.values())
                tied = [name for name, score in scores.items()
                        if math.isclose(score, best, rel_tol=1e-12, abs_tol=1e-12)]
                selected = rng.choice(tied)

        task = task_by_name[selected]
        practice = len(histories[selected])
        latent_success = rng.random() < _success_probability(task, practice)
        # Noisy feedback can flip the observed training label; the learner only sees this label.
        outcome = (not latent_success) if rng.random() < feedback_noise else latent_success
        histories[selected].append(outcome)
        selections[selected] += 1

    # Held-out evaluation is conducted only after the training policy is frozen.
    # Held-out labels never influence task choice or the reported training history.
    held_out: dict[str, dict[str, float | int]] = {}
    total_successes = 0
    total_trials = 0
    for task in tasks:
        practice = len(histories[task.name])
        probability = min(1.0, max(0.0, _success_probability(task, practice) + evaluation_shift))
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

    weighted_success = sum(
        task.utility_weight * float(held_out[task.name]["held_out_success_rate"])
        for task in tasks
    ) / sum(task.utility_weight for task in tasks)
    training_cost = sum(
        task.action_cost * selections[task.name] for task in tasks
    )
    return {
        "policy": policy,
        "seed": seed,
        "weighted_held_out_success_rate": weighted_success,
        "training_cost": training_cost,
        "utility_per_training_cost": weighted_success / training_cost,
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



def _percentile(sorted_values: list[float], probability: float) -> float:
    position = (len(sorted_values) - 1) * probability
    low = int(position)
    high = min(low + 1, len(sorted_values) - 1)
    fraction = position - low
    return sorted_values[low] * (1.0 - fraction) + sorted_values[high] * fraction


def run_task_selection_robustness(seed_count: int = 32, training_steps: int = 72) -> dict[str, object]:
    """Predeclared stress matrix for task selection under curve, noise and shift changes."""
    if seed_count < 2:
        raise ValueError("seed_count must be at least 2")
    if training_steps < 12:
        raise ValueError("training_steps must be at least 12")

    scenarios = {
        "balanced_clean": {
            "tasks": (
                LearningTask("recall", 0.42, 0.07),
                LearningTask("inference", 0.32, 0.08),
                LearningTask("planning", 0.22, 0.09),
            ),
            "feedback_noise": 0.0, "evaluation_shift": 0.0,
        },
        "early_saturation": {
            "tasks": (
                LearningTask("recall", 0.62, 0.14, 0.88),
                LearningTask("inference", 0.28, 0.07, 0.70),
                LearningTask("planning", 0.18, 0.05, 0.62),
            ),
            "feedback_noise": 0.0, "evaluation_shift": 0.0,
        },
        "late_bloomer": {
            "tasks": (
                LearningTask("recall", 0.58, 0.025, 0.82),
                LearningTask("inference", 0.22, 0.105, 0.92),
                LearningTask("planning", 0.12, 0.13, 0.94),
            ),
            "feedback_noise": 0.0, "evaluation_shift": 0.0,
        },
        "noisy_feedback": {
            "tasks": DEFAULT_LEARNING_TASKS,
            "feedback_noise": 0.18, "evaluation_shift": 0.0,
        },
        "downward_distribution_shift": {
            "tasks": DEFAULT_LEARNING_TASKS,
            "feedback_noise": 0.05, "evaluation_shift": -0.12,
        },
        "upward_distribution_shift": {
            "tasks": DEFAULT_LEARNING_TASKS,
            "feedback_noise": 0.05, "evaluation_shift": 0.08,
        },
        "utility_cost_tradeoff": {
            "tasks": (
                LearningTask("low_value_recall", 0.55, 0.06, utility_weight=0.7, action_cost=0.5),
                LearningTask("medium_value_inference", 0.32, 0.08, utility_weight=1.4, action_cost=1.0),
                LearningTask("high_value_planning", 0.18, 0.10, utility_weight=3.0, action_cost=1.2),
            ),
            "feedback_noise": 0.05, "evaluation_shift": 0.0,
        },
    }
    policies = ("random", "round_robin", "learning_progress", "posterior_progress", "information_gain", "utility_information_gain")
    report: dict[str, object] = {}
    for scenario_index, (scenario_name, config) in enumerate(scenarios.items()):
        scenario_runs: dict[str, list[dict[str, object]]] = {}
        for policy in policies:
            scenario_runs[policy] = [
                run_task_selection_episode(
                    seed=10_000 * (scenario_index + 1) + seed,
                    policy=policy,
                    training_steps=training_steps,
                    tasks=config["tasks"],
                    feedback_noise=config["feedback_noise"],
                    evaluation_shift=config["evaluation_shift"],
                )
                for seed in range(seed_count)
            ]
        policy_summary = {
            policy: {
                "mean_held_out_success_rate": sum(
                    float(item["held_out_success_rate"]) for item in runs
                ) / seed_count,
                "mean_weighted_held_out_success_rate": sum(
                    float(item["weighted_held_out_success_rate"]) for item in runs
                ) / seed_count,
                "mean_utility_per_training_cost": sum(
                    float(item["utility_per_training_cost"]) for item in runs
                ) / seed_count,
                "per_seed_success_rates": [
                    float(item["held_out_success_rate"]) for item in runs
                ],
            }
            for policy, runs in scenario_runs.items()
        }
        contrasts = {}
        for candidate_index, candidate in enumerate(("learning_progress", "posterior_progress", "information_gain", "utility_information_gain")):
            for baseline_index, baseline in enumerate(("random", "round_robin")):
                paired = [
                    float(adaptive["held_out_success_rate"]) - float(control["held_out_success_rate"])
                    for adaptive, control in zip(
                        scenario_runs[candidate], scenario_runs[baseline]
                    )
                ]
                rng = random.Random(
                    20261216 + scenario_index * 100 + candidate_index * 10 + baseline_index
                )
                boot = sorted(
                    sum(rng.choice(paired) for _ in paired) / len(paired)
                    for _ in range(10_000)
                )
                contrasts[f"{candidate}_minus_{baseline}"] = {
                    "paired_seed_count": seed_count,
                    "mean_difference": sum(paired) / len(paired),
                    "bootstrap_95_percentile_interval": [
                        _percentile(boot, 0.025), _percentile(boot, 0.975)
                    ],
                }
        utility_contrasts = {}
        for candidate_index, candidate in enumerate(("information_gain", "utility_information_gain")):
            for baseline_index, baseline in enumerate(("random", "round_robin")):
                paired = [
                    float(adaptive["utility_per_training_cost"]) - float(control["utility_per_training_cost"])
                    for adaptive, control in zip(
                        scenario_runs[candidate], scenario_runs[baseline]
                    )
                ]
                rng = random.Random(
                    20271216 + scenario_index * 100 + candidate_index * 10 + baseline_index
                )
                boot = sorted(
                    sum(rng.choice(paired) for _ in paired) / len(paired)
                    for _ in range(10_000)
                )
                utility_contrasts[f"{candidate}_minus_{baseline}"] = {
                    "paired_seed_count": seed_count,
                    "mean_difference": sum(paired) / len(paired),
                    "bootstrap_95_percentile_interval": [
                        _percentile(boot, 0.025), _percentile(boot, 0.975)
                    ],
                }
        report[scenario_name] = {
            "training_steps_per_policy_seed": training_steps,
            "feedback_noise": config["feedback_noise"],
            "evaluation_shift": config["evaluation_shift"],
            "policy_results": policy_summary,
            "paired_contrasts": contrasts,
            "utility_efficiency_contrasts": utility_contrasts,
            "promotion_decision": "not_evaluated; robustness stress test only",
        }
    return {
        "design": "six predeclared synthetic curve/noise/shift scenarios; equal budgets; paired seeds",
        "independent_seeds_per_policy_scenario": seed_count,
        "scenarios": report,
        "promotion_decision": "not_evaluated; no policy promotion from synthetic stress tests",
        "limitations": [
            "all learning curves and shifts are stipulated, not measured from a real learner",
            "feedback noise flips training observations; evaluation outcomes remain separate",
            "distribution shift is a fixed additive change to held-out success probability",
            "results do not measure transfer to genuinely unseen task families",
        ],
    }
