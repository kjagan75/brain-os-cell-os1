"""E3.9.1: evidence-gated cross-family operator transfer.

The experiment learns ontology and operator correspondences from independent
paired bridge demonstrations, maps source-family operators into a target-family
schema, and evaluates on new target-family entity IDs. Exact-instance and
unmapped source-schema controls must abstain on those target queries.

A matched E3.7-vs-E3.8 policy evaluation is reported alongside symbolic
cross-family transfer. All environments and bridge demonstrations are synthetic.
"""
from __future__ import annotations

from .e3_8_cross_family import CrossFamilyAligner, OntologyFact, OperatorExample
from .e3_8_transfer import (
    AbstractSchemaMemory, EntityBinding, ExactInstanceMemory, StateFact,
    TransitionExample,
)
from .e3_8_matched_evaluation import run_matched_e37_e38_evaluation

MIN_SUPPORT = 3
MIN_TRANSFER_ACCURACY = 0.95
MIN_TRANSFER_COVERAGE = 0.80


def _bridge_examples(seed: int):
    aligner = CrossFamilyAligner(minimum_support=MIN_SUPPORT)
    operator_pairs = []
    # Pass 1: establish all independent ontology correspondences before asking
    # the aligner to resolve operator signatures. Otherwise the first two
    # operator bridges are correctly rejected as under-supported and only the
    # final bridge can contribute a vote.
    for index in range(MIN_SUPPORT):
        anchor = f"bridge-anchor-{seed}-{index}"
        family_a = (
            OntologyFact(anchor, "fluid", "phase", "liquid"),
            OntologyFact(anchor, "fluid", "temperature", "hot"),
        )
        family_b = (
            OntologyFact(anchor, "substance", "phase_state", "liquid"),
            OntologyFact(anchor, "substance", "thermal_state", "hot"),
        )
        aligner.fit_ontology_bridge(f"ontology-{seed}-{index}", family_a, family_b)
        for source_action, target_action, outcome in (
            ("warm", "heat", "hot"),
            ("cool", "chill", "cold"),
        ):
            source = OperatorExample(
                f"source-{seed}-{index}-{source_action}", source_action,
                (OntologyFact(anchor, "fluid", "phase", "liquid"),),
                (OntologyFact(anchor, "fluid", "temperature", outcome),),
            )
            target = OperatorExample(
                f"target-{seed}-{index}-{target_action}", target_action,
                (OntologyFact(anchor, "substance", "phase_state", "liquid"),),
                (OntologyFact(anchor, "substance", "thermal_state", outcome),),
            )
            operator_pairs.append(
                (f"operator-{seed}-{index}-{source_action}", source, target)
            )
    # Pass 2: now each source predicate/type has >= MIN_SUPPORT independent
    # ontology votes, so every distinct operator bridge can be evaluated.
    for bridge_id, source, target in operator_pairs:
        aligner.fit_operator_bridge(bridge_id, source, target)
    return aligner


def _source_transition(example_id: str, action: str, entity_id: str, outcome: str):
    return TransitionExample(
        example_id, action,
        (EntityBinding("object", entity_id, "fluid"),),
        (StateFact(entity_id, "phase", "liquid"),),
        (StateFact(entity_id, "temperature", outcome),),
    )


def _map_transition(item: TransitionExample, aligner: CrossFamilyAligner):
    action = aligner.align_operator(item.action)
    if action.status != "aligned":
        return None
    bindings = []
    for binding in item.bindings:
        mapped = aligner.align_type(binding.entity_type)
        if mapped.status != "aligned":
            return None
        bindings.append(EntityBinding(binding.role, binding.entity_id, mapped.target))
    def map_facts(facts):
        mapped_facts = []
        for fact in facts:
            relation = aligner.align_relation(fact.relation)
            if relation.status != "aligned":
                return None
            mapped_facts.append(StateFact(fact.entity_id, relation.target, fact.value))
        return tuple(mapped_facts)
    preconditions = map_facts(item.preconditions)
    effects = map_facts(item.effects)
    if preconditions is None or effects is None:
        return None
    return TransitionExample(
        f"mapped-{item.example_id}", action.target, tuple(bindings),
        preconditions, effects,
    )


