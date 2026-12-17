"""E3.9.5: learn action effects from transitions and plan in held-out worlds.

The learner receives only observed before/action/after transitions. It does not
receive the benchmark's action preconditions or effects. Inconsistent effects
cause abstention rather than a guessed model.
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass


@dataclass(frozen=True, order=True)
class Fact:
    predicate: str
    value: str


@dataclass(frozen=True)
class Transition:
    action: str
    before: frozenset[Fact]
    after: frozenset[Fact]


@dataclass(frozen=True)
class ActionModel:
    name: str
    requires: frozenset[Fact]
    adds: frozenset[Fact]
    deletes: frozenset[Fact]
    support: int


@dataclass(frozen=True)
class Plan:
    status: str
    actions: tuple[str, ...] = ()
    final_state: frozenset[Fact] = frozenset()
    reason: str = ""


def learn_action_models(
    observations: tuple[Transition, ...], *, min_support: int = 5
) -> tuple[dict[str, ActionModel], dict[str, str]]:
    """Infer stable action effects and shared positive preconditions per action."""
    if isinstance(min_support, bool) or not isinstance(min_support, int) or min_support < 2:
        raise ValueError("min_support must be an integer >= 2")
    grouped: dict[str, list[Transition]] = {}
    for item in observations:
        if not item.action:
            raise ValueError("action names must be non-empty")
        grouped.setdefault(item.action, []).append(item)

    models: dict[str, ActionModel] = {}
    rejected: dict[str, str] = {}
    for name, examples in sorted(grouped.items()):
        if len(examples) < min_support:
            rejected[name] = "insufficient transition support"
            continue
        deltas = [(e.after - e.before, e.before - e.after) for e in examples]
        expected_add, expected_delete = deltas[0]
        if any(add != expected_add or delete != expected_delete
               for add, delete in deltas[1:]):
            rejected[name] = "inconsistent observed effects"
            continue
        # Only facts present before every observed execution are treated as
        # positive preconditions. This is deliberately conservative.
        common_preconditions = set(examples[0].before)
        for example in examples[1:]:
            common_preconditions.intersection_update(example.before)
        models[name] = ActionModel(
            name, frozenset(common_preconditions), frozenset(expected_add),
            frozenset(expected_delete), len(examples)
        )
    return models, rejected


def apply_model(state: frozenset[Fact], model: ActionModel) -> frozenset[Fact] | None:
    if not model.requires <= state:
        return None
    return frozenset((set(state) - set(model.deletes)) | set(model.adds))


def plan_with_learned_model(
    initial: frozenset[Fact], goal: frozenset[Fact],
    models: dict[str, ActionModel], *, max_depth: int = 8
) -> Plan:
    """Bounded BFS over learned action models; unknown/unsupported actions are absent."""
    if isinstance(max_depth, bool) or not isinstance(max_depth, int) or max_depth < 0:
        raise ValueError("max_depth must be a non-negative integer")
    if goal <= initial:
        return Plan("solved", (), initial, "goal already satisfied")
    queue = deque([(initial, ())])
    visited = {initial}
    ordered = tuple(models[name] for name in sorted(models))
    while queue:
        state, path = queue.popleft()
        if len(path) >= max_depth:
            continue
        for model in ordered:
            next_state = apply_model(state, model)
            if next_state is None or next_state == state or next_state in visited:
                continue
            next_path = path + (model.name,)
            if goal <= next_state:
                return Plan("solved", next_path, next_state, "goal reached using learned effects")
            visited.add(next_state)
            queue.append((next_state, next_path))
    return Plan("abstain", (), initial, "no supported plan from learned action models")


def _training_observations(seed_count: int = 24) -> tuple[Transition, ...]:
    """Synthetic interaction traces; the learner sees only state transitions."""
    examples: list[Transition] = []
    for i in range(seed_count):
        noise = Fact("context", f"training-{i}")
        # The invariant preconditions and effect deltas recur across examples;
        # unrelated context facts vary and must not enter the learned model.
        traces = (
            ("energise", {Fact("battery", "charged"), noise},
             {Fact("battery", "charged"), noise, Fact("power", "on")}),
            ("release", {Fact("power", "on"), Fact("latch", "locked"), noise},
             {Fact("power", "on"), Fact("latch", "unlocked"), noise}),
            ("traverse", {Fact("latch", "unlocked"), Fact("position", "entry"), noise},
             {Fact("latch", "unlocked"), Fact("position", "exit"), noise}),
        )
        for action, before, after in traces:
            examples.append(Transition(action, frozenset(before), frozenset(after)))
    return tuple(examples)


def _held_out_world(seed: int) -> tuple[frozenset[Fact], frozenset[Fact], str]:
    """Four distinct topology contexts; no training context label is reused."""
    family = ("chain", "branch", "loop", "detour")[seed % 4]
    initial = frozenset({
        Fact("battery", "charged"), Fact("latch", "locked"),
        Fact("position", "entry"), Fact("topology", family),
        Fact("world_id", f"heldout-{seed}"),
    })
    goal = frozenset({Fact("power", "on"), Fact("latch", "unlocked"),
                      Fact("position", "exit")})
    return initial, goal, family


def run_e3_9_5_experiment(*, seed_count: int = 200) -> dict:
    if isinstance(seed_count, bool) or not isinstance(seed_count, int) or seed_count < 50:
        raise ValueError("seed_count must be an integer >= 50")
    learned, rejected = learn_action_models(_training_observations())
    solved = 0
    exact_plans = 0
    by_family = {name: {"episodes": 0, "solved": 0}
                 for name in ("chain", "branch", "loop", "detour")}
    for seed in range(seed_count):
        initial, goal, family = _held_out_world(seed)
        result = plan_with_learned_model(initial, goal, learned, max_depth=5)
        by_family[family]["episodes"] += 1
        if result.status == "solved":
            solved += 1
            by_family[family]["solved"] += 1
            exact_plans += int(result.actions == ("energise", "release", "traverse"))

    # Negative controls: inconsistent action outcomes and under-supported
    # actions must not be promoted into the world model.
    conflict = (
        Transition("unstable", frozenset({Fact("ready", "yes")}),
                   frozenset({Fact("ready", "yes"), Fact("result", "a")})),
        Transition("unstable", frozenset({Fact("ready", "yes")}),
                   frozenset({Fact("ready", "yes"), Fact("result", "b")})),
    )
    sparse = (Transition("rare", frozenset({Fact("x", "1")}),
                         frozenset({Fact("x", "1"), Fact("y", "1")}),)
              ,)
    _, conflict_rejected = learn_action_models(conflict, min_support=2)
    _, sparse_rejected = learn_action_models(sparse, min_support=2)
    gates = {
        "all_action_families_learned": set(learned) == {"energise", "release", "traverse"},
        "all_heldout_worlds_solved": solved == seed_count,
        "all_plans_match_expected_composition": exact_plans == seed_count,
        "all_topology_families_solved": all(
            item["episodes"] == item["solved"] for item in by_family.values()),
        "inconsistent_effects_rejected": "unstable" in conflict_rejected,
        "insufficient_support_rejected": "rare" in sparse_rejected,
        "training_context_not_reused": all(
            not any(f.predicate == "context" for f in _held_out_world(i)[0])
            for i in range(seed_count)),
    }
    return {
        "milestone": "E3.9.5", "training_transitions": 72,
        "learned_action_models": sorted(learned),
        "rejected_training_actions": {**rejected, **conflict_rejected, **sparse_rejected},
        "heldout_worlds": seed_count, "heldout_topology_families": by_family,
        "solved_worlds": solved, "exact_composition_plans": exact_plans,
        "solution_rate": solved / seed_count,
        "acceptance_gates": {**gates, "all_passed": all(gates.values())},
        "claim_scope": (
            "Synthetic symbolic transition learning: stable effects and shared "
            "positive preconditions are inferred from 72 observed transitions, "
            "then composed by bounded search in four held-out topology-labelled "
            "contexts. It does not establish autonomous ontology discovery, "
            "continuous dynamics, language grounding, causal discovery, or "
            "real-world generalisation."
        ),
    }
