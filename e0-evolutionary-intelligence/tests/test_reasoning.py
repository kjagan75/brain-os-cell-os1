from __future__ import annotations

import pytest

from e0_foundation.reasoning import KnowledgeFact, compose_relation


def test_composes_two_relational_facts_with_provenance():
    facts = (
        KnowledgeFact("A", "parent_of", "B", "fact-1", 0.9),
        KnowledgeFact("B", "parent_of", "C", "fact-2", 0.8),
    )

    result = compose_relation(
        facts, input_relation="parent_of", output_relation="grandparent_of"
    )

    assert len(result) == 1
    assert result[0].subject == "A"
    assert result[0].relation == "grandparent_of"
    assert result[0].object == "C"
    assert result[0].evidence_ids == ("fact-1", "fact-2")
    assert result[0].confidence == pytest.approx(0.8)
    assert result[0].rule == "two_edge_relation_composition"


def test_same_rule_transfers_to_unseen_entity_names():
    facts = (
        KnowledgeFact("planet-x", "orbits", "star-y", "obs-1"),
        KnowledgeFact("star-y", "belongs_to", "cluster-z", "obs-2"),
    )

    result = compose_relation(
        facts, input_relation="unused", output_relation="unused-result"
    )
    assert result == ()

    # A renamed graph with the same relational structure exercises the generic rule.
    renamed = (
        KnowledgeFact("node-17", "connected_to", "node-42", "obs-a"),
        KnowledgeFact("node-42", "connected_to", "node-99", "obs-b"),
    )
    derived = compose_relation(
        renamed, input_relation="connected_to", output_relation="reachable_in_two"
    )
    assert [(item.subject, item.object) for item in derived] == [("node-17", "node-99")]


def test_does_not_invent_a_relation_without_a_two_edge_path():
    facts = (
        KnowledgeFact("A", "parent_of", "B", "fact-1"),
        KnowledgeFact("X", "parent_of", "C", "fact-2"),
    )
    assert compose_relation(
        facts, input_relation="parent_of", output_relation="grandparent_of"
    ) == ()


def test_filters_by_relation_and_minimum_premise_confidence():
    facts = (
        KnowledgeFact("A", "parent_of", "B", "fact-1", 0.9),
        KnowledgeFact("B", "sibling_of", "C", "fact-2", 1.0),
        KnowledgeFact("B", "parent_of", "D", "fact-3", 0.4),
    )
    result = compose_relation(
        facts, input_relation="parent_of", output_relation="grandparent_of",
        min_confidence=0.5,
    )
    assert result == ()


def test_uses_best_available_proof_and_is_deterministic():
    facts = (
        KnowledgeFact("A", "link", "B", "weak-a", 0.5),
        KnowledgeFact("B", "link", "C", "weak-b", 0.6),
        KnowledgeFact("A", "link", "B", "strong-a", 0.9),
        KnowledgeFact("B", "link", "C", "strong-b", 0.8),
    )
    first = compose_relation(facts, input_relation="link", output_relation="two_hop")
    again = compose_relation(tuple(reversed(facts)), input_relation="link", output_relation="two_hop")
    assert first == again
    assert len(first) == 1
    assert first[0].confidence == pytest.approx(0.8)


@pytest.mark.parametrize("confidence", [-0.1, 1.1, float("nan"), float("inf")])
def test_fact_rejects_invalid_confidence(confidence):
    with pytest.raises(ValueError):
        KnowledgeFact("A", "r", "B", "id", confidence)


def test_fact_requires_non_empty_fields():
    with pytest.raises(ValueError):
        KnowledgeFact("", "r", "B", "id")


def test_composition_rejects_duplicate_evidence_identifiers():
    facts = (
        KnowledgeFact("A", "r", "B", "same"),
        KnowledgeFact("B", "r", "C", "same"),
    )
    with pytest.raises(ValueError, match="unique"):
        compose_relation(facts, input_relation="r", output_relation="rr")


@pytest.mark.parametrize("kwargs", [
    {"input_relation": "", "output_relation": "derived"},
    {"input_relation": "r", "output_relation": ""},
    {"input_relation": "r", "output_relation": "derived", "min_confidence": 1.1},
])
def test_composition_rejects_invalid_rule_parameters(kwargs):
    with pytest.raises(ValueError):
        compose_relation((KnowledgeFact("A", "r", "B", "id"),), **kwargs)


def test_equal_confidence_proofs_choose_stable_evidence_order():
    facts = (
        KnowledgeFact("A", "r", "B", "z-first", 0.7),
        KnowledgeFact("B", "r", "C", "z-second", 0.7),
        KnowledgeFact("A", "r", "B", "a-first", 0.7),
        KnowledgeFact("B", "r", "C", "a-second", 0.7),
    )
    forward = compose_relation(facts, input_relation="r", output_relation="rr")
    reverse = compose_relation(tuple(reversed(facts)), input_relation="r", output_relation="rr")
    assert forward == reverse
    assert forward[0].evidence_ids == ("a-first", "a-second")


def test_composition_rejects_non_fact_values_cleanly():
    with pytest.raises(TypeError, match="KnowledgeFact"):
        compose_relation(("not-a-fact",), input_relation="r", output_relation="rr")


def test_composition_rejects_non_numeric_confidence_threshold():
    with pytest.raises(ValueError, match="min_confidence"):
        compose_relation(
            (KnowledgeFact("A", "r", "B", "id"),),
            input_relation="r",
            output_relation="rr",
            min_confidence="high",
        )
