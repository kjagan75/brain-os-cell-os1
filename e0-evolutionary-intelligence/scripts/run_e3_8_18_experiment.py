"""Run the full deterministic E3.8.18 event-level experiment and persist JSON evidence."""
import json
from pathlib import Path
from e0_foundation.e3_8_18_event_model import run_e3_8_18_event_experiment

result = run_e3_8_18_event_experiment(seeds_per_regime=400)
path = Path("e3-8-18-event-experiment.json")
path.write_text(json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8")
print(json.dumps({
    "milestone": result["milestone"],
    "acceptance_gates": result["acceptance_gates"],
    "threshold": result["threshold"],
    "validation": result["validation"],
    "artifact": str(path),
}, indent=2, sort_keys=True))
