from e0_foundation.e4_4_adversarial import run_adversarial_experiment


def test_adversarial_evidence_and_distribution_shift_cause_abstention():
    result = run_adversarial_experiment()
    assert result["plausibly_corrupted_observations"]["tasks"] == 90
    assert result["plausibly_corrupted_observations"]["abstention_rate"] == 1.0
    assert result["spurious_correlation"]["ambiguity_detected"]
    assert result["spurious_correlation"]["active_query_resolved"]
    assert result["out_of_family_distribution_shift"]["abstention_rate"] == 1.0
    assert result["insufficient_evidence_abstention"]
    assert result["contradictory_evidence_abstention"]
    assert result["passed"]
