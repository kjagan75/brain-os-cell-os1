from e0_foundation.e4_developmental_validation import (
    generate_world, learn_rule, run_e4_validation,
)


def test_independent_worlds_have_distinct_rule_vocabularies_and_exact_learning():
    first, second = generate_world(7101), generate_world(7102)
    assert first.features != second.features
    assert {r.action for r in first.rules}.isdisjoint({r.action for r in second.rules})
    result = run_e4_validation()
    assert result["E4_1_unfamiliar_rules"]["passed"]


def test_insufficient_evidence_abstains():
    world = generate_world(7103)
    action = world.rules[0].action
    rows = tuple(x for x in world.demonstrations if x.action == action)
    assert learn_rule(action, rows[:2], min_support=4) is None


def test_evidence_efficiency_is_measured_by_heldout_meta_learning():
    result = run_e4_validation()
    assert result["E4_2_learning_efficiency"]["calibration_generations"] == 24
    assert result["E4_2_learning_efficiency"]["heldout_generations"] == 60
    assert result["E4_2_learning_efficiency"]["status"] == "passed_scoped"
    assert result["E4_2_learning_efficiency"]["passed"]


def test_retention_and_conflict_controls():
    result = run_e4_validation()
    assert result["E4_3_retention_transfer"]["passed"]
    assert result["E4_3_retention_transfer"]["retrieved_after_restart"] == 180
    assert result["E4_3_retention_transfer"]["overflow_write_rejections"] == 12
    assert result["E4_4_adversarial_failure"]["passed"]
    assert result["E4_4_adversarial_failure"]["plausibly_corrupted_observations"]["abstention_rate"] == 1.0
    assert result["E4_4_adversarial_failure"]["out_of_family_distribution_shift"]["abstention_rate"] == 1.0
    assert result["E4_5_closure"]["status"] == "candidate_for_independent_signoff"
