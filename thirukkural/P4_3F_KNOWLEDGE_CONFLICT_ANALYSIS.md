# P4.3F — Knowledge conflict analysis

## Purpose

Detect and expose competing knowledge claims through the existing BRAIN-OS associative knowledge layer. Preserve evidence and review state, and avoid silently choosing a preferred claim.

## Implementation

- analyseKnowledgeConflicts reads relations from the existing E004 knowledgeStore.listRelations() API.
- Alternative targets are reported only for relation types the caller explicitly declares mutually exclusive in the current context. This matters for language knowledge: multiple translations may be valid synonyms or different senses, so multiple translates_to edges are not automatically contradictions.
- Rejected relations are excluded from active competing-claim groups but remain stored for audit.
- Proposed and validated claims are both visible in the report, with relation IDs, confidence, evidence references and provenance.
- Explicit contradicts relations are surfaced separately from competing-target analysis.
- Reports are deterministic, carry the E004 store revision, and are read-only. They do not update confidence, validate/reject claims, or choose a winner.

## Resolution policy

Conflict analysis is not adjudication. A later review must use the existing P4.3D reviewLanguageRelations path and its independent evidence verifier. A conflict remains unresolved until explicit evidence-backed decisions are applied. The analyzer does not treat confidence as truth and does not infer that a higher-confidence claim wins.

## Architecture alignment

This is a cognitive/associative capability over the existing shared E004 SQLite store. It adds no separate conflict database, graph engine, language-specific translator, or mandatory LLM.

## Acceptance checks

- Detect two different targets for an explicitly exclusive relation type.
- Preserve proposed and validated claims and their independent evidence/provenance.
- Exclude rejected claims from active conflict reports without deleting them.
- Do not assume translations are mutually exclusive unless the caller supplies that context.
- Surface explicit contradiction edges separately.
- Prove analysis is read-only and leaves the E004 revision and relation states unchanged.

## Boundaries

These tests validate deterministic conflict reporting over stored relationships. They do not prove autonomous truth discovery, production conflict resolution, or general Tamil-to-English translation.
