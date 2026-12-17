"""E3.9.4: dynamic compositional planning, execution monitoring and replanning.

A deliberately bounded graph-world experiment. It tests whether a planner can
revise a composed route after an action becomes invalid, and abstain when the
remaining evidence is weak or contradictory. It is not a general AGI test.
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass
import random


@dataclass(frozen=True)
class Edge:
    edge_id: str
    source: str
    target: str
    confidence: float = 1.0
    contradictory: bool = False


@dataclass(frozen=True)
class Plan:
    status: str
    edges: tuple[str, ...] = ()
    reason: str = ""


@dataclass(frozen=True)
class EpisodeResult:
    status: str
    initial_plan: tuple[str, ...]
    final_plan: tuple[str, ...]
    replanned: bool
    reached_goal: bool
    reason: str


def plan_route(start: str, goal: str, edges: tuple[Edge, ...], *,
               blocked: frozenset[str] = frozenset(),
               min_confidence: float = 0.75) -> Plan:
    """Find a shortest supported route; conflicting/weak/blocked edges are unusable."""
    if not 0.0 <= min_confidence <= 1.0:
        raise ValueError("min_confidence must be between 0 and 1")
    if start == goal:
        return Plan("solved", (), "goal already reached")
    usable = tuple(sorted(
        (e for e in edges if e.edge_id not in blocked and not e.contradictory
         and e.confidence >= min_confidence),
        key=lambda e: (e.source, e.target, e.edge_id)))
    adjacency: dict[str, list[Edge]] = {}
    for edge in usable:
        adjacency.setdefault(edge.source, []).append(edge)
    queue = deque([(start, ())])
    visited = {start}
    while queue:
        node, path = queue.popleft()
        for edge in adjacency.get(node, []):
            if edge.target in visited:
                continue
            next_path = path + (edge.edge_id,)
            if edge.target == goal:
                return Plan("solved", next_path, "supported route found")
            visited.add(edge.target)
            queue.append((edge.target, next_path))
    return Plan("abstain", (), "no route supported by current evidence")


def execute_with_replanning(start: str, goal: str, edges: tuple[Edge, ...], *,
                            dynamic_closures: frozenset[str] = frozenset(),
                            min_confidence: float = 0.75) -> EpisodeResult:
    """Plan, observe a dynamic closure during execution, block it, and replan."""
    edge_by_id = {e.edge_id: e for e in edges}
    blocked: set[str] = set()
    current = start
    first = plan_route(current, goal, edges, min_confidence=min_confidence)
    if first.status != "solved":
        return EpisodeResult("abstain", (), (), False, False, first.reason)
    initial_plan = first.edges
    current_plan = first.edges
    replanned = False
    successful_route: tuple[str, ...] = ()
    # A closure is revealed only when the agent attempts that edge.
    while current != goal:
        if not current_plan:
            return EpisodeResult("abstain", initial_plan, (), replanned, False,
                                 "plan exhausted before reaching goal")
        edge_id = current_plan[0]
        edge = edge_by_id[edge_id]
        if edge_id in dynamic_closures:
            blocked.add(edge_id)
            replanned = True
            revised = plan_route(current, goal, edges, blocked=frozenset(blocked),
                                 min_confidence=min_confidence)
            if revised.status != "solved":
                return EpisodeResult("abstain", initial_plan, (), True, False,
                                     "dynamic failure left no supported alternative")
            current_plan = revised.edges
            successful_route = revised.edges
            continue
        if edge.source != current:
            return EpisodeResult("abstain", initial_plan, (), replanned, False,
                                 "execution state no longer matches plan")
        current = edge.target
        current_plan = current_plan[1:]
    return EpisodeResult("solved", initial_plan,
                         successful_route if replanned else initial_plan,
                         replanned, True, "goal reached")


def generate_episode(seed: int) -> tuple[str, str, tuple[Edge, ...], str]:
    """Generate a short route and longer alternatives, including a mid-route detour."""
    rng = random.Random(seed)
    start, goal = f"s{seed}", f"g{seed}"
    short_mid = f"a{seed}"
    long_mid_1, long_mid_2 = f"b{seed}", f"c{seed}"
    edges = (
        Edge(f"{seed}-short-1", start, short_mid, 0.96),
        Edge(f"{seed}-short-2", short_mid, goal, 0.96),
        Edge(f"{seed}-long-1", start, long_mid_1, 0.91),
        Edge(f"{seed}-detour-join", short_mid, long_mid_1, 0.91),
        Edge(f"{seed}-long-2", long_mid_1, long_mid_2, 0.91),
        Edge(f"{seed}-long-3", long_mid_2, goal, 0.91),
    )
    # Vary which edge of the shortest route fails after planning.
    fragile = rng.choice((edges[0].edge_id, edges[1].edge_id))
    return start, goal, edges, fragile


def run_e3_9_4_experiment(*, seed_count: int = 200) -> dict:
    if isinstance(seed_count, bool) or not isinstance(seed_count, int) or seed_count < 50:
        raise ValueError("seed_count must be an integer >= 50")
    solved = replanned = correct_alternative = 0
    for seed in range(seed_count):
        start, goal, edges, fragile = generate_episode(940000 + seed)
        result = execute_with_replanning(
            start, goal, edges, dynamic_closures=frozenset({fragile}))
        solved += int(result.reached_goal)
        replanned += int(result.replanned)
        correct_alternative += int(
            result.reached_goal and result.replanned
            and len(result.final_plan) == 3
            and fragile not in result.final_plan)
    # Contradictory and weak-only evidence must not be treated as safe support.
    conflict_edges = (
        Edge("conflict-a", "x", "y", 0.99, contradictory=True),
        Edge("weak-b", "y", "z", 0.40),
    )
    conflict_abstains = plan_route("x", "y", conflict_edges).status == "abstain"
    weak_abstains = plan_route("y", "z", conflict_edges).status == "abstain"
    no_path_abstains = plan_route("isolated", "goal", ()).status == "abstain"
    gates = {
        "all_dynamic_episodes_reach_goal": solved == seed_count,
        "all_dynamic_episodes_trigger_replanning": replanned == seed_count,
        "all_replans_use_three_edge_alternative": correct_alternative == seed_count,
        "contradictory_evidence_abstains": conflict_abstains,
        "weak_evidence_abstains": weak_abstains,
        "unsupported_goal_abstains": no_path_abstains,
    }
    return {
        "milestone": "E3.9.4",
        "seed_count": seed_count,
        "generated_worlds": seed_count,
        "dynamic_closure_episodes": seed_count,
        "solved_after_replanning": solved,
        "replanned_episodes": replanned,
        "correct_alternative_routes": correct_alternative,
        "solution_rate": solved / seed_count,
        "acceptance_gates": {**gates, "all_passed": all(gates.values())},
        "claim_scope": (
            "Procedurally seeded two-route graph worlds with one post-plan edge "
            "closure. Demonstrates execution monitoring, replanning, and "
            "abstention for weak/contradictory edge evidence only. It does not "
            "establish open-world planning, learned action models, causal "
            "reasoning, language grounding, or real-world robustness."
        ),
    }
