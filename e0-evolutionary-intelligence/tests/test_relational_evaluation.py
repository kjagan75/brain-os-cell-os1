from __future__ import annotations

import pytest

from e0_foundation.relational_evaluation import evaluate_held_out_graphs


def test_held_out_graph_evaluation_distinguishes_direct_recall_from_composition():
    result = evaluate_held_out_graphs(seed_count=5, cases_per_seed=4)
    assert result["positive_queries"] == 20
    assert result["negative_queries"] == 20
    direct = result["direct_asserted_recall"]
    inferred = result["two_hop_inference"]
    assert direct["recall"] == 0.0
    assert inferred["recall"] == 1.0
    assert inferred["precision"] == 1.0
    assert inferred["specificity"] == 1.0
    assert inferred["f1"] == 1.0
    assert result["rule_learned"] is False
    assert result["semantic_understanding_tested"] is False


def test_held_out_graph_evaluation_is_deterministic():
    assert evaluate_held_out_graphs(seed_count=3, cases_per_seed=2) == (
        evaluate_held_out_graphs(seed_count=3, cases_per_seed=2)
    )


@pytest.mark.parametrize("kwargs", [
    {"seed_count": 1},
    {"seed_count": 0},
    {"seed_count": True},
    {"cases_per_seed": 0},
    {"cases_per_seed": False},
])
def test_held_out_graph_evaluation_rejects_invalid_design(kwargs):
    with pytest.raises(ValueError):
        evaluate_held_out_graphs(**kwargs)
