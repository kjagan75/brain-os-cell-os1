"""Run and persist the predeclared full E3.8.16 synthetic comparison."""
import json
from pathlib import Path

from e0_foundation.e3_8_16_joint_model import run_e3_8_16_model_comparison

result = run_e3_8_16_model_comparison(seeds_per_regime=400, episodes_per_seed=10)
path = Path("e3-8-16-full-experiment.json")
path.write_text(json.dumps(result, indent=2, sort_keys=True) + "\\n", encoding="utf-8")
print(json.dumps({
    "output": str(path),
    "training_episodes": result["training_episodes"],
    "validation_episodes": result["validation_episodes"],
    "acceptance_gates": result["acceptance_gates"],
    "overall": result["validation"]["overall"],
    "by_regime": result["validation"]["by_regime"],
}, indent=2, sort_keys=True))
