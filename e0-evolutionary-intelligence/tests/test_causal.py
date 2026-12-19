from __future__ import annotations

import pytest

from e0_foundation.causal import (
    InterventionTrial,
    estimate_paired_intervention_effect,
    intervention_study_report,
    simulate_randomized_intervention_study,
)


def test_randomized_matched_pair_estimator_recovers_clear_effect():
    trials = []
    for index in range(10):
        trials.extend([
            InterventionTrial(f"t{index}", f"p{index}", "same", True, True),
            InterventionTrial(f"c{index}", f"p{index}", "same", False, False),
        ])
    result = estimate_paired_intervention_effect(trials)
    assert result.average_treatment_effect == 1.0
    assert result.confidence_interval_95 == (1.0, 1.0)
    assert result.discordant_pairs == 10


def test_observational_data_is_rejected_as_causal_evidence():
    trials = [
        InterventionTrial("t1", "p1", "same", True, True, "observational"),
        InterventionTrial("c1", "p1", "same", False, False, "observational"),
        InterventionTrial("t2", "p2", "same", True, True, "observational"),
        InterventionTrial("c2", "p2", "same", False, False, "observational"),
    ]
    with pytest.raises(ValueError, match="randomized"):
        estimate_paired_intervention_effect(trials)


def test_matched_pair_context_and_membership_are_enforced():
    with pytest.raises(ValueError, match="same context"):
        estimate_paired_intervention_effect([
            InterventionTrial("t1", "p1", "a", True, True),
            InterventionTrial("c1", "p1", "b", False, False),
            InterventionTrial("t2", "p2", "a", True, True),
            InterventionTrial("c2", "p2", "a", False, False),
        ])
    with pytest.raises(ValueError, match="one treated"):
        estimate_paired_intervention_effect([
            InterventionTrial("t1", "p1", "a", True, True),
            InterventionTrial("t2", "p1", "a", True, False),
            InterventionTrial("t3", "p2", "a", True, True),
            InterventionTrial("c3", "p2", "a", False, False),
        ])


def test_duplicate_trial_ids_and_too_few_pairs_are_rejected():
    with pytest.raises(ValueError):
        estimate_paired_intervention_effect([
            InterventionTrial("same", "p1", "a", True, True),
            InterventionTrial("same", "p1", "a", False, False),
            InterventionTrial("t2", "p2", "a", True, True),
            InterventionTrial("c2", "p2", "a", False, False),
        ])
    with pytest.raises(ValueError):
        estimate_paired_intervention_effect([
            InterventionTrial("t1", "p1", "a", True, True),
            InterventionTrial("c1", "p1", "a", False, False),
        ])


def test_seeded_intervention_study_is_reproducible_and_reports_uncertainty():
    first = simulate_randomized_intervention_study(seed=41, pair_count=200)
    again = simulate_randomized_intervention_study(seed=41, pair_count=200)
    assert first == again
    result = estimate_paired_intervention_effect(first)
    assert result.paired_trials == 200
    lower, upper = result.confidence_interval_95
    assert lower <= result.average_treatment_effect <= upper
    assert -1.0 <= lower <= upper <= 1.0


def test_study_report_keeps_simulated_claim_scope_explicit():
    result = intervention_study_report(seed=9, pair_count=20)
    assert result["design"] == "synthetic randomized matched pairs"
    assert result["stipulated_effect"] == 0.3
    assert result["estimated_effect"]["paired_trials"] == 20
    assert "no passive causal discovery" in result["claim_scope"]


@pytest.mark.parametrize("kwargs", [
    {"seed": -1},
    {"pair_count": 1},
    {"baseline_success_probability": 1.2},
    {"treated_success_probability": float("nan")},
])
def test_intervention_simulator_rejects_invalid_design(kwargs):
    parameters = {"seed": 1, **kwargs}
    with pytest.raises(ValueError):
        simulate_randomized_intervention_study(**parameters)
