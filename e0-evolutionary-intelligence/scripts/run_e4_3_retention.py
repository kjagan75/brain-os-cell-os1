from pathlib import Path
import json
from e0_foundation.e4_3_retention import run_retention_experiment

result = run_retention_experiment()
Path("e4-3-retention-transfer.json").write_text(
    json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8"
)
print(json.dumps(result, indent=2, sort_keys=True))
