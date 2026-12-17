from pathlib import Path
import json
from e0_foundation.e4_4_adversarial import run_adversarial_experiment

result = run_adversarial_experiment()
Path("e4-4-adversarial-validation.json").write_text(
    json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8"
)
print(json.dumps(result, indent=2, sort_keys=True))
