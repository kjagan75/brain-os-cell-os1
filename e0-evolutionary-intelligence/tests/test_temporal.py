from __future__ import annotations

import pytest

from e0_foundation.temporal import (
    SequencePatternModel,
    TemporalEvent,
    TemporalSequenceMemory,
    evaluate_next_event_predictions,
)


def events(episode_id, categories):
    return [
        TemporalEvent(episode_id, index, category, "synthetic_event")
        for index, category in enumerate(categories)
    ]


def test_temporal_sequence_memory_preserves_order_and_transitions(tmp_path):
    memory = TemporalSequenceMemory(tmp_path / "temporal.sqlite3")
    assert memory.record_sequence(events("e1", ["cold", "ice", "melt"]))
    assert [row["category"] for row in memory.events("e1")] == ["cold", "ice", "melt"]
    prediction = memory.predict_next("cold")
    assert prediction.predicted_category == "ice"
    assert prediction.support == 1
    assert prediction.confidence == 1.0


def test_temporal_sequence_exact_replay_is_idempotent_and_changed_replay_fails(tmp_path):
    memory = TemporalSequenceMemory(tmp_path / "replay.sqlite3")
    assert memory.record_sequence(events("e1", ["a", "b", "c"]))
    assert not memory.record_sequence(events("e1", ["a", "b", "c"]))
    with pytest.raises(ValueError):
        memory.record_sequence(events("e1", ["a", "c", "b"]))
    assert memory.episode_count() == 1


def test_temporal_sequence_memory_survives_restart(tmp_path):
    database = tmp_path / "restart.sqlite3"
    TemporalSequenceMemory(database).record_sequence(events("e1", ["a", "b", "c"]))
    restarted = TemporalSequenceMemory(database)
    assert [row["category"] for row in restarted.events("e1")] == ["a", "b", "c"]
    assert restarted.predict_next("b").predicted_category == "c"


def test_transition_ties_cause_abstention_not_arbitrary_choice(tmp_path):
    memory = TemporalSequenceMemory(tmp_path / "ties.sqlite3")
    memory.record_sequence(events("e1", ["start", "left"]))
    memory.record_sequence(events("e2", ["start", "right"]))
    prediction = memory.predict_next("start")
    assert prediction.predicted_category is None
    assert prediction.tied_candidates == ("left", "right")
    assert prediction.confidence == 0.5


def test_sequence_model_fits_training_only_and_evaluates_heldout():
    training = [
        ("cold", "ice", "melt"),
        ("cold", "ice", "melt"),
        ("hot", "vapour", "condense"),
    ]
    held_out = [
        ("cold", "ice", "melt"),
        ("hot", "vapour", "condense"),
    ]
    result = evaluate_next_event_predictions(training, held_out)
    assert result.training_sequences == 3
    assert result.held_out_sequences == 2
    assert result.scored_transitions == 4
    assert result.covered_transitions == 4
    assert result.correct_predictions == 4
    assert result.accuracy_when_covered == 1.0
    assert result.coverage == 1.0


def test_heldout_labels_do_not_change_fitted_predictions():
    training = [("a", "b", "c"), ("a", "b", "c"), ("x", "y")]
    first = evaluate_next_event_predictions(training, [("a", "b", "c")])
    changed = evaluate_next_event_predictions(training, [("a", "q", "r")])
    # The forecast for the same prefix ("a") must not depend on the
    # held-out next-event label. Later prefixes differ because the held-out
    # sequence itself differs, so those later predictions are not comparable.
    assert first.predictions[0]["previous_category"] == changed.predictions[0]["previous_category"] == "a"
    assert first.predictions[0]["predicted_next_category"] == (
        changed.predictions[0]["predicted_next_category"]
    )


def test_unknown_prefix_abstains_and_coverage_is_reported():
    result = evaluate_next_event_predictions(
        [("a", "b"), ("a", "b")],
        [("unknown", "z")],
    )
    assert result.covered_transitions == 0
    assert result.coverage == 0.0
    assert result.accuracy_when_covered is None
    assert result.predictions[0]["abstained"] is True


