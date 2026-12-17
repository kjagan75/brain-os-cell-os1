"""Run the full E3.9.3 compositional-transfer experiment."""
import json
from pathlib import Path
from e0_foundation.e3_9_3_compositional_transfer import run_e3_9_3_compositional_experiment

if __name__ == "__main__":
    result = run_e3_9_3_compositional_experiment(seed_count=120)
    Path("e3-9-3-compositional-transfer.json").write_text(
        json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2, sort_keys=True))
