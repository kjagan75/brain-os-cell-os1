from e0_foundation.e4_5_independent_audit import run_independent_closure_audit


def test_e4_closes_only_when_independent_audit_passes_all_scoped_gates():
    result = run_independent_closure_audit()
    assert result["passed"]
    assert result["status"] == "closed_scoped_prototype"
    assert all(result["gates"].values())
    assert result["E4_1_reference_audit"]["reference_transition_accuracy"] == 1.0
    assert result["E4_2_metrics"]["exact_identification_rate"] == 1.0
    assert result["E4_2_metrics"]["heldout_transition_accuracy"] == 1.0
