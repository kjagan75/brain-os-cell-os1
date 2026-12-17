"""Run the full deterministic E3.8.20 alternative-model experiment."""
from e0_foundation.e3_8_20_alternative_shock_models import run_e3_8_20_experiment

if __name__ == "__main__":
    import json
    from pathlib import Path
    result = run_e3_8_20_experiment(seeds_per_regime=400)
    Path("e3-8-20-alternative-shock-experiment.json").write_text(
        json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps({
        "milestone": result["milestone"],
        "accepted_approaches": result["accepted_approaches"],
        "selected_approach": result["selected_approach"],
        "all_passed": result["all_passed"],
        "results": result["results"],
    }, indent=2, sort_keys=True))
