from e0_foundation.e4_3_retention import run_retention_experiment


def test_sqlite_memory_retains_old_models_and_rejects_overflow(tmp_path):
    result = run_retention_experiment(tmp_path / "retention.sqlite")
    assert result["generations"] == 60
    assert result["learned_rule_models"] == 180
    assert result["retrieved_after_restart"] == 180
    assert result["exact_retention_rate"] == 1.0
    assert result["heldout_transition_accuracy"] == 1.0
    assert result["overflow_write_rejections"] == 12
    assert result["records_after_overflow"] == 180
    assert result["early_models_intact"]
    assert result["passed"]
