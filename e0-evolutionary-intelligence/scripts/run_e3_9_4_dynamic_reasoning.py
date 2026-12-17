"""Run the full E3.9.4 dynamic compositional reasoning experiment."""
import json
from pathlib import Path
from e0_foundation.e3_9_4_dynamic_reasoning import run_e3_9_4_experiment

if __name__ == "__main__":
    result = run_e3_9_4_experiment(seed_count=200)
    Path("e3-9-4-dynamic-reasoning.json").write_text(
        json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2, sort_keys=True))
