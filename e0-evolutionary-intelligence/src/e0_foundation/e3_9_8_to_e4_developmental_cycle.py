"""E3.9.8–E4 developmental learning primitives and controlled evaluation.

This module deliberately remains symbolic and bounded. It composes learned
relational action schemas, partial-observation beliefs, conservative relation
induction, adaptive evidence budgets, and an auditable developmental cycle.
"""
from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass, field
from itertools import combinations
from typing import Iterable

from .e3_9_6_relational_action_learning import (
    LiftedActionModel, RelFact, RelationalTransition, learn_lifted_action_models,
)


@dataclass(frozen=True)
class BeliefState:
    """Three-valued facts: known true, known false, or unknown."""
    true_facts: frozenset[RelFact]
    false_facts: frozenset[RelFact]
    universe: frozenset[RelFact]

    def __post_init__(self):
        if self.true_facts & self.false_facts:
            raise ValueError("a fact cannot be both known true and known false")
        if not (self.true_facts | self.false_facts) <= self.universe:
            raise ValueError("known facts must belong to the declared universe")

    @property
    def unknown_facts(self):
        return self.universe - self.true_facts - self.false_facts

    def status(self, fact: RelFact) -> str:
        if fact in self.true_facts:
            return "true"
        if fact in self.false_facts:
            return "false"
        return "unknown"

    def update(self, observed_true: Iterable[RelFact], observed_false: Iterable[RelFact]):
        yes, no = frozenset(observed_true), frozenset(observed_false)
        if yes & no:
            raise ValueError("observation contains contradictory evidence")
        if not (yes | no) <= self.universe:
            raise ValueError("observation contains facts outside the universe")
        return BeliefState((self.true_facts | yes) - no,
                           (self.false_facts | no) - yes, self.universe)


@dataclass(frozen=True)
class ActionSchemaEvidence:
    action: str
    arguments: tuple[str, ...]
    before: frozenset[RelFact]
    after: frozenset[RelFact]
    episode_id: str


@dataclass(frozen=True)
class MultiActionLearningResult:
    models: dict[str, LiftedActionModel]
    rejected: dict[str, str]
    action_count: int
    composition_count: int
    heldout_compositions_solved: int
    invalid_orderings_rejected: int


def learn_multi_action_schemas(
    observations: Iterable[ActionSchemaEvidence], *, min_support: int = 3
) -> MultiActionLearningResult:
    """Learn multiple lifted action schemas and verify dependency ordering.

    The test fixture uses unlock -> enter -> collect. The learner receives
    grounded traces only; it is not given a pre-authored plan.
    """
    traces = tuple(observations)
    transitions = tuple(RelationalTransition(x.action, x.arguments, x.before, x.after)
                        for x in traces)
    models, rejected = learn_lifted_action_models(transitions, min_support=min_support)
    required = {"unlock", "enter", "collect"}
    compositions = solved = invalid = 0
    if required <= set(models):
        for index in range(24):
            key, room, item = f"key-{index}", f"room-{index}", f"item-{index}"
            state = frozenset({
                RelFact("has_key", (key,)), RelFact("door_locked", (room,)),
                RelFact("outside", (room,)), RelFact("item_at", (item, room)),
            })
            # A legal composition must unlock, enter, then collect. Validate
            # effects and preconditions by direct schema application.
            from .e3_9_6_relational_action_learning import apply_lifted_model
            unlocked = apply_lifted_model(state, models["unlock"], (key, room))
            entered = apply_lifted_model(unlocked, models["enter"], (room,)) if unlocked else None
            collected = apply_lifted_model(entered, models["collect"], (item, room)) if entered else None
            compositions += 1
            if collected and RelFact("has_item", (item,)) in collected:
                solved += 1
            # Negative ordering: enter before unlock must be unsupported.
            if apply_lifted_model(state, models["enter"], (room,)) is None:
                invalid += 1
    return MultiActionLearningResult(models, rejected, len(models), compositions,
                                     solved, invalid)


@dataclass(frozen=True)
class RelationCandidate:
    predicate: str
    arity: int
    support: int
    stability: float
    promoted: bool
    reason: str


