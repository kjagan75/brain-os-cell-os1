"""Command-line demonstration for E0."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .agent import EvolutionaryAgent, ToyKnowledgeEnvironment
from .memory import ExperienceMemory
from .tasks import ControlledTaskEnvironment



def run_repeated_seed_benchmark(agent: EvolutionaryAgent, seed_count: int = 12) -> dict[str, object]:
    """Run fixed estimators across independent seeds and two synthetic regimes."""
    if seed_count < 2:
        raise ValueError("seed_count must be at least 2")
    summary: dict[str, object] = {}
    for regime in ("nominal", "shifted"):
        runs = []
        for seed in range(seed_count):
            env = ControlledTaskEnvironment.from_seed(seed, regime=regime)
            runs.append(agent.metacognition.evaluate_estimator_suite(
                training_by_context=env.training_data(),
                held_out_by_context=env.held_out_data(),
                difficulty_by_context=env.difficulty_by_family(),
                shrinkage_strength=4.0,
            ))
        summary[regime] = {
            "independent_seeds": seed_count,
            "training_trials_per_seed": 96,
            "held_out_trials_per_seed": 96,
            "mean_brier_scores": {
                key: sum(float(run[key]) for run in runs) / len(runs)
                for key in ("task_conditioned_brier_score", "pooled_brier_score",
                            "shrunk_brier_score")
            },
            "seed_results": runs,
            "promotion_decision": "not_evaluated; synthetic benchmark only",
        }
    return summary


def run_demo(database: str | Path = "e0_memory.sqlite3", max_steps: int = 10) -> dict[str, object]:
    memory = ExperienceMemory(database)
    agent = EvolutionaryAgent(memory)
    environment = ToyKnowledgeEnvironment()
    steps = agent.run_autonomous_cycle(environment, max_steps=max_steps)
    task_environment = ControlledTaskEnvironment()
    task_benchmark = agent.metacognition.evaluate_estimator_suite(
        training_by_context=task_environment.training_data(),
        held_out_by_context=task_environment.held_out_data(),
        difficulty_by_context=task_environment.difficulty_by_family(),
        shrinkage_strength=4.0,
    )
    repeated_benchmark = run_repeated_seed_benchmark(agent)
    return {
        "prototype": "BRAIN-OS E0",
        "claim_scope": "bounded autonomous gap-discovery demonstration in a synthetic environment",
        "new_learning_steps": [step.__dict__ for step in steps],
        "task_family_benchmark": task_benchmark,
        "repeated_seed_benchmark": repeated_benchmark,
        "status": agent.status(),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the BRAIN-OS E0 synthetic learning loop.")
    parser.add_argument("--db", default="e0_memory.sqlite3", help="SQLite memory database path")
    parser.add_argument("--steps", type=int, default=10, help="Maximum learning steps per run")
    args = parser.parse_args()
    print(json.dumps(run_demo(args.db, args.steps), indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
