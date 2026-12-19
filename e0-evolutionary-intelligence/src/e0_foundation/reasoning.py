"""Small, auditable relational-composition reasoning primitive.

The composition rule is supplied explicitly; this module does not claim to learn
relations or rules. It derives a two-edge relation from two stored facts and
retains the evidence identifiers used in the derivation.
"""
from __future__ import annotations

from dataclasses import dataclass
import math


@dataclass(frozen=True)
class KnowledgeFact:
    subject: str
    relation: str
    object: str
    evidence_id: str
    confidence: float = 1.0

    def __post_init__(self) -> None:
        for field_name in ("subject", "relation", "object", "evidence_id"):
            value = getattr(self, field_name)
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"{field_name} must be a non-empty string")
        if (
            isinstance(self.confidence, bool)
            or not isinstance(self.confidence, (int, float))
            or not math.isfinite(self.confidence)
            or not 0.0 <= self.confidence <= 1.0
        ):
            raise ValueError("confidence must be finite and between 0 and 1")


@dataclass(frozen=True)
class DerivedFact:
    subject: str
    relation: str
    object: str
    evidence_ids: tuple[str, str]
    confidence: float
    rule: str = "two_edge_relation_composition"


def compose_relation(
    facts: tuple[KnowledgeFact, ...] | list[KnowledgeFact],
    *,
    input_relation: str,
    output_relation: str,
    min_confidence: float = 0.0,
) -> tuple[DerivedFact, ...]:
    """Derive A-output_relation-C when A-input_relation-B and B-input_relation-C.

    The confidence of a derivation is the minimum confidence of its premises.
    This is a conservative bottleneck heuristic, not a calibrated probability.
    Only supplied facts are premises; derived facts are not recursively reused.
    """
    if not isinstance(input_relation, str) or not input_relation.strip():
        raise ValueError("input_relation must be a non-empty string")
    if not isinstance(output_relation, str) or not output_relation.strip():
        raise ValueError("output_relation must be a non-empty string")
    if (
        isinstance(min_confidence, bool)
        or not isinstance(min_confidence, (int, float))
        or not math.isfinite(min_confidence)
        or not 0.0 <= min_confidence <= 1.0
    ):
        raise ValueError("min_confidence must be finite and between 0 and 1")
    if not isinstance(facts, (tuple, list)):
        raise TypeError("facts must be a tuple or list of KnowledgeFact values")
    if any(not isinstance(fact, KnowledgeFact) for fact in facts):
        raise TypeError("facts must contain KnowledgeFact values")

    identifiers = [fact.evidence_id for fact in facts]
    if len(identifiers) != len(set(identifiers)):
        raise ValueError("evidence_id values must be unique")

    outgoing: dict[str, list[KnowledgeFact]] = {}
    for fact in facts:
        if fact.relation == input_relation:
            outgoing.setdefault(fact.subject, []).append(fact)

    derived: dict[tuple[str, str], DerivedFact] = {}
    for first in facts:
        if first.relation != input_relation:
            continue
        for second in outgoing.get(first.object, []):
            if first.subject == second.object:
                continue
            confidence = min(first.confidence, second.confidence)
            if confidence < min_confidence:
                continue
            candidate = DerivedFact(
                subject=first.subject,
                relation=output_relation,
                object=second.object,
                evidence_ids=(first.evidence_id, second.evidence_id),
                confidence=confidence,
            )
            key = (candidate.subject, candidate.object)
            current = derived.get(key)
            if (
                current is None
                or candidate.confidence > current.confidence
                or (
                    candidate.confidence == current.confidence
                    and candidate.evidence_ids < current.evidence_ids
                )
            ):
                derived[key] = candidate

    return tuple(derived[key] for key in sorted(derived))