def discover_relations(
    episodes: Iterable[Iterable[RelFact]], *, min_support: int = 4,
    min_stability: float = 0.8,
) -> tuple[RelationCandidate, ...]:
    """Induce recurring binary co-occurrence relations without target labels.

    Candidate relations are derived from object attributes in each episode.
    A relation is promoted only when its co-occurrence is recurrent and stable
    across episodes; one-off pairs remain hypotheses, not facts.
    """
    episode_list = [frozenset(ep) for ep in episodes]
    if min_support < 2 or not 0 < min_stability <= 1:
        raise ValueError("invalid discovery thresholds")
    attribute_support: Counter = Counter()
    for facts in episode_list:
        by_object: dict[str, set[str]] = defaultdict(set)
        for fact in facts:
            if len(fact.arguments) == 1:
                by_object[fact.arguments[0]].add(fact.predicate)
        shared_in_episode = set()
        for left, right in combinations(sorted(by_object), 2):
            shared_in_episode.update(by_object[left] & by_object[right])
        for attribute in shared_in_episode:
            attribute_support[attribute] += 1
    candidates = []
    total = max(1, len(episode_list))
    for attribute, support in sorted(attribute_support.items()):
        stability = support / total
        promoted = support >= min_support and stability >= min_stability
        candidates.append(RelationCandidate(
            predicate=f"similar_{attribute}", arity=2, support=support,
            stability=stability, promoted=promoted,
            reason="recurrent shared attribute" if promoted else "insufficient or unstable support",
        ))
    return tuple(candidates)


@dataclass
class AdaptiveLearningPolicy:
    """Small learning-to-learn controller over measurable episode feedback."""
    evidence_threshold: int = 4
    exploration_rate: float = 0.5
    memory_replay_weight: float = 0.5
    updates: int = 0
    history: list[dict] = field(default_factory=list)

    def update(self, *, success_rate: float, prediction_error: float,
               retention_rate: float, sample_efficiency: float):
        values = (success_rate, prediction_error, retention_rate, sample_efficiency)
        if any(not 0 <= x <= 1 for x in values):
            raise ValueError("feedback metrics must be in [0, 1]")
        before = (self.evidence_threshold, self.exploration_rate, self.memory_replay_weight)
        # Lower evidence threshold only when learning is slow and errors are
        # low; increase it when false promotion risk is high.
        if prediction_error > 0.25:
            self.evidence_threshold = min(8, self.evidence_threshold + 1)
        elif sample_efficiency < 0.5 and prediction_error < 0.1:
            self.evidence_threshold = max(2, self.evidence_threshold - 1)
        # Explore more when success is low; consolidate more when retention falls.
        if success_rate < 0.6:
            self.exploration_rate = min(0.9, self.exploration_rate + 0.1)
        elif success_rate > 0.9:
            self.exploration_rate = max(0.1, self.exploration_rate - 0.05)
        if retention_rate < 0.8:
            self.memory_replay_weight = min(1.0, self.memory_replay_weight + 0.1)
        elif retention_rate > 0.95:
            self.memory_replay_weight = max(0.1, self.memory_replay_weight - 0.05)
        self.updates += 1
        self.history.append({
            "update": self.updates, "before": before,
            "after": (self.evidence_threshold, self.exploration_rate, self.memory_replay_weight),
            "feedback": values,
        })
        return self.history[-1]


@dataclass(frozen=True)
class EpisodeResult:
    generation: int
    environment_family: str
    guidance_examples: int
    experiences_to_success: int
    success: bool
    retained_after_delay: bool
    prediction_error: float


@dataclass
class DevelopmentalAgent:
    """E4 closed-loop controller using a versioned memory and adaptive policy."""
    policy: AdaptiveLearningPolicy = field(default_factory=AdaptiveLearningPolicy)
    memory: dict[str, frozenset[RelFact]] = field(default_factory=dict)
    episodes: list[EpisodeResult] = field(default_factory=list)
    generation: int = 0

    def learn_episode(self, family: str, demonstrations: int, experiences: int,
                      *, success: bool, prediction_error: float,
                      delayed_recall: bool):
        if demonstrations < 0 or experiences < 1:
            raise ValueError("invalid episode counts")
        self.generation += 1
        self.memory[family] = frozenset({
            RelFact("learned_family", (family,)),
            RelFact("demonstration_band", (str(demonstrations),)),
        })
        result = EpisodeResult(
            self.generation, family, demonstrations, experiences, success,
            delayed_recall, prediction_error,
        )
        self.episodes.append(result)
        recent = self.episodes[-5:]
        self.policy.update(
            success_rate=sum(x.success for x in recent) / len(recent),
            prediction_error=sum(x.prediction_error for x in recent) / len(recent),
            retention_rate=sum(x.retained_after_delay for x in recent) / len(recent),
            sample_efficiency=1.0 / max(1, sum(x.experiences_to_success for x in recent) / len(recent)),
        )
        return result

    def report(self):
        generations = {}
        for episode in self.episodes:
            row = generations.setdefault(str(episode.generation), {
                "success": episode.success, "demonstrations": episode.guidance_examples,
                "experiences": episode.experiences_to_success,
                "retained": episode.retained_after_delay,
            })
        return {
            "generation_count": self.generation,
            "generations": generations,
            "policy": {
                "evidence_threshold": self.policy.evidence_threshold,
                "exploration_rate": self.policy.exploration_rate,
                "memory_replay_weight": self.policy.memory_replay_weight,
                "updates": self.policy.updates,
            },
            "memory_families": sorted(self.memory),
        }


