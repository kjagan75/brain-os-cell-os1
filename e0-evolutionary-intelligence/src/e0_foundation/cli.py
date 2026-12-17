"""Command-line demonstration for E0."""

from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

from .agent import EvolutionaryAgent, ToyKnowledgeEnvironment
from .causal import intervention_study_report
from dataclasses import asdict
from .development import DevelopmentalLearner, DevelopmentalMemory, Observation, ObservationClassifier
from .temporal import (
    TemporalEvent, TemporalSequenceMemory, evaluate_frequent_patterns,
    evaluate_next_event_predictions,
)
from .world_model import WorldModelMemory
from .predictive import PredictiveMemory, PredictionRequest, evaluate_prequential
from .predictive_experiments import run_predictive_robustness
from .bounded_planner import run_bounded_planning_demo, run_planning_robustness
from .adaptive_planning import run_adaptive_planning_demo
from .adaptive_recovery import run_sequential_shift_experiment, run_state_transition_demo, run_recovery_persistence_demo, run_integrated_adaptive_planning_demo, run_integrated_policy_evaluation
from .memory import ExperienceMemory
from .planning import run_task_selection_benchmark, run_task_selection_robustness
from .relational_evaluation import evaluate_held_out_graphs
from .e3_8_transfer import run_compositional_transfer_experiment
from .e3_8_robustness import run_stochastic_outcome_adaptation
from .e3_8_execution import run_correlated_partial_execution_experiment
from .e3_8_failure import run_contextual_failure_recovery_experiment
from .e3_8_multirelation import run_multi_relation_compositional_transfer
from .e3_8_observation import run_noisy_partial_observation_experiment
from .e3_8_integrated import run_integrated_e3_8_policy_evaluation
from .e3_8_commoncause import run_common_cause_inference_experiment
from .e3_8_matched_evaluation import run_matched_e37_e38_evaluation
from .e3_8_14_validation import run_e3_8_14_validation
from .tasks import ControlledTaskEnvironment



def _percentile(sorted_values: list[float], probability: float) -> float:
    """Linearly interpolated percentile of an already sorted non-empty sequence."""
    position = (len(sorted_values) - 1) * probability
    lower = int(position)
    upper = min(lower + 1, len(sorted_values) - 1)
    fraction = position - lower
    return sorted_values[lower] * (1.0 - fraction) + sorted_values[upper] * fraction


def _paired_seed_bootstrap(
    differences: list[float], *, seed: int, resamples: int = 10_000
) -> dict[str, float | int | str]:
    """Percentile interval for mean paired seed differences, resampling whole seeds."""
    if len(differences) < 2:
        raise ValueError("at least two paired seed differences are required")
    if resamples < 100:
        raise ValueError("resamples must be at least 100")
    observed_mean = sum(differences) / len(differences)
    rng = random.Random(seed)
    means = [
        sum(rng.choice(differences) for _ in differences) / len(differences)
        for _ in range(resamples)
    ]
    means.sort()
    return {
        "paired_seed_count": len(differences),
        "mean_difference": observed_mean,
        "bootstrap_95_percentile_interval": [
            _percentile(means, 0.025), _percentile(means, 0.975)
        ],
        "resamples": resamples,
        "method": "paired_seed_percentile_bootstrap; deterministic_resampling",
    }


def run_repeated_seed_benchmark(agent: EvolutionaryAgent, seed_count: int = 12) -> dict[str, object]:
    """Run fixed estimators and paired-seed uncertainty analysis in two regimes."""
    if seed_count < 2:
        raise ValueError("seed_count must be at least 2")
    summary: dict[str, object] = {}
    estimator_keys = {
        "task_conditioned": "task_conditioned_brier_score",
        "pooled": "pooled_brier_score",
        "shrunk": "shrunk_brier_score",
    }
    comparisons = (("task_conditioned", "pooled"),
                   ("shrunk", "pooled"),
                   ("task_conditioned", "shrunk"))
    for regime_index, regime in enumerate(("nominal", "shifted")):
        runs = []
        for seed in range(seed_count):
            env = ControlledTaskEnvironment.from_seed(seed, regime=regime)
            runs.append(agent.metacognition.evaluate_estimator_suite(
                training_by_context=env.training_data(),
                held_out_by_context=env.held_out_data(),
                difficulty_by_context=env.difficulty_by_family(),
                shrinkage_strength=4.0,
            ))
        uncertainty = {}
        for comparison_index, (left, right) in enumerate(comparisons):
            left_key, right_key = estimator_keys[left], estimator_keys[right]
            paired = [
                float(run[left_key]) - float(run[right_key]) for run in runs
            ]
            uncertainty[f"{left}_minus_{right}"] = _paired_seed_bootstrap(
                paired, seed=20261216 + regime_index * 100 + comparison_index
            )
        summary[regime] = {
            "independent_seeds": seed_count,
            "training_trials_per_seed": 96,
            "held_out_trials_per_seed": 96,
            "mean_brier_scores": {
                key: sum(float(run[key]) for run in runs) / len(runs)
                for key in ("task_conditioned_brier_score", "pooled_brier_score",
                            "shrunk_brier_score")
            },
            "paired_seed_uncertainty": uncertainty,
            "seed_results": runs,
            "promotion_decision": "not_evaluated; synthetic benchmark only",
        }
    return summary


