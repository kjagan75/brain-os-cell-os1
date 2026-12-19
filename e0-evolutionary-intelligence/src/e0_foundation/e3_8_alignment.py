"""Conservative cross-family schema alignment using explicit exact mappings only."""
from __future__ import annotations
from dataclasses import replace
from typing import Mapping
from .e3_8_transfer import (
    AbstractSchemaMemory, EntityBinding, StateFact, TransitionExample,
    TransferPrediction,
)

DOMAINS = ("role", "entity_type", "action", "relation", "value")

class ExplicitGrammarAlignment:
    """Align two symbolic grammars only through caller-declared exact mappings.

    Mapping shape: domain -> {(grammar_id, local_token): canonical_token}.
    Unmapped tokens are never matched by spelling or guessed similarity.
    """
    def __init__(self, mappings: Mapping[str, Mapping[tuple[str, str], str]], *, minimum_support: int = 2):
        if set(mappings) - set(DOMAINS):
            raise ValueError("unknown alignment domain")
        self._maps = {d: dict(mappings.get(d, {})) for d in DOMAINS}
        for domain, mapping in self._maps.items():
            reverse = {}
            for key, canonical in mapping.items():
                if (not isinstance(key, tuple) or len(key) != 2
                    or any(not isinstance(x, str) or not x.strip() for x in key)
                    or not isinstance(canonical, str) or not canonical.strip()):
                    raise ValueError(f"invalid {domain} mapping")
                grammar, local = key
                if (grammar, local) in reverse:
                    raise ValueError(f"duplicate {domain} source mapping")
                reverse[(grammar, local)] = canonical
            # One local spelling per canonical token within a grammar is required
            # for safe decoding of predicted effects.
            seen = set()
            for (grammar, _local), canonical in mapping.items():
                pair = (grammar, canonical)
                if pair in seen:
                    raise ValueError(f"ambiguous {domain} reverse mapping")
                seen.add(pair)
        self._memory = AbstractSchemaMemory(minimum_support=minimum_support)

    def _token(self, domain: str, grammar: str, local: str) -> str:
        return self._maps[domain].get((grammar, local), f"UNMAPPED::{grammar}::{local}")

    def _convert(self, item: TransitionExample, grammar: str) -> TransitionExample:
        bindings = tuple(EntityBinding(
            self._token("role", grammar, b.role), b.entity_id,
            self._token("entity_type", grammar, b.entity_type)) for b in item.bindings)
        pre = tuple(StateFact(f.entity_id, self._token("relation", grammar, f.relation),
                              self._token("value", grammar, f.value)) for f in item.preconditions)
        effects = tuple(StateFact(f.entity_id, self._token("relation", grammar, f.relation),
                                  self._token("value", grammar, f.value)) for f in item.effects)
        return TransitionExample(f"{grammar}::{item.example_id}",
            self._token("action", grammar, item.action), bindings, pre, effects)

    def fit(self, examples: tuple[TransitionExample, ...] | list[TransitionExample], *, grammar_id: str) -> None:
        if not isinstance(grammar_id, str) or not grammar_id.strip():
            raise ValueError("grammar_id must be non-empty")
        if not isinstance(examples, (tuple, list)) or any(not isinstance(x, TransitionExample) for x in examples):
            raise TypeError("examples must contain TransitionExample values")
        self._memory.fit([self._convert(x, grammar_id) for x in examples])

    def predict(self, query: TransitionExample, *, grammar_id: str) -> TransferPrediction:
        if not isinstance(query, TransitionExample):
            raise TypeError("query must be a TransitionExample")
        if not isinstance(grammar_id, str) or not grammar_id.strip():
            raise ValueError("grammar_id must be non-empty")
        converted = self._convert(query, grammar_id)
        result = self._memory.predict(converted)
        if result.status != "predicted":
            return result
        reverse = {}
        for domain, mapping in self._maps.items():
            reverse[domain] = { (g, canonical): local for (g, local), canonical in mapping.items() }
        local_by_role = {self._token("role", grammar_id, b.role): b.entity_id for b in query.bindings}
        decoded = []
        for fact in result.effects:
            role = next((b.role for b in converted.bindings if b.entity_id == fact.entity_id), None)
            if role is None:
                return TransferPrediction("abstain")
            local_role = next((b.role for b in query.bindings
                               if self._token("role", grammar_id, b.role) == role), None)
            local_type = next(b.entity_type for b in query.bindings if b.role == local_role)
            rel = reverse["relation"].get((grammar_id, fact.relation))
            val = reverse["value"].get((grammar_id, fact.value))
            if rel is None or val is None:
                return TransferPrediction("abstain")
            decoded.append(StateFact(local_by_role[role], rel, val))
        return TransferPrediction("predicted", tuple(sorted(decoded)), result.support, result.schema_key)
