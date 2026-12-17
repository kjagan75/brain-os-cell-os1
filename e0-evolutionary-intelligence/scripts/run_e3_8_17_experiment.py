"""Run the full deterministic E3.8.17 temporal comparison and persist JSON evidence."""
import json
from pathlib import Path

from e0_foundation.e3_8_17_temporal_model import run_e3_8_17_temporal_comparison

result = run_e3_8_17_temporal_comparison(seeds_per_regime=400)
path = Path("e3-8-17-temporal-experiment.json")
path.write_text(json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8")
print(json.dumps({
    "milestone": result["milestone"],
    "acceptance_gates": result["acceptance_gates"],
    "overall": result["validation"]["overall"],
    "artifact": str(path),
}, indent=2, sort_keys=True))
