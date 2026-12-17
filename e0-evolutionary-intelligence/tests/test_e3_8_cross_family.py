from e0_foundation.e3_8_cross_family import (
    CrossFamilyAligner, OntologyFact, OperatorExample,
)


def facts(entity, entity_type="fluid", relation="temperature", value="cold"):
    return OntologyFact(entity, entity_type, relation, value)


def test_aligns_renamed_types_and_relations_from_shared_entity_bridges():
    model = CrossFamilyAligner(minimum_support=3)
    for i in range(3):
        model.fit_ontology_bridge(
            f"bridge-{i}",
            [facts(f"anchor-{i}", "fluid", "temperature", "cold")],
            [facts(f"anchor-{i}", "liquid", "thermal_state", "cold")],
        )
    assert model.align_type("fluid").target == "liquid"
    assert model.align_relation("temperature").target == "thermal_state"


def test_abstains_without_enough_independent_bridges():
    model = CrossFamilyAligner(minimum_support=3)
    for i in range(2):
        model.fit_ontology_bridge(
            f"bridge-{i}",
            [facts(f"anchor-{i}")],
            [facts(f"anchor-{i}", "liquid", "thermal_state")],
        )
    result = model.align_relation("temperature")
    assert result.status == "abstain"
    assert result.support == 2


def test_conflicting_relation_mapping_is_not_silently_selected():
    model = CrossFamilyAligner(minimum_support=2)
    for i in range(2):
        model.fit_ontology_bridge(
            f"same-{i}",
            [facts(f"a-{i}", "fluid", "temperature", "cold")],
            [facts(f"a-{i}", "liquid", "thermal_state", "cold")],
        )
    for i in range(2):
        model.fit_ontology_bridge(
            f"other-{i}",
            [facts(f"b-{i}", "fluid", "temperature", "cold")],
            [facts(f"b-{i}", "liquid", "phase", "cold")],
        )
    assert model.align_relation("temperature").status == "ambiguous"


def test_bridge_replay_is_idempotent_and_changed_replay_rejected():
    model = CrossFamilyAligner(minimum_support=2)
    left, right = [facts("x")], [facts("x", "liquid", "thermal_state")]
    model.fit_ontology_bridge("one", left, right)
    model.fit_ontology_bridge("one", left, right)
    assert model.align_relation("temperature").support == 1
    try:
        model.fit_ontology_bridge("one", left, [facts("x", "liquid", "phase")])
    except ValueError as exc:
        assert "changed content" in str(exc)
    else:
        raise AssertionError("changed bridge replay must be rejected")


def test_operator_alignment_requires_aligned_preconditions_and_effects():
    model = CrossFamilyAligner(minimum_support=3)
    for i in range(3):
        entity = f"anchor-{i}"
        model.fit_ontology_bridge(
            f"bridge-{i}",
            [facts(entity, "fluid", "temperature", "cold")],
            [facts(entity, "liquid", "thermal_state", "cold")],
        )
    for i in range(3):
        a = OperatorExample(
            f"a-{i}", "warm",
            (facts(f"x-{i}", "fluid", "temperature", "cold"),),
            (facts(f"x-{i}", "fluid", "temperature", "hot"),),
        )
        b = OperatorExample(
            f"b-{i}", "heat",
            (facts(f"x-{i}", "liquid", "thermal_state", "cold"),),
            (facts(f"x-{i}", "liquid", "thermal_state", "hot"),),
        )
        model.fit_operator_bridge(f"op-{i}", a, b)
    assert model.align_operator("warm").target == "heat"


def test_operator_mismatch_is_not_aligned():
    model = CrossFamilyAligner(minimum_support=2)
    for i in range(2):
        entity = f"anchor-{i}"
        model.fit_ontology_bridge(
            f"bridge-{i}",
            [facts(entity, "fluid", "temperature", "cold")],
            [facts(entity, "liquid", "thermal_state", "cold")],
        )
    a = OperatorExample("a", "warm", (facts("x"),), (facts("x", value="hot"),))
    b = OperatorExample("b", "freeze", (facts("x", "liquid", "thermal_state"),),
                        (facts("x", "liquid", "thermal_state", "ice"),))
    model.fit_operator_bridge("mismatch", a, b)
    assert model.align_operator("warm").status == "abstain"



def test_multiple_anchors_inside_one_bridge_count_as_one_independent_vote():
    model = CrossFamilyAligner(minimum_support=2)
    left = [facts(f"anchor-{i}") for i in range(10)]
    right = [facts(f"anchor-{i}", "liquid", "thermal_state") for i in range(10)]
    model.fit_ontology_bridge("single-bridge", left, right)
    result = model.align_relation("temperature")
    assert result.status == "abstain"
    assert result.support == 1


def test_operator_bridge_can_retry_after_ontology_evidence_arrives():
    model = CrossFamilyAligner(minimum_support=2)
    a = OperatorExample(
        "source-example", "warm",
        (facts("source", "fluid", "temperature", "cold"),),
        (facts("source", "fluid", "temperature", "hot"),),
    )
    b = OperatorExample(
        "target-example", "heat",
        (facts("target", "liquid", "thermal_state", "cold"),),
        (facts("target", "liquid", "thermal_state", "hot"),),
    )
    # First attempt is safely deferred because no ontology mapping exists.
    model.fit_operator_bridge("operator-bridge", a, b)
    assert model.align_operator("warm").status == "abstain"
    # Add independent bridge evidence, then replay the identical operator bridge.
    for i in range(2):
        entity = f"anchor-{i}"
        model.fit_ontology_bridge(
            f"ontology-{i}",
            [facts(entity, "fluid", "temperature", "cold")],
            [facts(entity, "liquid", "thermal_state", "cold")],
        )
    model.fit_operator_bridge("operator-bridge", a, b)
    # Operator mappings also require independent operator demonstrations.
    a2 = OperatorExample(
        "source-example-2", "warm",
        (facts("source-2", "fluid", "temperature", "cold"),),
        (facts("source-2", "fluid", "temperature", "hot"),),
    )
    b2 = OperatorExample(
        "target-example-2", "heat",
        (facts("target-2", "liquid", "thermal_state", "cold"),),
        (facts("target-2", "liquid", "thermal_state", "hot"),),
    )
    model.fit_operator_bridge("operator-bridge-2", a2, b2)
    assert model.align_operator("warm").target == "heat"
    # Replaying an applied bridge does not add another independent vote.
    model.fit_operator_bridge("operator-bridge", a, b)
    assert model.align_operator("warm").support == 2
