import pytest

from e0_foundation.e3_9_generalisation_transfer import (
    _bridge_examples, _map_transition, _source_transition,
    run_e3_9_1_transfer_experiment,
)


def test_cross_family_bridges_align_types_relations_and_operators():
    aligner = _bridge_examples(7)
    assert aligner.align_type("fluid").target == "substance"
    assert aligner.align_relation("phase").target == "phase_state"
    assert aligner.align_relation("temperature").target == "thermal_state"
    assert aligner.align_operator("warm").target == "heat"
    assert aligner.align_operator("cool").target == "chill"


def test_unseen_source_operator_is_not_guessed():
    aligner = _bridge_examples(8)
    assert aligner.align_operator("teleport").status == "abstain"


def test_source_operator_maps_into_target_schema():
    aligner = _bridge_examples(9)
    source = _source_transition("example", "warm", "new-source-entity", "hot")
    mapped = _map_transition(source, aligner)
    assert mapped is not None
    assert mapped.action == "heat"
    assert mapped.bindings[0].entity_type == "substance"
    assert mapped.preconditions[0].relation == "phase_state"
    assert mapped.effects[0].relation == "thermal_state"


def test_e3_9_1_transfer_and_matched_policy_evaluation():
    result = run_e3_9_1_transfer_experiment(
        seed_count=20, heldout_entities_per_seed=2,
        matched_episodes=40, matched_resamples=100,
    )
    transfer = result["cross_family_transfer"]
    assert transfer["acceptance_gates"]["all_passed"] is True
    assert transfer["accuracy_when_covered"] == 1.0
    assert transfer["coverage"] == 1.0
    assert transfer["exact_instance_control_covered"] == 0
    assert transfer["unmapped_source_schema_control_covered"] == 0
    assert "results" in result["matched_e3_7_vs_e3_8"]


@pytest.mark.parametrize("value", [True, 19, 0])
def test_e3_9_1_rejects_invalid_seed_counts(value):
    with pytest.raises(ValueError):
        run_e3_9_1_transfer_experiment(seed_count=value)
