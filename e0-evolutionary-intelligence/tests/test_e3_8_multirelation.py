from __future__ import annotations
import pytest
from e0_foundation.e3_8_multirelation import run_multi_relation_compositional_transfer

def test_multi_relation_transfer_composes_three_operators_on_held_out_entities():
    result = run_multi_relation_compositional_transfer(seed_count=20)
    total = result["held_out_composed_operator_predictions"]
    assert total == 60
    assert result["abstract_schema"]["covered"] == total
    assert result["abstract_schema"]["correct"] == total
    assert result["abstract_schema"]["coverage"] == 1.0
    assert result["exact_instance_memory"]["covered"] == 0
    assert result["changed_relation_probe_status"] == "abstain"
    assert result["unknown_action_probe_status"] == "abstain"
    assert result["unseen_task_family_probe_status"] == "abstain"

def test_multi_relation_transfer_is_deterministic():
    assert run_multi_relation_compositional_transfer(seed_count=20) == run_multi_relation_compositional_transfer(seed_count=20)

@pytest.mark.parametrize("seed_count", [1, 0, True])
def test_multi_relation_transfer_rejects_invalid_seed_counts(seed_count):
    with pytest.raises(ValueError):
        run_multi_relation_compositional_transfer(seed_count=seed_count)
