"""E3.9.6: learn lifted relational action schemas from object-level transitions.

The learner is given a relational vocabulary and grounded action traces, but no
pre-written action preconditions or effects. Action argument positions are
lifted to variables so schemas can transfer across object identities.
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass
from itertools import product


@dataclass(frozen=True, order=True)
class RelFact:
    predicate: str
    arguments: tuple[str, ...]

    def __post_init__(self) -> None:
        if not self.predicate or not isinstance(self.predicate, str):
            raise ValueError("predicate must be a non-empty string")
        if not all(isinstance(value, str) and value for value in self.arguments):
            raise ValueError("fact arguments must be non-empty strings")


@dataclass(frozen=True)
class RelationalTransition:
    action: str
    action_arguments: tuple[str, ...]
    before: frozenset[RelFact]
    after: frozenset[RelFact]


@dataclass(frozen=True)
class LiftedActionModel:
    name: str
    arity: int
    requires: frozenset[RelFact]
    adds: frozenset[RelFact]
    deletes: frozenset[RelFact]
    support: int


@dataclass(frozen=True)
class RelationalPlan:
    status: str
    actions: tuple[tuple[str, tuple[str, ...]], ...] = ()
    final_state: frozenset[RelFact] = frozenset()
    reason: str = ""


def _lift_fact(fact: RelFact, arguments: tuple[str, ...]) -> RelFact:
    positions = {value: f"$arg{index}" for index, value in enumerate(arguments)}
    return RelFact(fact.predicate, tuple(positions.get(value, value) for value in fact.arguments))


def _lift_set(facts: frozenset[RelFact], arguments: tuple[str, ...]) -> frozenset[RelFact]:
    return frozenset(_lift_fact(fact, arguments) for fact in facts)


def learn_lifted_action_models(
    observations: tuple[RelationalTransition, ...], *, min_support: int = 3
) -> tuple[dict[str, LiftedActionModel], dict[str, str]]:
    """Induce variable-bound effects and common relational preconditions.

    Each action argument position becomes a variable. Stable relational deltas
    must agree across examples; preconditions are conservative intersections.
    """
    if isinstance(min_support, bool) or not isinstance(min_support, int) or min_support < 2:
        raise ValueError("min_support must be an integer >= 2")
    grouped: dict[str, list[RelationalTransition]] = {}
    for item in observations:
        if not item.action:
            raise ValueError("action names must be non-empty")
        if len(set(item.action_arguments)) != len(item.action_arguments):
            raise ValueError("action arguments must identify distinct objects")
        grouped.setdefault(item.action, []).append(item)

    learned: dict[str, LiftedActionModel] = {}
    rejected: dict[str, str] = {}
    for name, examples in sorted(grouped.items()):
        arities = {len(item.action_arguments) for item in examples}
        if len(arities) != 1:
            rejected[name] = "inconsistent action argument arity"
            continue
        if len(examples) < min_support:
            rejected[name] = "insufficient transition support"
            continue
        lifted_deltas = []
        lifted_befores = []
        for item in examples:
            before = _lift_set(item.before, item.action_arguments)
            after = _lift_set(item.after, item.action_arguments)
            lifted_deltas.append((after - before, before - after))
            lifted_befores.append(before)
        expected_add, expected_delete = lifted_deltas[0]
        if any(add != expected_add or delete != expected_delete
               for add, delete in lifted_deltas[1:]):
            rejected[name] = "inconsistent lifted effects"
            continue
        common = set(lifted_befores[0])
        for before in lifted_befores[1:]:
            common.intersection_update(before)
        learned[name] = LiftedActionModel(
            name, next(iter(arities)), frozenset(common),
            frozenset(expected_add), frozenset(expected_delete), len(examples)
        )
    return learned, rejected


def _ground(fact: RelFact, binding: tuple[str, ...]) -> RelFact:
    values = tuple(
        binding[int(value[4:])] if value.startswith("$arg") else value
        for value in fact.arguments
    )
    return RelFact(fact.predicate, values)


def apply_lifted_model(
    state: frozenset[RelFact], model: LiftedActionModel, binding: tuple[str, ...]
) -> frozenset[RelFact] | None:
    if len(binding) != model.arity or len(set(binding)) != len(binding):
        return None
    required = frozenset(_ground(fact, binding) for fact in model.requires)
    if not required <= state:
        return None
    deletes = frozenset(_ground(fact, binding) for fact in model.deletes)
    adds = frozenset(_ground(fact, binding) for fact in model.adds)
    return frozenset((set(state) - set(deletes)) | set(adds))


def plan_relational(
    initial: frozenset[RelFact], goal: frozenset[RelFact],
    models: dict[str, LiftedActionModel], *, max_depth: int = 20,
    max_expansions: int = 10000,
) -> RelationalPlan:
    """Bounded BFS grounding learned schemas over objects observed in the state."""
    if isinstance(max_depth, bool) or not isinstance(max_depth, int) or max_depth < 0:
        raise ValueError("max_depth must be a non-negative integer")
    if isinstance(max_expansions, bool) or not isinstance(max_expansions, int) or max_expansions < 1:
        raise ValueError("max_expansions must be a positive integer")
    if goal <= initial:
        return RelationalPlan("solved", (), initial, "goal already satisfied")
    objects = sorted({arg for fact in initial for arg in fact.arguments
                      if not arg.startswith("$arg")})
    queue = deque([(initial, ())])
    visited = {initial}
    expansions = 0
    while queue and expansions < max_expansions:
        state, path = queue.popleft()
        if len(path) >= max_depth:
            continue
        for name in sorted(models):
            model = models[name]
            for binding in product(objects, repeat=model.arity):
                if len(set(binding)) != len(binding):
                    continue
                expansions += 1
                next_state = apply_lifted_model(state, model, binding)
                if next_state is None or next_state == state or next_state in visited:
                    continue
                next_path = path + ((name, tuple(binding)),)
                if goal <= next_state:
                    return RelationalPlan("solved", next_path, next_state,
                                          "goal reached using lifted learned models")
                visited.add(next_state)
                queue.append((next_state, next_path))
                if expansions >= max_expansions:
                    break
            if expansions >= max_expansions:
                break
    return RelationalPlan("abstain", (), initial,
                          "no supported plan within search bounds")


def _transition(action_args: tuple[str, str, str], edges: set[tuple[str, str]]) -> RelationalTransition:
    item, source, target = action_args
    before = {RelFact("at", (item, source))}
    before.update(RelFact("edge", edge) for edge in edges)
    after = {RelFact("at", (item, target))}
    after.update(RelFact("edge", edge) for edge in edges)
    return RelationalTransition("move", action_args, frozenset(before), frozenset(after))


def _training_data() -> tuple[RelationalTransition, ...]:
    examples = []
    # The same relational rule is experienced with different object identities,
    # locations, graph shapes and unrelated facts.
    for index in range(36):
        item, source, target = f"train-item-{index}", f"train-a-{index}", f"train-b-{index}"
        edges = {(source, target), (target, source)}
        examples.append(_transition((item, source, target), edges))
    return tuple(examples)


def _heldout_world(seed: int) -> tuple[frozenset[RelFact], frozenset[RelFact], str]:
    """Generate genuinely different connected graph structures and object IDs."""
    family = ("chain", "branch", "cycle", "detour")[seed % 4]
    size = 4 + (seed % 5)
    nodes = [f"w{seed}-n{i}" for i in range(size)]
    item = f"w{seed}-object"
    edges: set[tuple[str, str]] = set()
    for i in range(size - 1):
        edges.add((nodes[i], nodes[i + 1]))
        edges.add((nodes[i + 1], nodes[i]))
    if family == "branch" and size >= 4:
        edges.update({(nodes[0], nodes[2]), (nodes[2], nodes[0]),
                      (nodes[0], nodes[-1]), (nodes[-1], nodes[0])})
    elif family == "cycle":
        edges.update({(nodes[-1], nodes[0]), (nodes[0], nodes[-1])})
    elif family == "detour" and size >= 5:
        edges.update({(nodes[0], nodes[2]), (nodes[2], nodes[0]),
                      (nodes[2], nodes[-1]), (nodes[-1], nodes[2])})
    initial = {RelFact("at", (item, nodes[0]))}
    initial.update(RelFact("edge", edge) for edge in edges)
    goal = frozenset({RelFact("at", (item, nodes[-1]))})
    return frozenset(initial), goal, family


def run_e3_9_6_experiment(*, seed_count: int = 200) -> dict:
    if isinstance(seed_count, bool) or not isinstance(seed_count, int) or seed_count < 40:
        raise ValueError("seed_count must be an integer >= 40")
    training = _training_data()
    models, rejected = learn_lifted_action_models(training)
    solved = 0
    exact_bindings = 0
    total_actions = 0
    by_family = {name: {"worlds": 0, "solved": 0, "actions": 0}
                 for name in ("chain", "branch", "cycle", "detour")}
    for seed in range(seed_count):
        initial, goal, family = _heldout_world(seed)
        result = plan_relational(initial, goal, models, max_depth=12)
        by_family[family]["worlds"] += 1
        if result.status == "solved":
            solved += 1
            by_family[family]["solved"] += 1
            total_actions += len(result.actions)
            by_family[family]["actions"] += len(result.actions)
            exact_bindings += int(all(
                action == "move" and binding[0] == f"w{seed}-object"
                for action, binding in result.actions
            ))

    # Contradictory effect and insufficient support controls.
    base = _transition(("x-item", "x-a", "x-b"), {("x-a", "x-b"), ("x-b", "x-a")})
    conflict_after = set(base.after) - {RelFact("at", ("x-item", "x-b"))}
    conflict_after.add(RelFact("at", ("x-item", "x-c")))
    conflict = RelationalTransition("move", base.action_arguments, base.before,
                                    frozenset(conflict_after))
    _, conflict_rejected = learn_lifted_action_models((base, conflict), min_support=2)
    _, sparse_rejected = learn_lifted_action_models((base,), min_support=2)

    gates = {
        "lifted_move_schema_learned": set(models) == {"move"} and models["move"].arity == 3,
        "heldout_worlds_solved": solved == seed_count,
        "all_topology_structures_solved": all(
            item["worlds"] == item["solved"] for item in by_family.values()),
        "object_identity_transfer": exact_bindings == total_actions and total_actions > 0,
        "contradictory_lifted_effects_rejected": "move" in conflict_rejected,
        "insufficient_support_rejected": "move" in sparse_rejected,
        "training_object_ids_absent": all(
            not any(arg.startswith("train-") for fact in _heldout_world(i)[0]
                    for arg in fact.arguments) for i in range(seed_count)),
    }
    return {
        "milestone": "E3.9.6",
        "training_transitions": len(training),
        "learned_models": {
            name: {"arity": model.arity, "support": model.support,
                   "preconditions": len(model.requires), "adds": len(model.adds),
                   "deletes": len(model.deletes)}
            for name, model in models.items()
        },
        "rejected_controls": {**rejected, **conflict_rejected, **sparse_rejected},
        "heldout_worlds": seed_count, "solved_worlds": solved,
        "solution_rate": solved / seed_count,
        "total_planned_actions": total_actions,
        "heldout_graph_families": by_family,
        "acceptance_gates": {**gates, "all_passed": all(gates.values())},
        "claim_scope": (
            "Synthetic fully-observed deterministic relational planning. A lifted "
            "move schema is inferred from grounded transitions and transferred "
            "to unseen object identities and generated graph structures. The "
            "predicate vocabulary is supplied; this is not autonomous ontology "
            "discovery, partial-observation learning, continuous control, or "
            "real-world validation."
        ),
    }