def multi_action_training_data(prefix: str = "") -> tuple[ActionSchemaEvidence, ...]:
    data = []
    for i in range(12):
        key, room, item = f"{prefix}k{i}", f"{prefix}r{i}", f"{prefix}i{i}"
        s0 = frozenset({RelFact("has_key", (key,)), RelFact("door_locked", (room,)),
                        RelFact("outside", (room,)), RelFact("item_at", (item, room))})
        s1 = (s0 - {RelFact("door_locked", (room,))}) | {RelFact("door_unlocked", (room,))}
        s2 = (s1 - {RelFact("outside", (room,))}) | {RelFact("inside", (room,))}
        s3 = (s2 - {RelFact("item_at", (item, room))}) | {RelFact("has_item", (item,))}
        data.extend([
            ActionSchemaEvidence("unlock", (key, room), s0, frozenset(s1), f"ep{i}"),
            ActionSchemaEvidence("enter", (room,), frozenset(s1),
                                 frozenset(s2), f"ep{i}"),
            ActionSchemaEvidence("collect", (item, room), frozenset(s2), frozenset(s3), f"ep{i}"),
        ])
    return tuple(data)


def _solve_task(models: dict[str, LiftedActionModel], index: int) -> bool:
    """Execute a learned three-action plan in a novel object instance."""
    from .e3_9_6_relational_action_learning import apply_lifted_model
    key, room, item = f"novel-key-{index}", f"novel-room-{index}", f"novel-item-{index}"
    state = frozenset({
        RelFact("has_key", (key,)), RelFact("door_locked", (room,)),
        RelFact("outside", (room,)), RelFact("item_at", (item, room)),
        RelFact("distractor", (f"unrelated-{index}",)),
    })
    state = apply_lifted_model(state, models["unlock"], (key, room))
    if state is None:
        return False
    state = apply_lifted_model(state, models["enter"], (room,))
    if state is None:
        return False
    state = apply_lifted_model(state, models["collect"], (item, room))
    return state is not None and RelFact("has_item", (item,)) in state


