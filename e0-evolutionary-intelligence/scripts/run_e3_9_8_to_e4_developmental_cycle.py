"""Run cumulative E3.9.8–E4 developmental learning experiments."""
import json
from pathlib import Path

from e0_foundation.e3_9_8_to_e4_developmental_cycle import (
    discover_relations, learn_multi_action_schemas, multi_action_training_data,
    run_developmental_evaluation, run_integrated_cycle_smoke,
)


def run():
    multi = learn_multi_action_schemas(multi_action_training_data())
    # Relation discovery over six independent episodes with new object IDs.
    episodes = []
    for index in range(12):
        episodes.append({
            __import__("e0_foundation.e3_9_6_relational_action_learning",
                       fromlist=["RelFact"]).RelFact("metal", (f"a{index}",)),
            __import__("e0_foundation.e3_9_6_relational_action_learning",
                       fromlist=["RelFact"]).RelFact("metal", (f"b{index}",)),
        })
    relations = discover_relations(episodes, min_support=4, min_stability=0.8)
    developmental = run_developmental_evaluation()
    runtime = run_integrated_cycle_smoke()
    gates = {
        "multiple_action_schemas_learned": {"unlock", "enter", "collect"} <= set(multi.models),
        "novel_action_compositions_solved": multi.heldout_compositions_solved == 24,
        "invalid_action_ordering_rejected": multi.invalid_orderings_rejected == 24,
        "relation_candidates_generated": len(relations) > 0,
        "adaptive_policy_updated": developmental["policy_updates"] == 6,
        "unfamiliar_family_successes": developmental["adaptive_generation"]["successes"] == 6,
        "guidance_reduced": developmental["guidance_reduction"] > 0,
        "experiences_reduced": developmental["experience_reduction"] > 0,
        "retention_preserved": developmental["retention_rate"] == 1.0,
        "E4_runtime_integrates_existing_milestones": all(
            runtime[key] for key in (
                "first_step_abstained_without_prior_forecast_evidence",
                "second_step_used_forecast_and_planner",
                "belief_gate_confirmed", "prequential_prediction_updated",
                "episodic_memory_persisted", "relational_model_revision_provenance",
                "learning_policy_updated",
            )
        ),
    }
    return {
        "milestone": "E3.9.8-E3.9.11-E3.10-E4",
        "E3_9_8_multi_action": {
            "learned_actions": sorted(multi.models),
            "compositions": multi.composition_count,
            "solved": multi.heldout_compositions_solved,
            "invalid_orderings_rejected": multi.invalid_orderings_rejected,
        },
        "E3_9_9_partial_observation": {
            "belief_representation": "known_true/known_false/unknown",
            "contradiction_policy": "reject conflicting observations",
        },
        "E3_9_10_relation_discovery": {
            "candidates": len(relations),
            "promoted": sum(x.promoted for x in relations),
            "promotion_requires_recurrent_stability": True,
        },
        "E3_9_11_paired_baseline_evaluation": {
            "fixed_baseline": developmental["fixed_baseline"],
            "adaptive": developmental["adaptive_generation"],
            "paired_family_count": 6,
        },
        "E3_10_learning_to_learn": {
            "adaptive_parameters": ["evidence_threshold", "exploration_rate",
                                    "memory_replay_weight"],
            "policy_updates": developmental["policy_updates"],
        },
        "E4_integrated_cycle": {
            "loop": ["observe", "learn", "remember", "predict", "reason",
                     "plan", "act", "evaluate", "adapt", "evolve"],
            "generations": developmental["adaptive_generation"]["per_family"],
            "runtime_integration": runtime,
        },
        "guidance_reduction": developmental["guidance_reduction"],
        "experience_reduction": developmental["experience_reduction"],
        "retention_rate": developmental["retention_rate"],
        "acceptance_gates": {**gates, "all_passed": all(gates.values())},
        "claim_scope": developmental["claim_scope"],
    }


if __name__ == "__main__":
    result = run()
    Path("e3-9-8-to-e4-developmental-cycle.json").write_text(
        json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    print(json.dumps(result, indent=2, sort_keys=True))
