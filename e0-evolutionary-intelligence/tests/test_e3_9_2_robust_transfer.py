import pytest

from e0_foundation.e3_9_2_robust_transfer import (
    MODES, _case, run_e3_9_2_robust_transfer_experiment,
)


def test_clean_bridges_support_type_relation_and_operator_alignment():
    aligner = _case(3, "clean")
    assert aligner.align_type("fluid").target == "substance"
    assert aligner.align_relation("phase").target == "phase_state"
    assert aligner.align_operator("warm").target == "heat"


@pytest.mark.parametrize("mode", ["sparse", "partial", "value_corruption", "unseen"])
def test_insufficient_or_corrupted_evidence_abstains(mode):
    aligner = _case(4, mode)
    assert aligner.align_relation("phase").status == "abstain"
    assert aligner.align_operator("warm").status == "abstain"


def test_contradictory_evidence_is_ambiguous_not_confident():
    aligner = _case(5, "contradictory")
    assert aligner.align_relation("phase").status == "ambiguous"
    assert aligner.align_operator("warm").status == "abstain"


def test_full_robust_transfer_stress_experiment():
    result = run_e3_9_2_robust_transfer_experiment(seed_count=20)
    assert set(result["results"]) == set(MODES)
    assert result["acceptance_gates"]["all_passed"] is True
    assert result["false_confident_mappings"] == 0


@pytest.mark.parametrize("value", [True, 19, 0])
def test_experiment_rejects_invalid_seed_counts(value):
    with pytest.raises(ValueError):
        run_e3_9_2_robust_transfer_experiment(seed_count=value)
