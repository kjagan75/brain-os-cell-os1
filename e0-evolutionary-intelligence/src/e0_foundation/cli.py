"""Command-line demonstration for E0."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path

from .agent import EvolutionaryAgent, ToyKnowledgeEnvironment
from .memory import ExperienceMemory


def run_demo(database: str | Path | None = None) -> dict[str, object]:
    if database is None:
        temporary = tempfile.TemporaryDirectory()
        database_path = Path(temporary.name) / "demo.sqlite3"
    else:
        temporary = None
        database_path = Path(database)

    try:
        memory = ExperienceMemory(database_path)
        agent = EvolutionaryAgent(memory)
        environment = ToyKnowledgeEnvironment()
        step = agent.learn_one_gap(environment, "water_freezes_at")
        return {
            "prototype": "BRAIN-OS E0",
            "claim_scope": "bounded synthetic learning-loop demonstration",
            "step": step.__dict__,
            "status": agent.status(),
        }
    finally:
        if temporary is not None:
            temporary.cleanup()


def main() -> None:
    print(json.dumps(run_demo(), indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
