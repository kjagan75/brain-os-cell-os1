"""Run E3.9.7 prediction-driven model revision experiment."""
import json
from pathlib import Path
from e0_foundation.e3_9_6_relational_action_learning import RelFact, learn_lifted_action_models, _training_data
from e0_foundation.e3_9_7_model_revision import PredictionRevisionEngine, TransitionEvidence

def make_evidence(index, context, *, extra=True):
    item, source, target = f"heldout-object-{index}", f"heldout-from-{index}", f"heldout-to-{index}"
    before = frozenset({RelFact("at", (item, source)), RelFact("edge", (source, target))})
    after = {RelFact("at", (item, target)), RelFact("edge", (source, target))}
    if extra: after.add(RelFact("visited", (item, target)))
    return TransitionEvidence(f"heldout-{index}", context, "move",
                              (item, source, target), before, frozenset(after))

def run():
    base = learn_lifted_action_models(_training_data())[0]["move"]
    engine = PredictionRevisionEngine(base, min_support=4)
    initial_errors = 0
    for index in range(40):
        result = engine.observe(make_evidence(index, "shifted-context"))
        initial_errors += result.classification in {"candidate_change", "model_revised"}
    later_confirmed = 0
    for index in range(100, 200):
        evidence = make_evidence(index, "shifted-context")
        prediction, version = engine.predict(evidence)
        later_confirmed += prediction == evidence.observed_after and version.version == 2
    noise = engine.observe(make_evidence(300, "noise-context"))
    gates = {
        "initial_prediction_errors_detected": initial_errors >= 4,
        "revision_requires_repeated_evidence": engine.versions[1].evidence_ids == tuple(f"heldout-{i}" for i in range(4)),
        "later_heldout_predictions_confirmed": later_confirmed == 100,
        "base_model_preserved": engine.versions[0].version == 1,
        "context_specific_revision": engine.versions[1].context == "shifted-context",
        "single_noise_not_promoted": noise.classification == "candidate_change" and not any(v.context == "noise-context" for v in engine.versions),
        "provenance_retained": len(engine.audit()[1]["evidence_ids"]) == 4,
    }
    return {"milestone":"E3.9.7", "training_transitions":36, "revision_support_threshold":4,
            "changed_context_observations":40, "initial_prediction_errors":initial_errors,
            "later_heldout_predictions_confirmed":later_confirmed, "model_versions":len(engine.versions),
            "acceptance_gates":{**gates,"all_passed":all(gates.values())},
            "claim_scope":"Synthetic deterministic symbolic transitions; tests prediction-error detection, evidence-gated context-specific revision and provenance. Not real-world validation."}

if __name__ == "__main__":
    result = run()
    Path("e3-9-7-model-revision.json").write_text(json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2, sort_keys=True))
