from pathlib import Path
import json
from e0_foundation.e4_5_independent_audit import run_independent_closure_audit

result = run_independent_closure_audit()
Path("e4-5-independent-closure-audit.json").write_text(
    json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8"
)
print(json.dumps(result, indent=2, sort_keys=True))
if not result["passed"]:
    raise SystemExit(1)