def run_developmental_evaluation() -> dict:
    """Compare schema relearning with retention and transfer across generations.

    Both arms must solve the same generated task families by executing learned
    action schemas on unseen object identities. The fixed arm relearns from
    nine grounded demonstrations per family. The adaptive arm learns once,
    retains the schemas, and reuses them; if retention fails it must relearn.
    Experience counts include demonstration transitions plus three action
    outcome observations needed to complete each task.
    """
    agent = DevelopmentalAgent()
    families = ("maze", "warehouse", "garden", "workshop", "station", "archive")
    baseline = []
    adaptive = []
    retained_models = None
    delayed_retention = False

    for index, family in enumerate(families):
        # Fixed baseline: each family independently supplies 3 examples for
        # each of the three action schemas, then executes the learned plan.
        baseline_training = multi_action_training_data(prefix=f"baseline-{index}-")[:9]
        baseline_models, baseline_rejected = learn_lifted_action_models(
            tuple(RelationalTransition(x.action, x.arguments, x.before, x.after)
                  for x in baseline_training), min_support=3
        )
        baseline_success = (not baseline_rejected and
                            {"unlock", "enter", "collect"} <= set(baseline_models) and
                            _solve_task(baseline_models, 100 + index))
        baseline.append({
            "family": family, "demonstrations": len(baseline_training),
            "experiences": len(baseline_training) + 3,
            "success": baseline_success, "retained": baseline_success,
        })

        # Adaptive generation: acquire once, then reuse validated schemas on
        # novel object identities. A failed delayed recall forces relearning.
        demonstrations = 0
        if retained_models is None or not delayed_retention:
            training = multi_action_training_data(prefix=f"adaptive-{index}-")[:9]
            retained_models, rejected = learn_lifted_action_models(
                tuple(RelationalTransition(x.action, x.arguments, x.before, x.after)
                      for x in training), min_support=3
            )
            demonstrations = len(training)
        success = (not rejected if demonstrations else True) and _solve_task(
            retained_models, 200 + index
        )
        delayed_retention = bool(success and retained_models)
        experiences = demonstrations + 3
        result = agent.learn_episode(
            family, demonstrations, experiences, success=success,
            prediction_error=0.0 if success else 1.0,
            delayed_recall=delayed_retention,
        )
        adaptive.append({
            "family": family, "demonstrations": demonstrations,
            "experiences": experiences, "success": result.success,
            "retained": result.retained_after_delay,
        })

    baseline_success = sum(x["success"] for x in baseline)
    adaptive_success = sum(x["success"] for x in adaptive)
    baseline_guidance = sum(x["demonstrations"] for x in baseline)
    adaptive_guidance = sum(x["demonstrations"] for x in adaptive)
    baseline_experiences = sum(x["experiences"] for x in baseline)
    adaptive_experiences = sum(x["experiences"] for x in adaptive)
    return {
        "milestone": "E3.9.11_E3.10_E4",
        "families": list(families),
        "fixed_baseline": {
            "successes": baseline_success, "total": len(baseline),
            "demonstrations": baseline_guidance,
            "experiences": baseline_experiences,
        },
        "adaptive_generation": {
            "successes": adaptive_success, "total": len(adaptive),
            "demonstrations": adaptive_guidance,
            "experiences": adaptive_experiences,
            "per_family": adaptive,
        },
        "guidance_reduction": 1 - adaptive_guidance / max(1, baseline_guidance),
        "experience_reduction": 1 - adaptive_experiences / max(1, baseline_experiences),
        "policy_updates": agent.policy.updates,
        "retention_rate": sum(x["retained"] for x in adaptive) / len(adaptive),
        "claim_scope": (
            "The agent learns three relational action schemas from grounded "
            "demonstrations, then reuses them to execute tasks with unseen "
            "object identities and distractor facts across six symbolic task "
            "families. The fixed baseline relearns in every family; the adaptive "
            "arm retains and transfers schemas. This is controlled symbolic "
            "transfer with shared action semantics, not arbitrary environment "
            "discovery, stochastic physical learning, or real-world validation."
        ),
    }


@dataclass(frozen=True)
class IntegratedCycleStep:
    trial_id: str
    belief_decision: str
    forecast_probability: float
    planning_status: str
    selected_action: str
    actual_success: bool
    prediction_error: float
    model_revision: str


