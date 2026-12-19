from __future__ import annotations
import pytest
from e0_foundation.e3_8_transfer import AbstractSchemaMemory, EntityBinding, ExactInstanceMemory, StateFact, TransitionExample, run_compositional_transfer_experiment

def example(example_id, action, entity, before, after, entity_type="water"):
    return TransitionExample(example_id, action, (EntityBinding("patient", entity, entity_type),),
        (StateFact(entity, "state", before),), (StateFact(entity, "state", after),))

def test_abstract_schema_transfers_to_renamed_entity_but_exact_memory_does_not():
    training = [example(f"t{i}", "warm", f"known-{i}", "cold", "hot") for i in range(3)]
    query = example("q", "warm", "new-entity", "cold", "hot")
    abstract, exact = AbstractSchemaMemory(minimum_support=2), ExactInstanceMemory()
    abstract.fit(training); exact.fit(training)
    assert abstract.predict(query).status == "predicted"
    assert abstract.predict(query).effects == (StateFact("new-entity", "state", "hot"),)
    assert exact.predict(query).status == "abstain"

def test_abstraction_preserves_entity_type():
    model = AbstractSchemaMemory(minimum_support=2)
    model.fit([example(f"t{i}", "warm", f"known-{i}", "cold", "hot") for i in range(3)])
    assert model.predict(example("q", "warm", "new", "cold", "hot", "metal")).status == "abstain"

def test_conflicting_schema_effects_are_ambiguous():
    training = [example("a", "warm", "a", "cold", "hot"), example("b", "warm", "b", "cold", "hot"),
                example("c", "warm", "c", "cold", "frozen"), example("d", "warm", "d", "cold", "frozen")]
    model = AbstractSchemaMemory(minimum_support=2); model.fit(training)
    assert model.predict(example("q", "warm", "new", "cold", "hot")).status == "ambiguous"

def test_insufficient_support_and_unknown_action_abstain():
    model = AbstractSchemaMemory(minimum_support=2)
    model.fit([example("a", "warm", "a", "cold", "hot")])
    assert model.predict(example("q", "warm", "new", "cold", "hot")).status == "abstain"
    model.fit([example("b", "warm", "b", "cold", "hot")])
    assert model.predict(example("q2", "teleport", "new", "cold", "space")).status == "abstain"

def test_transition_contract_rejects_duplicate_bindings_and_unbound_facts():
    with pytest.raises(ValueError):
        TransitionExample("bad", "warm", (EntityBinding("one", "same", "water"), EntityBinding("two", "same", "water")),
            (StateFact("same", "state", "cold"),), (StateFact("same", "state", "hot"),))
    with pytest.raises(ValueError):
        TransitionExample("bad2", "warm", (EntityBinding("patient", "a", "water"),),
            (StateFact("not-bound", "state", "cold"),), (StateFact("a", "state", "hot"),))

def test_experiment_is_deterministic_and_reports_unseen_composition():
    result = run_compositional_transfer_experiment(seed_count=20, training_entities=3)
    assert result == run_compositional_transfer_experiment(seed_count=20, training_entities=3)
    assert result["held_out_transition_predictions"] == 400
    assert result["abstract_schema"]["coverage"] == 1.0
    assert result["abstract_schema"]["accuracy_when_covered"] == 1.0
    assert result["exact_instance_memory"]["coverage"] == 0.0
    assert result["unknown_action_status"] == "abstain"

@pytest.mark.parametrize("kwargs", [{"seed_count": 1}, {"seed_count": 19}, {"training_entities": 1}])
def test_experiment_rejects_underspecified_design(kwargs):
    with pytest.raises(ValueError):
        run_compositional_transfer_experiment(**kwargs)


def test_schema_training_exact_replay_is_idempotent_and_changed_replay_rejected():
    model = AbstractSchemaMemory(minimum_support=2)
    first = example("same-id", "warm", "a", "cold", "hot")
    model.fit([first])
    model.fit([first])
    assert model.predict(example("query", "warm", "new", "cold", "hot")).status == "abstain"
    changed = example("same-id", "warm", "a", "cold", "frozen")
    with pytest.raises(ValueError):
        model.fit([changed])


def test_exact_memory_keeps_a_conflict_abstained_after_later_examples():
    memory = ExactInstanceMemory()
    examples = [
        example("one", "warm", "same", "cold", "hot"),
        example("two", "warm", "same", "cold", "frozen"),
        example("three", "warm", "same", "cold", "hot"),
    ]
    memory.fit(examples)
    assert memory.predict(example("query", "warm", "same", "cold", "hot")).status == "abstain"
