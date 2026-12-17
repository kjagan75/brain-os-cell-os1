from __future__ import annotations

import pytest

from e0_foundation.development import Observation
from e0_foundation.world_model import WorldModelMemory


def cold_episode():
    return [
        Observation("cold-1", "water", "temperature", "below_freezing", "sensor", 0.9),
        Observation("cold-1", "water", "state", "ice", "sensor", 0.95),
    ]


def hot_episode():
    return [
        Observation("hot-1", "water", "temperature", "above_boiling", "sensor", 0.9),
        Observation("hot-1", "water", "state", "vapour", "sensor", 0.95),
    ]


def test_world_model_is_versioned_and_preserves_observed_provenance(tmp_path):
    model = WorldModelMemory(tmp_path / "world.sqlite3")
    assert model.current_version() == 0
    assert model.ingest_episode(cold_episode())
    assert model.current_version() == 1
    belief = model.belief("water", "state", context={"temperature": "below_freezing"})
    assert belief.status == "known"
    assert belief.values == ("ice",)
    assert belief.evidence[0]["evidence_source"] == "sensor"
    assert belief.evidence[0]["confidence"] == 0.95
    assert belief.evidence[0]["episode_id"] == "cold-1"


def test_world_model_preserves_context_free_conflicts_without_choosing(tmp_path):
    model = WorldModelMemory(tmp_path / "conflicts.sqlite3")
    model.ingest_episode(cold_episode())
    model.ingest_episode(hot_episode())
    belief = model.belief("water", "state")
    assert belief.status == "ambiguous"
    assert belief.values == ("ice", "vapour")
    assert len(belief.evidence) == 2
    assert model.summary()["ambiguous_subject_relations"] == 2


def test_context_specific_queries_disambiguate_observed_state(tmp_path):
    model = WorldModelMemory(tmp_path / "context.sqlite3")
    model.ingest_episode(cold_episode())
    model.ingest_episode(hot_episode())
    cold = model.belief("water", "state", context={"temperature": "below_freezing"})
    hot = model.belief("water", "state", context={"temperature": "above_boiling"})
    assert cold.values == ("ice",)
    assert hot.values == ("vapour",)


def test_world_model_exact_episode_replay_is_idempotent_and_changed_replay_fails(tmp_path):
    model = WorldModelMemory(tmp_path / "replay.sqlite3")
    assert model.ingest_episode(cold_episode())
    assert not model.ingest_episode(cold_episode())
    changed = [
        Observation("cold-1", "water", "temperature", "below_freezing", "sensor", 0.9),
        Observation("cold-1", "water", "state", "liquid", "sensor", 0.95),
    ]
    with pytest.raises(ValueError):
        model.ingest_episode(changed)
    assert model.current_version() == 1


def test_world_model_historical_version_remains_queryable(tmp_path):
    model = WorldModelMemory(tmp_path / "history.sqlite3")
    model.ingest_episode(cold_episode())
    first_version = model.current_version()
    model.ingest_episode(hot_episode())
    assert model.belief("water", "state", version=first_version).values == ("ice",)
    assert model.belief("water", "state").values == ("ice", "vapour")


def test_world_model_rejects_mixed_episodes_and_invalid_versions(tmp_path):
    model = WorldModelMemory(tmp_path / "invalid.sqlite3")
    with pytest.raises(ValueError):
        model.ingest_episode([
            Observation("a", "water", "state", "ice", "sensor"),
            Observation("b", "water", "state", "vapour", "sensor"),
        ])
    with pytest.raises(ValueError):
        model.belief("water", "state", version=1)
    assert model.current_version() == 0


def test_world_model_does_not_accept_derived_association_as_observation(tmp_path):
    model = WorldModelMemory(tmp_path / "only-observed.sqlite3")
    with pytest.raises(TypeError):
        model.ingest_episode([{"subject": "water", "relation": "causes", "value": "ice"}])
    assert model.summary()["observed_facts"] == 0
