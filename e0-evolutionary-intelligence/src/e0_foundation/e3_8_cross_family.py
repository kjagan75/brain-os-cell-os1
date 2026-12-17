"""Evidence-gated cross-family ontology and operator alignment.

Alignment is learned only from paired bridge demonstrations that refer to the
same anchored entities and outcomes. Names are never treated as semantic proof.
"""
from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass
from typing import Iterable


@dataclass(frozen=True, order=True)
class OntologyFact:
    entity_id: str
    entity_type: str
    relation: str
    value: str

    def __post_init__(self):
        for name in ("entity_id", "entity_type", "relation", "value"):
            value = getattr(self, name)
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"{name} must be a non-empty string")


@dataclass(frozen=True)
class OperatorExample:
    example_id: str
    action: str
    preconditions: tuple[OntologyFact, ...]
    effects: tuple[OntologyFact, ...]

    def __post_init__(self):
        if not isinstance(self.example_id, str) or not self.example_id.strip():
            raise ValueError("example_id must be non-empty")
        if not isinstance(self.action, str) or not self.action.strip():
            raise ValueError("action must be non-empty")
        if not self.preconditions or not self.effects:
            raise ValueError("operator examples require preconditions and effects")
        if any(not isinstance(x, OntologyFact) for x in self.preconditions + self.effects):
            raise TypeError("operator facts must be OntologyFact values")


@dataclass(frozen=True)
class Alignment:
    status: str
    source: str | None = None
    target: str | None = None
    support: int = 0
    contradictions: int = 0
    reason: str = ""


class CrossFamilyAligner:
    """Conservative bridge-based aligner for types, predicates and operators."""

    def __init__(self, *, minimum_support: int = 3):
        if isinstance(minimum_support, bool) or not isinstance(minimum_support, int) or minimum_support < 2:
            raise ValueError("minimum_support must be an integer >= 2")
        self.minimum_support = minimum_support
        self._type_votes: dict[str, Counter] = defaultdict(Counter)
        self._relation_votes: dict[str, Counter] = defaultdict(Counter)
        self._operator_votes: dict[str, Counter] = defaultdict(Counter)
        self._seen_bridges: dict[str, tuple] = {}
        self._seen_operators: dict[str, tuple] = {}
        self._applied_operators: set[str] = set()

    @staticmethod
    def _index(facts: Iterable[OntologyFact]):
        result = defaultdict(list)
        for fact in facts:
            result[fact.entity_id].append(fact)
        return result

    def fit_ontology_bridge(
        self, bridge_id: str, family_a: Iterable[OntologyFact], family_b: Iterable[OntologyFact]
    ) -> None:
        if not isinstance(bridge_id, str) or not bridge_id.strip():
            raise ValueError("bridge_id must be non-empty")
        a, b = tuple(family_a), tuple(family_b)
        if any(not isinstance(x, OntologyFact) for x in a + b):
            raise TypeError("bridge facts must be OntologyFact values")
        payload = (a, b)
        if bridge_id in self._seen_bridges:
            if self._seen_bridges[bridge_id] != payload:
                raise ValueError("bridge replay has changed content")
            return
        self._seen_bridges[bridge_id] = payload
        left, right = self._index(a), self._index(b)
        # One bridge contributes at most one vote per mapping, regardless of
        # how many matching facts or anchors it contains.
        type_pairs, relation_pairs = set(), set()
        for entity_id in sorted(set(left) & set(right)):
            for fa in left[entity_id]:
                for fb in right[entity_id]:
                    # A type/relation correspondence is evidence only when the
                    # same anchored entity has the same observed value.
                    if fa.value != fb.value:
                        continue
                    type_pairs.add((fa.entity_type, fb.entity_type))
                    relation_pairs.add((fa.relation, fb.relation))
        for source, target in type_pairs:
            self._type_votes[source][target] += 1
        for source, target in relation_pairs:
            self._relation_votes[source][target] += 1

    def _resolve(self, votes: dict[str, Counter], source: str) -> Alignment:
        options = votes.get(source)
        if not options:
            return Alignment("abstain", source=source, reason="no bridge evidence")
        ranked = options.most_common()
        support = ranked[0][1]
        if support < self.minimum_support:
            return Alignment("abstain", source=source, support=support,
                             reason="insufficient independent bridge support")
        if len(ranked) > 1 and ranked[0][1] == ranked[1][1]:
            return Alignment("ambiguous", source=source, support=support,
                             reason="equally supported target mappings")
        contradictions = sum(count for _, count in ranked[1:])
        if contradictions:
            return Alignment("ambiguous", source=source, support=support,
                             contradictions=contradictions,
                             reason="conflicting target mappings")
        return Alignment("aligned", source, ranked[0][0], support, 0,
                         "unique bridge-supported mapping")

    def align_type(self, source_type: str) -> Alignment:
        return self._resolve(self._type_votes, source_type)

    def align_relation(self, source_relation: str) -> Alignment:
        return self._resolve(self._relation_votes, source_relation)

    @staticmethod
    def _operator_signature(example: OperatorExample, relation_map: dict[str, str],
                            type_map: dict[str, str]):
        def facts(items):
            return tuple(sorted((type_map.get(f.entity_type, f.entity_type),
                                 relation_map.get(f.relation, f.relation), f.value)
                                for f in items))
        return facts(example.preconditions), facts(example.effects)

    def fit_operator_bridge(self, bridge_id: str, family_a: OperatorExample,
                            family_b: OperatorExample) -> None:
        if not isinstance(bridge_id, str) or not bridge_id.strip():
            raise ValueError("bridge_id must be non-empty")
        if not isinstance(family_a, OperatorExample) or not isinstance(family_b, OperatorExample):
            raise TypeError("operator bridges require OperatorExample values")
        payload = (family_a, family_b)
        if bridge_id in self._seen_operators:
            if self._seen_operators[bridge_id] != payload:
                raise ValueError("operator bridge replay has changed content")
            if bridge_id in self._applied_operators:
                return
        else:
            self._seen_operators[bridge_id] = payload
        # Build only currently unique ontology mappings. Unresolved predicates
        # cannot silently participate in operator equivalence.
        relation_map, type_map = {}, {}
        for source in {f.relation for f in family_a.preconditions + family_a.effects}:
            result = self.align_relation(source)
            if result.status != "aligned":
                return
            relation_map[source] = result.target
        for source in {f.entity_type for f in family_a.preconditions + family_a.effects}:
            result = self.align_type(source)
            if result.status != "aligned":
                return
            type_map[source] = result.target
        sig_a = self._operator_signature(family_a, relation_map, type_map)
        sig_b = self._operator_signature(family_b, {}, {})
        if sig_a == sig_b:
            self._operator_votes[family_a.action][family_b.action] += 1
            self._applied_operators.add(bridge_id)

    def align_operator(self, source_action: str) -> Alignment:
        return self._resolve(self._operator_votes, source_action)
