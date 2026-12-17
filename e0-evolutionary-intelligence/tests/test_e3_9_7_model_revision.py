import pytest
from e0_foundation.e3_9_6_relational_action_learning import RelFact, learn_lifted_action_models, _training_data
from e0_foundation.e3_9_7_model_revision import PredictionRevisionEngine, TransitionEvidence

def setup_engine(min_support=4):
    model = learn_lifted_action_models(_training_data())[0]["move"]
    return PredictionRevisionEngine(model, min_support=min_support)

def evidence(index, *, context="changed-regime", extra=True, evidence_id=None):
    item, source, target = f"object-{index}", f"from-{index}", f"to-{index}"
    before = frozenset({RelFact("at", (item, source)), RelFact("edge", (source, target))})
    after = {RelFact("at", (item, target)), RelFact("edge", (source, target))}
    if extra == "alternate":
        after.add(RelFact("inspected", (item, target)))
    elif extra:
        after.add(RelFact("visited", (item, target)))
    return TransitionEvidence(evidence_id or f"evidence-{index}", context, "move",
                              (item, source, target), before, frozenset(after))

def test_one_prediction_error_is_not_enough_to_rewrite_model():
    engine = setup_engine()
    result = engine.observe(evidence(1))
    assert result.classification == "candidate_change"
    assert result.version == 1 and len(engine.versions) == 1

def test_repeated_independent_errors_create_context_specific_version():
    engine = setup_engine()
    results = [engine.observe(evidence(i)) for i in range(4)]
    assert results[-1].classification == "model_revised"
    assert results[-1].version == 2
    assert engine.versions[0].model.adds != engine.versions[1].model.adds
    assert engine.versions[1].context == "changed-regime"
    assert len(engine.versions[1].evidence_ids) == 4

def test_revised_model_predicts_later_heldout_outcomes():
    engine = setup_engine()
    for i in range(4): engine.observe(evidence(i))
    later = evidence(100)
    predicted, version = engine.predict(later)
    assert predicted == later.observed_after and version.version == 2
    assert engine.observe(later).classification == "prediction_confirmed"

def test_duplicate_evidence_cannot_inflate_support():
    engine = setup_engine()
    first = evidence(1, evidence_id="same")
    assert engine.observe(first).classification == "candidate_change"
    assert engine.observe(first).classification == "duplicate_evidence"
    assert len(engine.versions) == 1

def test_contradictory_residuals_quarantine_context():
    engine = setup_engine(min_support=3)
    engine.observe(evidence(1, extra=True))
    result = engine.observe(evidence(2, extra="alternate"))
    assert result.classification == "contradictory_evidence"
    for i in range(3, 8): result = engine.observe(evidence(i, extra=True))
    assert result.classification == "contradictory_evidence"
    assert len(engine.versions) == 1

def test_noise_in_other_context_does_not_change_base_or_known_context():
    engine = setup_engine()
    assert engine.observe(evidence(1, context="isolated-noise")).classification == "candidate_change"
    assert len(engine.versions) == 1
    assert engine.predict(evidence(200, context="stable-regime"))[1].version == 1

def test_audit_preserves_version_parent_and_evidence_provenance():
    engine = setup_engine()
    for i in range(4): engine.observe(evidence(i))
    audit = engine.audit()
    assert audit[0]["version"] == 1 and audit[1]["parent_version"] == 1
    assert len(audit[1]["evidence_ids"]) == 4

def test_invalid_support_rejected():
    with pytest.raises(ValueError): setup_engine(min_support=1)
