"""E3.8 role-based symbolic abstraction and compositional transfer."""
from __future__ import annotations
from collections import Counter, defaultdict
from dataclasses import dataclass
import random
from typing import Iterable

@dataclass(frozen=True, order=True)
class EntityBinding:
    role: str
    entity_id: str
    entity_type: str
    def __post_init__(self):
        for name in ("role", "entity_id", "entity_type"):
            value = getattr(self, name)
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"{name} must be a non-empty string")

@dataclass(frozen=True, order=True)
class StateFact:
    entity_id: str
    relation: str
    value: str
    def __post_init__(self):
        for name in ("entity_id", "relation", "value"):
            value = getattr(self, name)
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"{name} must be a non-empty string")

@dataclass(frozen=True)
class TransitionExample:
    example_id: str
    action: str
    bindings: tuple[EntityBinding, ...]
    preconditions: tuple[StateFact, ...]
    effects: tuple[StateFact, ...]
    def __post_init__(self):
        if not isinstance(self.example_id, str) or not self.example_id.strip():
            raise ValueError("example_id must be non-empty")
        if not isinstance(self.action, str) or not self.action.strip():
            raise ValueError("action must be non-empty")
        if not self.bindings or any(not isinstance(x, EntityBinding) for x in self.bindings):
            raise ValueError("bindings must contain EntityBinding values")
        if any(not isinstance(x, StateFact) for x in self.preconditions + self.effects):
            raise ValueError("preconditions/effects must contain StateFact values")
        ids = [x.entity_id for x in self.bindings]
        roles = [x.role for x in self.bindings]
        if len(ids) != len(set(ids)) or len(roles) != len(set(roles)):
            raise ValueError("entity IDs and roles must each be unique")
        if any(x.entity_id not in set(ids) for x in self.preconditions + self.effects):
            raise ValueError("every fact must refer to a bound entity")

@dataclass(frozen=True)
class TransferPrediction:
    status: str
    effects: tuple[StateFact, ...] = ()
    support: int = 0
    schema_key: tuple[object, ...] | None = None

def _abstract_facts(facts: Iterable[StateFact], bindings: tuple[EntityBinding, ...]):
    role_by_id = {x.entity_id: x.role for x in bindings}
    type_by_id = {x.entity_id: x.entity_type for x in bindings}
    return tuple(sorted((role_by_id[f.entity_id], type_by_id[f.entity_id], f.relation, f.value) for f in facts))

def _schema_key(item: TransitionExample):
    return item.action, _abstract_facts(item.preconditions, item.bindings)

def _exact_key(item: TransitionExample):
    return item.action, tuple(sorted((f.entity_id, f.relation, f.value) for f in item.preconditions))

class ExactInstanceMemory:
    """Control: recall only an identical concrete action/state instance."""
    def __init__(self):
        self._memory = {}
        self._conflicts = set()
    def fit(self, examples: Iterable[TransitionExample]) -> None:
        for item in examples:
            key, effects = _exact_key(item), tuple(sorted(item.effects))
            if key in self._conflicts:
                continue
            if key in self._memory and self._memory[key] != effects:
                self._memory.pop(key, None)
                self._conflicts.add(key)
            else:
                self._memory[key] = effects
    def predict(self, query: TransitionExample) -> TransferPrediction:
        effects = self._memory.get(_exact_key(query))
        return TransferPrediction("abstain") if effects is None else TransferPrediction("predicted", effects, 1)

class AbstractSchemaMemory:
    """Learn role/type schemas; ambiguous or unsupported schemas abstain."""
    def __init__(self, *, minimum_support: int = 2):
        if isinstance(minimum_support, bool) or not isinstance(minimum_support, int) or minimum_support < 1:
            raise ValueError("minimum_support must be a positive integer")
        self.minimum_support = minimum_support
        self._votes = defaultdict(Counter)
        self._seen_examples = {}
    def fit(self, examples: Iterable[TransitionExample]) -> None:
        for item in examples:
            previous = self._seen_examples.get(item.example_id)
            if previous is not None:
                if previous != item:
                    raise ValueError("example_id replay has changed content")
                continue
            self._seen_examples[item.example_id] = item
            self._votes[_schema_key(item)][_abstract_facts(item.effects, item.bindings)] += 1
    def predict(self, query: TransitionExample) -> TransferPrediction:
        key = _schema_key(query)
        votes = self._votes.get(key)
        if not votes:
            return TransferPrediction("abstain")
        ranked = votes.most_common()
        if ranked[0][1] < self.minimum_support:
            return TransferPrediction("abstain")
        if len(ranked) > 1 and ranked[0][1] == ranked[1][1]:
            return TransferPrediction("ambiguous")
        entity_by_role = {x.role: x.entity_id for x in query.bindings}
        effects = tuple(sorted(StateFact(entity_by_role[role], relation, value)
                               for role, _type, relation, value in ranked[0][0]))
        return TransferPrediction("predicted", effects, ranked[0][1], key)