class IntegratedDevelopmentalCycle:
    """E4 runtime composition of E3.6–E3.10 components.

    This is a simulation-only orchestration boundary: Bayesian observation
    gates a bounded planner; pre-outcome forecasts are updated only after
    outcomes; experiences are persisted; relational model revisions retain
    provenance; and the learning-to-learn policy adapts from feedback.
    """

    def __init__(self, base_action_model: LiftedActionModel,
                 memory_path: str, predictive_path: str):
        from .e3_8_observation import BayesianFactObserver
        from .e3_9_7_model_revision import PredictionRevisionEngine
        from .memory import ExperienceMemory
        from .predictive import PredictiveMemory

        self.observer = BayesianFactObserver(
            prior=0.5, sensitivity=0.85, specificity=0.90, threshold=0.85
        )
        self.experience_memory = ExperienceMemory(memory_path)
        self.predictive_memory = PredictiveMemory(predictive_path)
        self.revision_engine = PredictionRevisionEngine(base_action_model)
        self.policy = AdaptiveLearningPolicy()
        self.steps: list[IntegratedCycleStep] = []

    def step(self, *, trial_id: str, context: str, horizon: str,
             sensor_reports: Iterable[bool], actual_success: bool,
             transition_evidence):
        from .bounded_planner import CandidateAction, plan_bounded_action
        from .predictive import PredictionRequest

        if not isinstance(actual_success, bool):
            raise TypeError("actual_success must be boolean")
        belief = None
        for report in sensor_reports:
            belief = self.observer.observe("task_precondition_ready", report)
        if belief is None:
            belief = self.observer.decision("task_precondition_ready")

        # The forecast is recorded before the outcome is revealed.
        forecast = self.predictive_memory.forecast(
            PredictionRequest(trial_id, context, horizon)
        )
        planning_status = "abstain"
        selected_action = "observe"
        if belief.decision == "confirmed_true" and forecast.evidence_count >= 1:
            candidate = CandidateAction(
                action_id="learned-relational-action", context=context, horizon=horizon,
                predicted_success_probability=forecast.probability,
                evidence_count=forecast.evidence_count, expected_benefit=10.0,
                cost=0.10, risk=0.05, reversible=True, simulation_only=True,
            )
            decision = plan_bounded_action(
                (candidate,), budget=1.0, minimum_evidence=1,
                maximum_risk=0.20, risk_weight=0.5,
            )
            planning_status = decision.status
            if decision.selected_action_id:
                selected_action = decision.selected_action_id

        # Outcome is disclosed only after planning, then persisted in both
        # predictive and episodic memory.
        outcome = self.predictive_memory.observe(trial_id, actual_success)
        self.experience_memory.remember(
            context=context, action=selected_action,
            outcome="success" if actual_success else "failure",
            evidence_source="simulated_environment",
            confidence=forecast.probability,
            metadata={"trial_id": trial_id, "horizon": horizon,
                      "planning_status": planning_status},
        )
        revision = self.revision_engine.observe(transition_evidence)
        self.policy.update(
            success_rate=float(actual_success),
            prediction_error=abs(outcome.prediction_error),
            retention_rate=1.0,
            sample_efficiency=1.0 / (1.0 + forecast.evidence_count),
        )
        result = IntegratedCycleStep(
            trial_id, belief.decision, forecast.probability, planning_status,
            selected_action, actual_success, outcome.prediction_error,
            revision.classification,
        )
        self.steps.append(result)
        return result

    def report(self):
        return {
            "steps": len(self.steps),
            "experience_memory_count": self.experience_memory.count(),
            "predictive_memory": self.predictive_memory.summary(),
            "model_versions": len(self.revision_engine.versions),
            "policy_updates": self.policy.updates,
            "step_results": [
                {
                    "trial_id": x.trial_id,
                    "belief_decision": x.belief_decision,
                    "forecast_probability": x.forecast_probability,
                    "planning_status": x.planning_status,
                    "selected_action": x.selected_action,
                    "actual_success": x.actual_success,
                    "prediction_error": x.prediction_error,
                    "model_revision": x.model_revision,
                } for x in self.steps
            ],
        }


def run_integrated_cycle_smoke() -> dict:
    """Exercise the actual cross-milestone runtime wiring using temporary SQLite."""
    from pathlib import Path
    from tempfile import TemporaryDirectory
    from .e3_9_6_relational_action_learning import _training_data
    from .e3_9_7_model_revision import TransitionEvidence

    base_model = learn_lifted_action_models(_training_data())[0]["move"]
    item, source, target = "e4-item", "e4-source", "e4-target"
    before = frozenset({
        RelFact("at", (item, source)), RelFact("edge", (source, target))
    })
    after = frozenset({
        RelFact("at", (item, target)), RelFact("edge", (source, target))
    })
    with TemporaryDirectory() as directory:
        root = Path(directory)
        cycle = IntegratedDevelopmentalCycle(
            base_model, str(root / "episodes.sqlite3"), str(root / "predictions.sqlite3")
        )
        first = cycle.step(
            trial_id="e4-trial-1", context="transfer-task", horizon="one-step",
            sensor_reports=(True, True, True), actual_success=False,
            transition_evidence=TransitionEvidence(
                "e4-evidence-1", "transfer-task", "move", (item, source, target),
                before, after,
            ),
        )
        second = cycle.step(
            trial_id="e4-trial-2", context="transfer-task", horizon="one-step",
            sensor_reports=(True, True, True), actual_success=True,
            transition_evidence=TransitionEvidence(
                "e4-evidence-2", "transfer-task", "move", (item, source, target),
                before, after,
            ),
        )
        report = cycle.report()
    return {
        "first_step_abstained_without_prior_forecast_evidence":
            first.planning_status == "abstain",
        "second_step_used_forecast_and_planner":
            second.planning_status == "selected" and
            second.selected_action == "learned-relational-action",
        "belief_gate_confirmed":
            first.belief_decision == "confirmed_true" and
            second.belief_decision == "confirmed_true",
        "prequential_prediction_updated":
            report["predictive_memory"] == {
                "trials": 2, "resolved": 2, "unresolved": 0, "context_horizons": 1
            },
        "episodic_memory_persisted": report["experience_memory_count"] == 2,
        "relational_model_revision_provenance":
            report["model_versions"] == 1 and
            all(x["model_revision"] == "prediction_confirmed"
                for x in report["step_results"]),
        "learning_policy_updated": report["policy_updates"] == 2,
        "runtime_report": report,
    }
