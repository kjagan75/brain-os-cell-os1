"""E3.9.7: prediction-error-driven, provenance-preserving model revision."""
from __future__ import annotations
from dataclasses import dataclass, field
from .e3_9_6_relational_action_learning import LiftedActionModel, RelFact, apply_lifted_model

@dataclass(frozen=True)
class TransitionEvidence:
    evidence_id: str
    context: str
    action: str
    arguments: tuple[str, ...]
    before: frozenset[RelFact]
    observed_after: frozenset[RelFact]
    def __post_init__(self):
        if not self.evidence_id or not self.context or not self.action:
            raise ValueError("evidence_id, context and action are required")
        if len(set(self.arguments)) != len(self.arguments):
            raise ValueError("action arguments must identify distinct objects")

@dataclass(frozen=True)
class ModelVersion:
    version: int
    context: str
    model: LiftedActionModel
    parent_version: int | None
    evidence_ids: tuple[str, ...]
    reason: str

@dataclass(frozen=True)
class RevisionResult:
    classification: str
    predicted_after: frozenset[RelFact] | None
    version: int
    supporting_evidence: int
    reason: str

def _lift(fact, arguments):
    positions = {value: f"$arg{index}" for index, value in enumerate(arguments)}
    return RelFact(fact.predicate, tuple(positions.get(value, value) for value in fact.arguments))

def _lift_delta(before, after, arguments):
    return (
        frozenset(_lift(f, arguments) for f in after - before),
        frozenset(_lift(f, arguments) for f in before - after),
    )

@dataclass
class PredictionRevisionEngine:
    base_model: LiftedActionModel
    min_support: int = 4
    versions: list[ModelVersion] = field(default_factory=list)
    _evidence: dict = field(default_factory=dict)
    _seen_ids: set[str] = field(default_factory=set)
    _conflicted: set[str] = field(default_factory=set)

    def __post_init__(self):
        if isinstance(self.min_support, bool) or not isinstance(self.min_support, int) or self.min_support < 2:
            raise ValueError("min_support must be an integer >= 2")
        if not self.versions:
            self.versions.append(ModelVersion(1, "*", self.base_model, None, (), "initial learned model"))

    def _model_for(self, context):
        for version in reversed(self.versions):
            if version.context == context:
                return version
        return self.versions[0]

    def predict(self, evidence):
        version = self._model_for(evidence.context)
        if evidence.action != version.model.name:
            return None, version
        return apply_lifted_model(evidence.before, version.model, evidence.arguments), version

    def observe(self, evidence):
        if evidence.evidence_id in self._seen_ids:
            current = self._model_for(evidence.context)
            return RevisionResult("duplicate_evidence", None, current.version, 0,
                                  "evidence identifiers are single-use")
        self._seen_ids.add(evidence.evidence_id)
        predicted, current = self.predict(evidence)
        if predicted is None:
            return RevisionResult("unmodelled_action_or_precondition", None, current.version, 0,
                                  "model cannot make a supported prediction")
        if predicted == evidence.observed_after:
            return RevisionResult("prediction_confirmed", predicted, current.version, 0,
                                  "observed outcome matches prediction")
        actual_adds, actual_deletes = _lift_delta(
            evidence.before, evidence.observed_after, evidence.arguments)
        residual = (actual_adds - current.model.adds, actual_deletes - current.model.deletes)
        if not residual[0] and not residual[1]:
            return RevisionResult("unexplained_state_mismatch", predicted, current.version, 0,
                                  "difference is not represented by action effects")
        by_context = self._evidence.setdefault(evidence.context, {})
        by_context.setdefault(residual, set()).add(evidence.evidence_id)
        if len([key for key, ids in by_context.items() if ids]) > 1:
            self._conflicted.add(evidence.context)
            return RevisionResult("contradictory_evidence", predicted, current.version,
                                  len(by_context[residual]),
                                  "inconsistent residual effects; revision withheld")
        if evidence.context in self._conflicted:
            return RevisionResult("contradictory_evidence", predicted, current.version,
                                  len(by_context[residual]), "context quarantined pending review")
        support = len(by_context[residual])
        if support < self.min_support:
            return RevisionResult("candidate_change", predicted, current.version, support,
                                  "prediction error retained; more independent evidence required")
        revised = LiftedActionModel(
            current.model.name, current.model.arity, current.model.requires,
            frozenset(set(current.model.adds) | set(residual[0])),
            frozenset(set(current.model.deletes) | set(residual[1])),
            current.model.support + support)
        next_version = ModelVersion(
            max(v.version for v in self.versions) + 1, evidence.context, revised,
            current.version, tuple(sorted(by_context[residual])),
            "promoted consistent context-specific prediction-error evidence")
        self.versions.append(next_version)
        return RevisionResult("model_revised", None, next_version.version, support,
                              "new context-specific model version promoted")

    def audit(self):
        return tuple({
            "version": v.version, "context": v.context, "parent_version": v.parent_version,
            "evidence_ids": v.evidence_ids, "reason": v.reason,
            "adds": tuple(sorted((f.predicate, f.arguments) for f in v.model.adds)),
            "deletes": tuple(sorted((f.predicate, f.arguments) for f in v.model.deletes)),
        } for v in self.versions)
