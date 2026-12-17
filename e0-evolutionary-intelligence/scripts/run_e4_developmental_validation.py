from pathlib import Path
import json
from e0_foundation.e4_developmental_validation import run_e4_validation

result = run_e4_validation()
Path("e4-developmental-validation.json").write_text(
    json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8"
)
print(json.dumps(result, indent=2, sort_keys=True))