def test_sequence_event_validation_rejects_bad_positions_and_confidence():
    with pytest.raises(ValueError):
        TemporalEvent("e1", -1, "cold", "sensor")
    with pytest.raises(ValueError):
        TemporalEvent("e1", 0, "cold", "sensor", float("nan"))
    with pytest.raises(ValueError):
        TemporalEvent("e1", 0, "", "sensor")


def test_sequence_record_requires_contiguous_positions_and_single_episode(tmp_path):
    memory = TemporalSequenceMemory(tmp_path / "invalid.sqlite3")
    with pytest.raises(ValueError):
        memory.record_sequence([
            TemporalEvent("e1", 0, "a", "sensor"),
            TemporalEvent("e1", 2, "b", "sensor"),
        ])
    with pytest.raises(ValueError):
        memory.record_sequence([
            TemporalEvent("e1", 0, "a", "sensor"),
            TemporalEvent("e2", 1, "b", "sensor"),
        ])
    assert memory.episode_count() == 0


def test_sequence_model_rejects_empty_training_or_heldout_and_bad_categories():
    with pytest.raises(ValueError):
        evaluate_next_event_predictions([], [("a", "b")])
    with pytest.raises(ValueError):
        evaluate_next_event_predictions([("a", "b")], [])
    model = SequencePatternModel()
    with pytest.raises(ValueError):
        model.fit([("a", "")])


def test_frequent_sequence_miner_counts_episode_support_not_repetitions():
    from e0_foundation.temporal import FrequentSequenceMiner

    miner = FrequentSequenceMiner(min_support=2, min_length=2, max_length=3)
    miner.fit([
        ("a", "b", "a", "b"),
        ("a", "b", "c"),
        ("x", "y"),
    ])
    pattern = next(item for item in miner.patterns if item.categories == ("a", "b"))
    assert pattern.episode_support == 2
    assert pattern.episode_count == 3
    assert pattern.support_fraction == pytest.approx(2 / 3)


def test_frequent_pattern_evaluation_uses_training_only_and_scores_heldout():
    from e0_foundation.temporal import evaluate_frequent_patterns

    training = [
        ("cold", "ice", "melt"),
        ("cold", "ice", "melt"),
        ("hot", "vapour", "condense"),
        ("hot", "vapour", "condense"),
    ]
    held_out = [
        ("cold", "ice", "melt"),
        ("cold", "ice", "melt"),
        ("hot", "vapour", "condense"),
        ("hot", "vapour", "condense"),
    ]
    result = evaluate_frequent_patterns(training, held_out)
    assert result.true_positive_patterns == result.held_out_frequent_pattern_count
    assert result.false_positive_patterns == 0
    assert result.missed_patterns == 0
    assert result.precision == 1.0
    assert result.recall == 1.0
    assert result.f1 == 1.0


def test_changing_heldout_patterns_does_not_change_discovered_training_patterns():
    from e0_foundation.temporal import evaluate_frequent_patterns

    training = [("a", "b", "c"), ("a", "b", "c"), ("x", "y", "z")]
    first = evaluate_frequent_patterns(training, [("a", "b", "c"), ("a", "b", "c")])
    changed = evaluate_frequent_patterns(training, [("q", "r", "s"), ("q", "r", "s")])
    assert first.discovered_patterns == changed.discovered_patterns


def test_frequent_pattern_miner_rejects_invalid_configuration():
    from e0_foundation.temporal import FrequentSequenceMiner

    with pytest.raises(ValueError):
        FrequentSequenceMiner(min_support=0)
    with pytest.raises(ValueError):
        FrequentSequenceMiner(min_length=1)
    with pytest.raises(ValueError):
        FrequentSequenceMiner(min_length=4, max_length=3)
    with pytest.raises(ValueError):
        FrequentSequenceMiner(min_support=True)