def run_demo(database: str | Path = "e0_memory.sqlite3", max_steps: int = 10) -> dict[str, object]:
    memory = ExperienceMemory(database)
    agent = EvolutionaryAgent(memory)
    environment = ToyKnowledgeEnvironment()
    steps = agent.run_autonomous_cycle(environment, max_steps=max_steps)
    task_environment = ControlledTaskEnvironment()
    task_benchmark = agent.metacognition.evaluate_estimator_suite(
        training_by_context=task_environment.training_data(),
        held_out_by_context=task_environment.held_out_data(),
        difficulty_by_context=task_environment.difficulty_by_family(),
        shrinkage_strength=4.0,
    )
    repeated_benchmark = run_repeated_seed_benchmark(agent)
    task_selection_benchmark = run_task_selection_benchmark(seed_count=24, training_steps=60)
    task_selection_robustness = run_task_selection_robustness(seed_count=32, training_steps=72)

    # Categories are explicit rules; the prototype records episode co-occurrence.
    developmental_memory = DevelopmentalMemory(database)
    developmental_learner = DevelopmentalLearner(
        ObservationClassifier({
            "temperature": "temperature_condition",
            "state": "material_state",
        }),
        developmental_memory,
    )
    developmental_episodes = (
        (
            Observation("e3-demo-water-cold", "water", "temperature",
                        "below_freezing", "synthetic_observation"),
            Observation("e3-demo-water-cold", "water", "state",
                        "ice", "synthetic_observation"),
        ),
        (
            Observation("e3-demo-water-warm", "water", "temperature",
                        "above_boiling", "synthetic_observation"),
            Observation("e3-demo-water-warm", "water", "state",
                        "vapour", "synthetic_observation"),
        ),
        (
            Observation("e3-demo-metal-warm", "metal", "temperature",
                        "heated", "synthetic_observation"),
            Observation("e3-demo-metal-warm", "metal", "state",
                        "solid", "synthetic_observation"),
        ),
    )
    developmental_new_episodes = sum(
        developmental_learner.observe_episode(episode)
        for episode in developmental_episodes
    )
    developmental_associations = [
        asdict(item) for item in developmental_memory.associations()
    ]

    world_model = WorldModelMemory(database)
    world_model_new_episodes = sum(
        world_model.ingest_episode(episode) for episode in developmental_episodes
    )
    world_model_evidence = {
        "summary": world_model.summary(),
        "water_state_without_context": asdict(world_model.belief("water", "state")),
        "water_state_below_freezing": asdict(world_model.belief(
            "water", "state", context={"temperature": "below_freezing"}
        )),
    }

    # E3.2: ordered synthetic event sequences. Held-out sequences are scored
    # separately and are never inserted into the training memory.
    temporal_memory = TemporalSequenceMemory(database)
    training_sequences = (
        ("cold", "ice", "melt"),
        ("cold", "ice", "melt"),
        ("hot", "vapour", "condense"),
        ("hot", "vapour", "condense"),
        ("warm", "liquid", "evaporate"),
        ("warm", "liquid", "evaporate"),
    )
    temporal_new_episodes = 0
    for index, sequence in enumerate(training_sequences):
        temporal_new_episodes += int(temporal_memory.record_sequence([
            TemporalEvent(
                episode_id=f"e3.2-training-{index + 1:03d}",
                position=position,
                category=category,
                evidence_source="synthetic_sequence",
            )
            for position, category in enumerate(sequence)
        ]))
    temporal_evaluation = evaluate_next_event_predictions(
        training_sequences,
        (
            ("cold", "ice", "melt"),
            ("hot", "vapour", "condense"),
            ("warm", "liquid", "evaporate"),
        ),
    )
    held_out_pattern_sequences = (
        ("cold", "ice", "melt"),
        ("cold", "ice", "melt"),
        ("hot", "vapour", "condense"),
        ("hot", "vapour", "condense"),
        ("warm", "liquid", "evaporate"),
        ("warm", "liquid", "evaporate"),
    )
    pattern_evaluation = evaluate_frequent_patterns(
        training_sequences, held_out_pattern_sequences,
        min_support=2, min_length=2, max_length=3,
    )
    # E3.6: issue each forecast before revealing the synthetic outcome.
    predictive_memory = PredictiveMemory(database)
    predictive_start = predictive_memory.summary()["trials"]
    predictive_examples = (("success_context", True), ("success_context", True),
                           ("failure_context", False), ("failure_context", False))
    predictive_trials = []
    for offset, (context, actual) in enumerate(predictive_examples):
        trial_id = f"e3.6-demo-{predictive_start + offset + 1:06d}"
        forecast = predictive_memory.forecast(PredictionRequest(trial_id, context, "short"))
        outcome = predictive_memory.observe(trial_id, actual)
        predictive_trials.append({"forecast": asdict(forecast), "outcome": asdict(outcome)})
    predictive_evaluation = evaluate_prequential(
        [("success_context", "short", True), ("success_context", "short", True),
         ("failure_context", "short", False), ("failure_context", "short", False)],
        [("success_context", "short", True), ("failure_context", "short", False)],
    )
    return {
        "prototype": "BRAIN-OS E0",
        "claim_scope": "bounded autonomous gap-discovery demonstration in a synthetic environment",
        "new_learning_steps": [step.__dict__ for step in steps],
        "task_family_benchmark": task_benchmark,
        "repeated_seed_benchmark": repeated_benchmark,
        "task_selection_benchmark": task_selection_benchmark,
        "task_selection_robustness": task_selection_robustness,
        "relational_graph_evaluation": evaluate_held_out_graphs(),
        "developmental_learning": {
            "new_episodes": developmental_new_episodes,
            "total_episodes": developmental_memory.episode_count(),
            "observations": len(developmental_memory.observations()),
            "associations": developmental_associations,
            "claim_scope": "explicit feature classification and episode co-occurrence; not causal learning",
        },
        "world_model": {
            "new_episodes": world_model_new_episodes,
            **world_model_evidence,
            "claim_scope": "versioned observed facts with context and provenance; no causal or inferred facts",
        },
        "temporal_learning": {
            "new_training_episodes": temporal_new_episodes,
            "total_persisted_training_episodes": temporal_memory.episode_count(),
            "training_only_evaluation": asdict(temporal_evaluation),
            "held_out_pattern_evaluation": asdict(pattern_evaluation),
        },
        "predictive_learning": {
            "new_trials": predictive_trials,
            "summary": predictive_memory.summary(),
            "held_out_evaluation": asdict(predictive_evaluation),
            "claim_scope": "context/horizon-conditioned binary prediction with prequential scoring; not semantic prediction",
        },
        "predictive_robustness": run_predictive_robustness(),
        "bounded_planning": run_bounded_planning_demo(),
        "planning_robustness": run_planning_robustness(),
        "adaptive_planning": run_adaptive_planning_demo(),
        "adaptive_planning_robustness": run_sequential_shift_experiment(),
        "state_transition_planning": run_state_transition_demo(),
        "recovery_persistence": run_recovery_persistence_demo(),
        "integrated_adaptive_planning": run_integrated_adaptive_planning_demo(),
        "integrated_policy_evaluation": run_integrated_policy_evaluation(),
        "e3_8_compositional_transfer": run_compositional_transfer_experiment(),
        "e3_8_stochastic_outcome_adaptation": run_stochastic_outcome_adaptation(),
        "e3_8_partial_correlated_execution": run_correlated_partial_execution_experiment(),
        "e3_8_contextual_failure_recovery": run_contextual_failure_recovery_experiment(),
        "e3_8_multi_relation_transfer": run_multi_relation_compositional_transfer(),
        "e3_8_noisy_partial_observation": run_noisy_partial_observation_experiment(),
        "e3_8_integrated_policy_evaluation": run_integrated_e3_8_policy_evaluation(),
        "e3_8_common_cause_inference": run_common_cause_inference_experiment(),
        "e3_8_matched_e37_e38_evaluation": run_matched_e37_e38_evaluation(),
        "e3_8_14_validation": run_e3_8_14_validation(),
        "controlled_cause_effect_learning": intervention_study_report(
            seed=314159, pair_count=100
        ),
        "status": agent.status(),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the BRAIN-OS E0 synthetic learning loop.")
    parser.add_argument("--db", default="e0_memory.sqlite3", help="SQLite memory database path")
    parser.add_argument("--steps", type=int, default=10, help="Maximum learning steps per run")
    args = parser.parse_args()
    print(json.dumps(run_demo(args.db, args.steps), indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
