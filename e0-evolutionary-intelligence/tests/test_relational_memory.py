from __future__ import annotations

import sqlite3

import pytest

from e0_foundation.reasoning import KnowledgeFact
from e0_foundation.relational_memory import RULE_VERSION, RelationalMemory


def test_asserted_facts_survive_reopening_and_are_recalled(tmp_path):
    path = tmp_path / "relational.sqlite3"
    store = RelationalMemory(path)
    store.add_fact(KnowledgeFact("A", "linked_to", "B", "e-1", 0.9))
    store.add_fact(KnowledgeFact("B", "linked_to", "C", "e-2", 0.8))

    reopened = RelationalMemory(path)
    assert reopened.find_asserted(subject="A", relation="linked_to") == (
        KnowledgeFact("A", "linked_to", "B", "e-1", 0.9),
    )


def test_two_hop_inference_persists_premises_and_rule_version(tmp_path):
    path = tmp_path / "relational.sqlite3"
    store = RelationalMemory(path)
    store.add_fact(KnowledgeFact("A", "parent_of", "B", "p-1", 0.95))
    store.add_fact(KnowledgeFact("B", "parent_of", "C", "p-2", 0.8))

    result = store.derive(input_relation="parent_of", output_relation="grandparent_of")
    assert len(result) == 1
    assert result[0].evidence_ids == ("p-1", "p-2")

    reopened = RelationalMemory(path)
    rows = reopened.derived_facts()
    assert len(rows) == 1
    assert rows[0]["subject"] == "A"
    assert rows[0]["relation"] == "grandparent_of"
    assert rows[0]["object"] == "C"
    assert (rows[0]["premise_1"], rows[0]["premise_2"]) == ("p-1", "p-2")
    assert rows[0]["rule_version"] == RULE_VERSION
    assert rows[0]["confidence"] == pytest.approx(0.8)


def test_repeated_derivation_is_idempotent(tmp_path):
    store = RelationalMemory(tmp_path / "idempotent.sqlite3")
    store.add_fact(KnowledgeFact("A", "r", "B", "one"))
    store.add_fact(KnowledgeFact("B", "r", "C", "two"))
    first = store.derive(input_relation="r", output_relation="r2")
    second = store.derive(input_relation="r", output_relation="r2")
    assert first == second
    assert len(store.derived_facts()) == 1


def test_duplicate_evidence_id_is_rejected_without_overwrite(tmp_path):
    store = RelationalMemory(tmp_path / "unique.sqlite3")
    store.add_fact(KnowledgeFact("A", "r", "B", "same"))
    with pytest.raises(sqlite3.IntegrityError):
        store.add_fact(KnowledgeFact("X", "r", "Y", "same"))
    assert store.asserted_facts() == (KnowledgeFact("A", "r", "B", "same"),)


def test_contradictory_assertions_are_preserved_not_silently_resolved(tmp_path):
    store = RelationalMemory(tmp_path / "contradiction.sqlite3")
    store.add_fact(KnowledgeFact("A", "located_in", "B", "claim-b"))
    store.add_fact(KnowledgeFact("A", "located_in", "X", "claim-x"))
    results = store.find_asserted(subject="A", relation="located_in")
    assert {fact.object for fact in results} == {"B", "X"}
    assert len(results) == 2


def test_derived_facts_are_never_reused_as_asserted_premises(tmp_path):
    store = RelationalMemory(tmp_path / "no-recursion.sqlite3")
    store.add_fact(KnowledgeFact("A", "r", "B", "ab"))
    store.add_fact(KnowledgeFact("B", "r", "C", "bc"))
    # This asserted edge would complete a second hop only if A-r2-C,
    # which is derived below, were incorrectly treated as an asserted premise.
    store.add_fact(KnowledgeFact("C", "r2", "D", "cd"))
    store.derive(input_relation="r", output_relation="r2")
    assert store.derive(input_relation="r2", output_relation="r3") == ()
    assert len(store.asserted_facts()) == 3
def test_cycle_does_not_create_self_relation(tmp_path):
    store = RelationalMemory(tmp_path / "cycle.sqlite3")
    store.add_fact(KnowledgeFact("A", "r", "B", "ab"))
    store.add_fact(KnowledgeFact("B", "r", "A", "ba"))
    assert store.derive(input_relation="r", output_relation="two_hop") == ()


def test_threshold_and_missing_premise_behaviour(tmp_path):
    store = RelationalMemory(tmp_path / "threshold.sqlite3")
    store.add_fact(KnowledgeFact("A", "r", "B", "ab", 0.9))
    store.add_fact(KnowledgeFact("B", "r", "C", "bc", 0.4))
    assert store.derive(
        input_relation="r", output_relation="two_hop", min_confidence=0.5
    ) == ()
    assert store.find_asserted(subject="Z", relation="r") == ()


def test_invalid_fact_and_threshold_fail_closed(tmp_path):
    store = RelationalMemory(tmp_path / "invalid.sqlite3")
    with pytest.raises(TypeError):
        store.add_fact("not a fact")
    with pytest.raises(ValueError):
        store.derive(input_relation="r", output_relation="r2", min_confidence=float("nan"))


def test_batch_insert_is_atomic_when_one_evidence_id_conflicts(tmp_path):
    store = RelationalMemory(tmp_path / "batch.sqlite3")
    store.add_fact(KnowledgeFact("A", "r", "B", "existing"))
    with pytest.raises(sqlite3.IntegrityError):
        store.add_facts([
            KnowledgeFact("B", "r", "C", "new"),
            KnowledgeFact("X", "r", "Y", "existing"),
        ])
    assert {fact.evidence_id for fact in store.asserted_facts()} == {"existing"}


def test_batch_insert_rejects_non_fact_values(tmp_path):
    store = RelationalMemory(tmp_path / "batch-invalid.sqlite3")
    with pytest.raises(TypeError):
        store.add_facts([KnowledgeFact("A", "r", "B", "valid"), "invalid"])
    assert store.asserted_facts() == ()


def test_competing_valid_paths_preserve_all_conclusions(tmp_path):
    store = RelationalMemory(tmp_path / "competing-paths.sqlite3")
    store.add_facts([
        KnowledgeFact("A", "link", "B", "ab", 0.9),
        KnowledgeFact("B", "link", "C", "bc", 0.8),
        KnowledgeFact("B", "link", "D", "bd", 0.7),
    ])
    derived = store.derive(input_relation="link", output_relation="two_hop")
    assert {(fact.subject, fact.object) for fact in derived} == {
        ("A", "C"), ("A", "D")
    }
    assert len(store.derived_facts()) == 2