def _example(example_id, action, entity_id, entity_type, before, after):
    return TransitionExample(example_id, action, (EntityBinding("patient", entity_id, entity_type),),
        (StateFact(entity_id, "state", before),), (StateFact(entity_id, "state", after),))

def run_compositional_transfer_experiment(*, seed_count: int = 120, training_entities: int = 8):
    """Compare exact memorisation with abstract schemas on unseen entities."""
    if isinstance(seed_count, bool) or not isinstance(seed_count, int) or seed_count < 20:
        raise ValueError("seed_count must be an integer >= 20")
    if isinstance(training_entities, bool) or not isinstance(training_entities, int) or training_entities < 2:
        raise ValueError("training_entities must be an integer >= 2")
    ac = av = ec = ev = ambiguous = 0
    for seed in range(seed_count):
        rng = random.Random(20261218 + seed)
        train = []
        for i in range(training_entities):
            entity = f"train-{seed}-{i}"
            train.extend((_example(f"{entity}-warm", "warm", entity, "water", "cold", "hot"),
                          _example(f"{entity}-evaporate", "evaporate", entity, "water", "hot", "vapour")))
        abstract, exact = AbstractSchemaMemory(minimum_support=2), ExactInstanceMemory()
        abstract.fit(train)
        exact.fit(train)
        for index in range(10):
            entity = f"heldout-{seed}-{index}-{rng.randrange(1_000_000)}"
            abstract_state = exact_state = "cold"
            for action, expected_after in (("warm", "hot"), ("evaporate", "vapour")):
                # Each learner's next precondition comes from its own prior
                # predicted effect; this makes the two-step composition real.
                abstract_query = _example(
                    f"abstract-{entity}-{action}", action, entity, "water",
                    abstract_state, expected_after,
                )
                exact_query = _example(
                    f"exact-{entity}-{action}", action, entity, "water",
                    exact_state, expected_after,
                )
                prediction = abstract.predict(abstract_query)
                if prediction.status == "ambiguous":
                    ambiguous += 1
                elif prediction.status == "predicted":
                    av += 1
                    if prediction.effects == (StateFact(entity, "state", expected_after),):
                        ac += 1
                    abstract_state = prediction.effects[0].value
                prediction = exact.predict(exact_query)
                if prediction.status == "predicted":
                    ev += 1
                    if prediction.effects == (StateFact(entity, "state", expected_after),):
                        ec += 1
                    exact_state = prediction.effects[0].value
    probe = _example("unknown-probe", "teleport", "unseen-probe", "water", "cold", "space")
    unknown = AbstractSchemaMemory(minimum_support=2)
    unknown.fit([_example(f"p{i}", "warm", f"known-{i}", "water", "cold", "hot") for i in range(training_entities)])
    total = seed_count * 20
    return {
        "protocol": "E3.8 role/type abstraction and compositional transfer",
        "independent_seeds": seed_count, "training_entities_per_seed": training_entities,
        "held_out_entities_per_seed": 10, "held_out_transition_predictions": total,
        "unseen_composition": ["warm", "evaporate"],
        "abstract_schema": {"correct": ac, "covered": av, "accuracy_when_covered": ac / av if av else None,
                            "coverage": av / total, "ambiguous": ambiguous},
        "exact_instance_memory": {"correct": ec, "covered": ev, "accuracy_when_covered": ec / ev if ev else None,
                                  "coverage": ev / total},
        "unknown_action_status": unknown.predict(probe).status,
        "claim_scope": ("Synthetic symbolic variable-renaming and composition of two supplied transition schemas "
                        "across held-out entity IDs. Roles, types, relations and primitive demonstrations are supplied. "
                        "No learned ontology, natural-language semantics, causal discovery or real-world competence claim."),
        "promotion_decision": "not promoted; bounded synthetic transfer experiment",
    }


def test_schema_training_exact_replay_is_idempotent_and_changed_replay_rejected():
    model = AbstractSchemaMemory(minimum_support=2)
    first = example("same-id", "warm", "a", "cold", "hot")
    model.fit([first])
    model.fit([first])
    assert model.predict(example("query", "warm", "new", "cold", "hot")).status == "abstain"
    changed = example("same-id", "warm", "a", "cold", "frozen")
    with pytest.raises(ValueError):
        model.fit([changed])


def test_exact_memory_keeps_a_conflict_abstained_after_later_examples():
    memory = ExactInstanceMemory()
    examples = [
        example("one", "warm", "same", "cold", "hot"),
        example("two", "warm", "same", "cold", "frozen"),
        example("three", "warm", "same", "cold", "hot"),
    ]
    memory.fit(examples)
    assert memory.predict(example("query", "warm", "same", "cold", "hot")).status == "abstain"
