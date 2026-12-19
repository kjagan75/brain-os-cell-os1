"""E3.8 multi-relation, multi-entity compositional transfer benchmark."""
from __future__ import annotations

import random
from .e3_8_transfer import (
    AbstractSchemaMemory, EntityBinding, ExactInstanceMemory,
    StateFact, TransitionExample,
)


def _bindings(agent_id: str, door_id: str):
    return (
        EntityBinding("actor", agent_id, "person"),
        EntityBinding("target", door_id, "door"),
    )


def _operator(example_id: str, action: str, agent_id: str, door_id: str):
    bindings = _bindings(agent_id, door_id)
    if action == "unlock":
        pre = (StateFact(agent_id, "has_key", "true"), StateFact(door_id, "locked", "true"))
        effects = (StateFact(door_id, "locked", "false"),)
    elif action == "open":
        pre = (StateFact(agent_id, "at_door", "true"), StateFact(door_id, "locked", "false"))
        effects = (StateFact(door_id, "open", "true"),)
    elif action == "cross":
        pre = (StateFact(agent_id, "at_door", "true"), StateFact(door_id, "open", "true"))
        effects = (StateFact(agent_id, "location", "inside"),)
    else:
        raise ValueError("unknown operator")
    return TransitionExample(example_id, action, bindings, pre, effects)


def _apply(state: set[StateFact], effects: tuple[StateFact, ...]):
    for effect in effects:
        obsolete = {fact for fact in state
                    if fact.entity_id == effect.entity_id and fact.relation == effect.relation}
        state.difference_update(obsolete)
        state.add(effect)


def _evaluate_chain(memory, agent_id: str, door_id: str, initial_state: set[StateFact]):
    state = set(initial_state)
    covered = correct = blocked = ambiguous = 0
    for action in ("unlock", "open", "cross"):
        query = _operator(f"heldout-{agent_id}-{action}", action, agent_id, door_id)
        if not set(query.preconditions).issubset(state):
            blocked += 1
            break
        prediction = memory.predict(query)
        if prediction.status == "ambiguous":
            ambiguous += 1
            break
        if prediction.status != "predicted":
            break
        covered += 1
        if prediction.effects == query.effects:
            correct += 1
        _apply(state, prediction.effects)
    return covered, correct, blocked, ambiguous


def run_multi_relation_compositional_transfer(*, seed_count: int = 120):
    if isinstance(seed_count, bool) or not isinstance(seed_count, int) or seed_count < 20:
        raise ValueError("seed_count must be an integer >= 20")
    abstract_covered = abstract_correct = exact_covered = exact_correct = 0
    blocked = ambiguous = 0
    for seed in range(seed_count):
        rng = random.Random(20500000 + seed)
        training = []
        # Two independent entity bindings per operator provide the support
        # required to learn a role/type schema rather than memorise an instance.
        for index in range(2):
            agent = f"train-agent-{seed}-{index}-{rng.randrange(1_000_000)}"
            door = f"train-door-{seed}-{index}-{rng.randrange(1_000_000)}"
            for action in ("unlock", "open", "cross"):
                training.append(_operator(f"train-{seed}-{index}-{action}", action, agent, door))
        abstract = AbstractSchemaMemory(minimum_support=2)
        exact = ExactInstanceMemory()
        abstract.fit(training)
        exact.fit(training)

        agent = f"heldout-agent-{seed}-{rng.randrange(1_000_000)}"
        door = f"heldout-door-{seed}-{rng.randrange(1_000_000)}"
        initial = {
            StateFact(agent, "has_key", "true"),
            StateFact(agent, "at_door", "true"),
            StateFact(door, "locked", "true"),
        }
        a = _evaluate_chain(abstract, agent, door, initial)
        e = _evaluate_chain(exact, agent, door, initial)
        abstract_covered += a[0]
        abstract_correct += a[1]
        blocked += a[2]
        ambiguous += a[3]
        exact_covered += e[0]
        exact_correct += e[1]

    probe_agent, probe_door = "probe-agent", "probe-door"
    known = AbstractSchemaMemory(minimum_support=2)
    for i in range(2):
        known.fit([_operator(f"probe-train-{i}-{action}", action,
                             f"known-agent-{i}", f"known-door-{i}")
                   for action in ("unlock", "open", "cross")])
    changed_relation = TransitionExample(
        "changed-relation-probe", "open", _bindings(probe_agent, probe_door),
        (StateFact(probe_agent, "at_door", "true"),
         StateFact(probe_door, "jammed", "false")),
        (StateFact(probe_door, "open", "true"),),
    )
    unknown_action = TransitionExample(
        "unknown-action-probe", "teleport", _bindings(probe_agent, probe_door),
        (StateFact(probe_agent, "at_door", "true"),),
        (StateFact(probe_agent, "location", "elsewhere"),),
    )
    container_bindings = (
        EntityBinding("actor", "container-probe-agent", "person"),
        EntityBinding("target", "container-probe", "container"),
    )
    unseen_family = TransitionExample(
        "unseen-family-probe", "unseal", container_bindings,
        (StateFact("container-probe-agent", "has_code", "true"),
         StateFact("container-probe", "sealed", "true")),
        (StateFact("container-probe", "sealed", "false"),),
    )
    total = seed_count * 3
    return {
        "protocol": "E3.8 multi-entity relational composition transfer",
        "independent_seeds": seed_count,
        "training_entity_pairs_per_seed": 2,
        "held_out_entity_pairs_per_seed": 1,
        "held_out_composed_operator_predictions": total,
        "unseen_composition": ["unlock", "open", "cross"],
        "abstract_schema": {
            "correct": abstract_correct, "covered": abstract_covered,
            "accuracy_when_covered": abstract_correct / abstract_covered if abstract_covered else None,
            "coverage": abstract_covered / total,
            "blocked_after_missing_precondition": blocked,
            "ambiguous": ambiguous,
        },
        "exact_instance_memory": {
            "correct": exact_correct, "covered": exact_covered,
            "accuracy_when_covered": exact_correct / exact_covered if exact_covered else None,
            "coverage": exact_covered / total,
        },
        "changed_relation_probe_status": known.predict(changed_relation).status,
        "unknown_action_probe_status": known.predict(unknown_action).status,
        "unseen_task_family_probe_status": known.predict(unseen_family).status,
        "claim_scope": ("Synthetic three-operator composition over two entity roles and multiple relations. "
                        "Primitive operators and ontology are supplied; only entity bindings and operator "
                        "composition are held out. No arbitrary grammar induction or real-world competence claim."),
        "promotion_decision": "not promoted; bounded multi-relation transfer experiment",
    }
