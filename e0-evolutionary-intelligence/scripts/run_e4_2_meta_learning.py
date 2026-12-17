from pathlib import Path
import json
from e0_foundation.e4_meta_learning import run_meta_learning_experiment

result = run_meta_learning_experiment()
Path("e4-2-meta-learning.json").write_text(
    json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8"
)
print(json.dumps(result, indent=2, sort_keys=True))
