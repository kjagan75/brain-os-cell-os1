from e0_foundation.e3_8_alignment import ExplicitGrammarAlignment
from e0_foundation.e3_8_transfer import EntityBinding, StateFact, TransitionExample

def op(eid, action, actor, target, action_rel, state_rel, before, after,
       actor_role="actor", target_role="target", target_type="door"):
    return TransitionExample(eid, action,
        (EntityBinding(actor_role, actor, "person"), EntityBinding(target_role, target, target_type)),
        (StateFact(actor, action_rel, "true"), StateFact(target, state_rel, before)),
        (StateFact(target, state_rel, after),))

def mappings():
    return {
        "role": {("door", "actor"): "agent-role", ("door", "target"): "object-role",
                 ("box", "operator"): "agent-role", ("box", "container"): "object-role"},
        "entity_type": {("door", "person"): "animate-agent", ("door", "door"): "access-object",
                        ("box", "person"): "animate-agent", ("box", "container"): "access-object"},
        "action": {("door", "unlock"): "release-lock", ("box", "unseal"): "release-lock"},
        "relation": {("door", "has_key"): "has-access-token", ("door", "locked"): "secured",
                     ("box", "has_code"): "has-access-token", ("box", "sealed"): "secured"},
        "value": {("door", "true"): "yes", ("door", "false"): "no",
                  ("box", "true"): "yes", ("box", "false"): "no"},
    }

def test_explicit_exact_alignment_transfers_across_distinct_task_grammars():
    model = ExplicitGrammarAlignment(mappings(), minimum_support=2)
    training = [op(f"d{i}", "unlock", f"person-{i}", f"door-{i}",
                   "has_key", "locked", "true", "false") for i in range(2)]
    model.fit(training, grammar_id="door")
    query = op("bq", "unseal", "operator-9", "box-9",
               "has_code", "sealed", "true", "false",
               actor_role="operator", target_role="container", target_type="container")
    result = model.predict(query, grammar_id="box")
    assert result.status == "predicted"
    assert result.effects == (StateFact("box-9", "sealed", "false"),)

def test_unmapped_relation_or_action_abstains_instead_of_guessing():
    model = ExplicitGrammarAlignment(mappings(), minimum_support=2)
    training = [op(f"d{i}", "unlock", f"p{i}", f"d{i}",
                   "has_key", "locked", "true", "false") for i in range(2)]
    model.fit(training, grammar_id="door")
    unknown = op("q", "unseal", "p9", "b9", "has_code", "tampered", "true", "false")
    assert model.predict(unknown, grammar_id="box").status == "abstain"

def test_same_spelling_does_not_create_implicit_cross_family_alignment():
    model = ExplicitGrammarAlignment({}, minimum_support=1)
    training = [op(f"d{i}", "unlock", f"p{i}", f"d{i}",
                   "has_key", "locked", "true", "false") for i in range(1)]
    model.fit(training, grammar_id="door")
    query = op("q", "unlock", "p9", "d9", "has_key", "locked", "true", "false")
    assert model.predict(query, grammar_id="box").status == "abstain"

def test_conflicting_explicit_alignment_is_rejected():
    bad = mappings()
    bad["relation"][("box", "sealed")] = "has-access-token"
    import pytest
    with pytest.raises(ValueError):
        ExplicitGrammarAlignment(bad)

def test_alignment_requires_declared_mappings_for_each_semantic_slot():
    import pytest
    model = ExplicitGrammarAlignment(mappings())
    with pytest.raises(TypeError):
        model.predict("not-an-example", grammar_id="box")
