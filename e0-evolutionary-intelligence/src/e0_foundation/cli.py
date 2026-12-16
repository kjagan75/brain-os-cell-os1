"""Command-line demonstration for E0."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .agent import EvolutionaryAgent, ToyKnowledgeEnvironment
from .memory import ExperienceMemory


def run_demo(database: str | Path = "e0_memory.sqlite3", max_steps: int = 10) -> dict[str, object]:
    memory = ExperienceMemory(database)
    agent = EvolutionaryAgent(memory)
    environment = ToyKnowledgeEnvironment()
    steps = agent.run_autonomous_cycle(environment, max_steps=max_steps)
    return {
        "prototype": "BRAIN-OS E0",
        "claim_scope": "bounded autonomous gap-discovery demonstration in a synthetic environment",
        "new_learning_steps": [step.__dict__ for step in steps],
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
