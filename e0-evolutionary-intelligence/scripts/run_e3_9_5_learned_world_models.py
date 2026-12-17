"""Run the full E3.9.5 learned world-model experiment."""
import json
from pathlib import Path
from e0_foundation.e3_9_5_learned_world_models import run_e3_9_5_experiment

if __name__ == "__main__":
    result = run_e3_9_5_experiment(seed_count=200)
    Path("e3-9-5-learned-world-models.json").write_text(
        json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2, sort_keys=True))
