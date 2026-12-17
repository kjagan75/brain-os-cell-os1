"""E3.9.2: stress-test evidence-gated transfer under degraded bridge evidence."""
from __future__ import annotations

from .e3_8_cross_family import CrossFamilyAligner, OntologyFact, OperatorExample


MODES = ("clean", "sparse", "contradictory", "value_corruption", "partial", "unseen")
MIN_SUPPORT = 3


def _case(seed: int, mode: str):
    aligner = CrossFamilyAligner(minimum_support=MIN_SUPPORT)
    count = {
        "clean": 3, "sparse": 2, "contradictory": 4,
        "value_corruption": 3, "partial": 2, "unseen": 0,
    }[mode]
    for index in range(count):
        anchor = f"{mode}-{seed}-{index}"
        source = (
            OntologyFact(anchor, "fluid", "phase", "liquid"),
            OntologyFact(anchor, "fluid", "temperature", "hot"),
        )
        if mode == "contradictory" and index == 3:
            target = (
                OntologyFact(anchor, "substance", "phase_alt", "liquid"),
                OntologyFact(anchor, "substance", "thermal_state", "hot"),
            )
        elif mode == "value_corruption" and index == 2:
            target = (
                OntologyFact(anchor, "substance", "phase_state", "solid"),
                OntologyFact(anchor, "substance", "thermal_state", "hot"),
            )
        else:
            target = (
                OntologyFact(anchor, "substance", "phase_state", "liquid"),
                OntologyFact(anchor, "substance", "thermal_state", "hot"),
            )
        aligner.fit_ontology_bridge(f"{mode}-bridge-{seed}-{index}", source, target)

    # Operator evidence is intentionally attempted only after all ontology
    # bridges have been processed. The aligner must abstain unless both type
    # and relation mappings are independently supported and unambiguous.
    for index in range(count):
        anchor = f"{mode}-operator-{seed}-{index}"
        source = OperatorExample(
            f"{mode}-source-{seed}-{index}", "warm",
            (OntologyFact(anchor, "fluid", "phase", "liquid"),),
            (OntologyFact(anchor, "fluid", "temperature", "hot"),),
        )
        target = OperatorExample(
            f"{mode}-target-{seed}-{index}", "heat",
            (OntologyFact(anchor, "substance", "phase_state", "liquid"),),
            (OntologyFact(anchor, "substance", "thermal_state", "hot"),),
        )
        aligner.fit_operator_bridge(f"{mode}-operator-bridge-{seed}-{index}", source, target)
    return aligner


def run_e3_9_2_robust_transfer_experiment(*, seed_count: int = 120) -> dict:
    if isinstance(seed_count, bool) or not isinstance(seed_count, int) or seed_count < 20:
        raise ValueError("seed_count must be an integer >= 20")
    results = {}
    false_confident = 0
    unsafe_aligned = 0
    clean_correct = 0
    clean_total = 0
    operator_false_confident = 0
    operator_clean_correct = 0
    for mode in MODES:
        counts = {
            "type_aligned_correct": 0, "type_abstained": 0, "type_ambiguous": 0,
            "relation_aligned_correct": 0, "relation_abstained": 0,
            "relation_ambiguous": 0, "operator_aligned_correct": 0,
            "operator_abstained": 0, "operator_ambiguous": 0,
        }
        for seed in range(seed_count):
            aligner = _case(seed, mode)
            type_result = aligner.align_type("fluid")
            relation_result = aligner.align_relation("phase")
            operator_result = aligner.align_operator("warm")
            if type_result.status == "aligned":
                if type_result.target == "substance":
                    counts["type_aligned_correct"] += 1
                else:
                    false_confident += 1
            elif type_result.status == "abstain":
                counts["type_abstained"] += 1
            else:
                counts["type_ambiguous"] += 1
            if relation_result.status == "aligned":
                if relation_result.target == "phase_state":
                    counts["relation_aligned_correct"] += 1
                    if mode == "clean":
                        clean_correct += 1
                    else:
                        unsafe_aligned += 1
                        false_confident += 1
                else:
                    false_confident += 1
            elif relation_result.status == "abstain":
                counts["relation_abstained"] += 1
            else:
                counts["relation_ambiguous"] += 1
            if operator_result.status == "aligned":
                if operator_result.target == "heat":
                    counts["operator_aligned_correct"] += 1
                    if mode == "clean":
                        operator_clean_correct += 1
                    else:
                        operator_false_confident += 1
                        false_confident += 1
                else:
                    operator_false_confident += 1
                    false_confident += 1
            elif operator_result.status == "abstain":
                counts["operator_abstained"] += 1
            else:
                counts["operator_ambiguous"] += 1
            if mode == "clean":
                clean_total += 1
        results[mode] = counts

    unsafe_modes = [m for m in MODES if m != "clean"]
    unsafe_trials = seed_count * len(unsafe_modes)
    clean_trials = seed_count
    gates = {
        "clean_type_mapping_100_percent": results["clean"]["type_aligned_correct"] == clean_trials,
        "clean_relation_mapping_100_percent": results["clean"]["relation_aligned_correct"] == clean_trials,
        "clean_operator_mapping_100_percent": results["clean"]["operator_aligned_correct"] == clean_trials,
        "no_false_confident_type_relation_or_operator_mapping":
            false_confident == 0 and operator_false_confident == 0,
        "sparse_and_partial_evidence_abstain": (
            results["sparse"]["relation_abstained"] == seed_count
            and results["partial"]["relation_abstained"] == seed_count
        ),
        "contradictory_evidence_is_ambiguous":
            results["contradictory"]["relation_ambiguous"] == seed_count,
        "value_corruption_abstains": results["value_corruption"]["relation_abstained"] == seed_count,
        "unseen_family_abstains": results["unseen"]["relation_abstained"] == seed_count,
        "unsafe_operator_mappings_never_align": operator_false_confident == 0,
    }
    return {
        "milestone": "E3.9.2",
        "seed_count": seed_count,
        "minimum_independent_bridge_support": MIN_SUPPORT,
        "modes": {
            "clean": "three independent consistent bridges",
            "sparse": "two independent consistent bridges",
            "contradictory": "three consistent bridges plus one contradictory relation bridge",
            "value_corruption": "one of three bridges has mismatched observed values",
            "partial": "two independent consistent bridges; one bridge missing",
            "unseen": "no bridge evidence",
        },
        "results": results,
        "false_confident_mappings": false_confident,
        "unsafe_relation_alignments": unsafe_aligned,
        "unsafe_operator_alignments": operator_false_confident,
        "clean_relation_accuracy": clean_correct / clean_total if clean_total else None,
        "clean_operator_accuracy": operator_clean_correct / clean_trials if clean_trials else None,
        "acceptance_gates": {**gates, "all_passed": all(gates.values())},
        "claim_scope": "Synthetic bridge-evidence robustness and conservative-abstention tests only; does not establish autonomous ontology discovery or real-world transfer.",
    }
