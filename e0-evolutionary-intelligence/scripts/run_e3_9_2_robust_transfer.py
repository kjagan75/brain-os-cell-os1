"""Run the full deterministic E3.9.2 degraded-evidence transfer stress test."""
from e0_foundation.e3_9_2_robust_transfer import run_e3_9_2_robust_transfer_experiment

if __name__ == "__main__":
    import json
    from pathlib import Path
    result = run_e3_9_2_robust_transfer_experiment(seed_count=120)
    Path("e3-9-2-robust-transfer.json").write_text(
        json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2, sort_keys=True))
