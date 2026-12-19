from __future__ import annotations

import pytest

from e0_foundation.development import (
    DevelopmentalLearner,
    DevelopmentalMemory,
    Observation,
    ObservationClassifier,
)


def classifier():
    return ObservationClassifier({
        "temperature": "temperature_condition",
        "state": "material_state",
        "duration": "time_condition",
    })


def episode(episode_id, *, temperature="below_freezing", state="ice"):
    return [
        Observation(episode_id, "water", "temperature", temperature, "synthetic_sensor"),
        Observation(episode_id, "water", "state", state, "synthetic_sensor"),
    ]


def test_observation_is_classified_by_explicit_rule_only():
    rules = classifier()
    known = rules.classify(episode("e1")[0])
    unknown = rules.classify(
        Observation("e1", "water", "colour", "clear", "synthetic_sensor")
    )
    assert known.category == "temperature_condition"
    assert unknown.category == "unclassified"


def test_repeated_episode_association_is_counted_once_per_episode(tmp_path):
    memory = DevelopmentalMemory(tmp_path / "development.sqlite3")
    learner = DevelopmentalLearner(classifier(), memory)
    assert learner.observe_episode(episode("e1"))
    # Repeated observation of the same feature inside one episode must not inflate support.
    repeated = episode("e2") + episode("e2")[:1]
    assert learner.observe_episode(repeated)
    associations = memory.associations()
    relation = next(
        item for item in associations
        if item.category_a == "material_state"
        and item.category_b == "temperature_condition"
    )
    assert relation.episode_support == 2
    assert relation.source_episode_count == 2
    assert relation.conditional_frequency == 1.0


def test_episode_memory_survives_restart_and_exact_replay_is_idempotent(tmp_path):
    database = tmp_path / "restart.sqlite3"
    first = DevelopmentalLearner(classifier(), DevelopmentalMemory(database))
    assert first.observe_episode(episode("e1"))
    assert not first.observe_episode(episode("e1"))
    restarted = DevelopmentalMemory(database)
    assert restarted.episode_count() == 1
    assert len(restarted.observations("e1")) == 2
    assert restarted.associations()[0].episode_support == 1


def test_changed_replay_with_same_episode_id_is_rejected(tmp_path):
    learner = DevelopmentalLearner(classifier(), DevelopmentalMemory(tmp_path / "conflict.sqlite3"))
    assert learner.observe_episode(episode("e1"))
    with pytest.raises(ValueError):
        learner.observe_episode(episode("e1", state="steam"))


def test_episode_batch_is_atomic_for_invalid_mixed_episode_ids(tmp_path):
    learner = DevelopmentalLearner(classifier(), DevelopmentalMemory(tmp_path / "atomic.sqlite3"))
    observations = episode("e1") + episode("e2")
    with pytest.raises(ValueError):
        learner.observe_episode(observations)
    assert learner.memory.episode_count() == 0
    assert learner.memory.observations() == []


def test_unclassified_features_do_not_create_category_associations(tmp_path):
    learner = DevelopmentalLearner(classifier(), DevelopmentalMemory(tmp_path / "unknown.sqlite3"))
    learner.observe_episode([
        Observation("e1", "water", "temperature", "cold", "sensor"),
        Observation("e1", "water", "unknown_signal", "x", "sensor"),
    ])
    assert learner.memory.associations() == []


def test_observation_validation_rejects_bad_confidence_and_missing_fields():
    with pytest.raises(ValueError):
        Observation("e1", "water", "state", "ice", "sensor", float("nan"))
    with pytest.raises(ValueError):
        Observation("e1", "water", "state", "ice", "sensor", 1.1)
    with pytest.raises(ValueError):
        Observation("", "water", "state", "ice", "sensor")


def test_association_support_filter_is_validated(tmp_path):
    memory = DevelopmentalMemory(tmp_path / "support.sqlite3")
    with pytest.raises(ValueError):
        memory.associations(minimum_support=0)
    with pytest.raises(ValueError):
        memory.associations(minimum_support=True)
