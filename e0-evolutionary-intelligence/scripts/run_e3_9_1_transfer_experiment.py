"""Run the full deterministic E3.9.1 cross-family transfer experiment."""
from e0_foundation.e3_9_generalisation_transfer import run_e3_9_1_transfer_experiment

if __name__ == "__main__":
    import json
    from pathlib import Path
    result = run_e3_9_1_transfer_experiment()
    Path("e3-9-1-transfer-experiment.json").write_text(
        json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps({
        "milestone": result["milestone"],
        "cross_family_transfer": result["cross_family_transfer"],
        "matched_e3_7_vs_e3_8": result["matched_e3_7_vs_e3_8"],
    }, indent=2, sort_keys=True))