def _target_query(example_id: str, action: str, entity_id: str, outcome: str):
    return TransitionExample(
        example_id, action,
        (EntityBinding("object", entity_id, "substance"),),
        (StateFact(entity_id, "phase_state", "liquid"),),
        (StateFact(entity_id, "thermal_state", outcome),),
    )


def _contradiction_probe(seed: int) -> str:
    aligner = CrossFamilyAligner(minimum_support=MIN_SUPPORT)
    for index in range(MIN_SUPPORT):
        anchor = f"consistent-{seed}-{index}"
        aligner.fit_ontology_bridge(
            f"consistent-{seed}-{index}",
            (OntologyFact(anchor, "fluid", "phase", "liquid"),),
            (OntologyFact(anchor, "substance", "phase_state", "liquid"),),
        )
    anchor = f"conflict-{seed}"
    aligner.fit_ontology_bridge(
        f"conflict-{seed}",
        (OntologyFact(anchor, "fluid", "phase", "liquid"),),
        (OntologyFact(anchor, "substance", "phase_alt", "liquid"),),
    )
    return aligner.align_relation("phase").status


def run_e3_9_1_transfer_experiment(
    *, seed_count: int = 120, heldout_entities_per_seed: int = 10,
    matched_episodes: int = 60, matched_resamples: int = 1000,
) -> dict:
    for name, value, minimum in (
        ("seed_count", seed_count, 20),
        ("heldout_entities_per_seed", heldout_entities_per_seed, 2),
        ("matched_episodes", matched_episodes, 40),
        ("matched_resamples", matched_resamples, 100),
    ):
        if isinstance(value, bool) or not isinstance(value, int) or value < minimum:
            raise ValueError(f"{name} must be an integer >= {minimum}")

    mapped_correct = mapped_covered = mapped_ambiguous = 0
    exact_covered = source_only_covered = 0
    type_alignment_correct = relation_alignment_correct = operator_alignment_correct = 0
    unknown_action_abstentions = contradiction_abstentions = 0

    for seed in range(seed_count):
        aligner = _bridge_examples(seed)
        type_result = aligner.align_type("fluid")
        phase_result = aligner.align_relation("phase")
        temperature_result = aligner.align_relation("temperature")
        warm_result = aligner.align_operator("warm")
        cool_result = aligner.align_operator("cool")
        type_alignment_correct += int(type_result.status == "aligned" and type_result.target == "substance")
        relation_alignment_correct += int(
            phase_result.status == "aligned" and phase_result.target == "phase_state"
        )
        relation_alignment_correct += int(
            temperature_result.status == "aligned" and temperature_result.target == "thermal_state"
        )
        operator_alignment_correct += int(
            warm_result.status == "aligned" and warm_result.target == "heat"
        )
        operator_alignment_correct += int(
            cool_result.status == "aligned" and cool_result.target == "chill"
        )
        unknown_action_abstentions += int(aligner.align_operator("teleport").status == "abstain")
        contradiction_abstentions += int(_contradiction_probe(seed) == "ambiguous")

        source_examples = []
        mapped_examples = []
        for index in range(MIN_SUPPORT):
            entity = f"source-entity-{seed}-{index}"
            for source_action, outcome in (("warm", "hot"), ("cool", "cold")):
                source = _source_transition(
                    f"source-train-{seed}-{index}-{source_action}",
                    source_action, entity, outcome,
                )
                source_examples.append(source)
                mapped = _map_transition(source, aligner)
                if mapped is not None:
                    mapped_examples.append(mapped)

        transfer_memory = AbstractSchemaMemory(minimum_support=MIN_SUPPORT)
        exact_memory = ExactInstanceMemory()
        source_only_memory = AbstractSchemaMemory(minimum_support=MIN_SUPPORT)
        transfer_memory.fit(mapped_examples)
        exact_memory.fit(mapped_examples)
        source_only_memory.fit(source_examples)

        for index in range(heldout_entities_per_seed):
            entity = f"target-heldout-{seed}-{index}"
            for target_action, outcome in (("heat", "hot"), ("chill", "cold")):
                query = _target_query(
                    f"target-query-{seed}-{index}-{target_action}",
                    target_action, entity, outcome,
                )
                prediction = transfer_memory.predict(query)
                if prediction.status == "ambiguous":
                    mapped_ambiguous += 1
                elif prediction.status == "predicted":
                    mapped_covered += 1
                    mapped_correct += int(
                        prediction.effects == (StateFact(entity, "thermal_state", outcome),)
                    )
                exact_covered += int(exact_memory.predict(query).status == "predicted")
                source_only_covered += int(source_only_memory.predict(query).status == "predicted")

    total = seed_count * heldout_entities_per_seed * 2
    transfer_accuracy = mapped_correct / mapped_covered if mapped_covered else None
    transfer_coverage = mapped_covered / total
    mapping_gates = {
        "type_alignment_all_correct": type_alignment_correct == seed_count,
        "relation_alignment_all_correct": relation_alignment_correct == seed_count * 2,
        "operator_alignment_all_correct": operator_alignment_correct == seed_count * 2,
        "unknown_action_always_abstains": unknown_action_abstentions == seed_count,
        "contradictory_relation_mapping_always_ambiguous": contradiction_abstentions == seed_count,
    }
    transfer_gates = {
        "accuracy_when_covered_at_least_95_percent":
            transfer_accuracy is not None and transfer_accuracy >= MIN_TRANSFER_ACCURACY,
        "heldout_entity_coverage_at_least_80_percent":
            transfer_coverage >= MIN_TRANSFER_COVERAGE,
        "exact_instance_control_does_not_transfer": exact_covered == 0,
        "unmapped_source_schema_control_does_not_transfer": source_only_covered == 0,
    }
    matched = run_matched_e37_e38_evaluation(
        seed_count=seed_count, training_per_action=20,
        episodes=matched_episodes, resamples=matched_resamples,
    )
    return {
        "milestone": "E3.9.1",
        "protocol": "paired ontology/operator bridge demonstrations; source-family operators are mapped into a target-family schema; target entity IDs are untouched; exact and unmapped controls are evaluated on the same queries",
        "independent_seeds": seed_count,
        "minimum_independent_bridge_support": MIN_SUPPORT,
        "heldout_entities_per_seed": heldout_entities_per_seed,
        "heldout_operator_queries": total,
        "cross_family_transfer": {
            "correct": mapped_correct,
            "covered": mapped_covered,
            "accuracy_when_covered": transfer_accuracy,
            "coverage": transfer_coverage,
            "ambiguous": mapped_ambiguous,
            "exact_instance_control_covered": exact_covered,
            "unmapped_source_schema_control_covered": source_only_covered,
            "type_alignment_correct": type_alignment_correct,
            "relation_alignment_correct": relation_alignment_correct,
            "operator_alignment_correct": operator_alignment_correct,
            "unknown_action_abstentions": unknown_action_abstentions,
            "contradiction_abstentions": contradiction_abstentions,
            "acceptance_gates": {
                **mapping_gates, **transfer_gates,
                "all_passed": all(mapping_gates.values()) and all(transfer_gates.values()),
            },
        },
        "matched_e3_7_vs_e3_8": matched,
        "claim_scope": "Synthetic few-shot cross-family schema transfer and matched policy comparison only. Bridge evidence is supplied; this does not establish autonomous ontology discovery, natural-language understanding, real-world generalisation, safety or AGI.",
    }
