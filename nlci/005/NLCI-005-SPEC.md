# NLCI-005 — Evidence Assessment Metadata

**Status:** Initial deterministic prototype
**Workstream:** Natural Language Cognitive Interface (NLCI)
**Dependencies:** NLCI-001 through NLCI-004; read-only evidence adapter
**Runtime:** Node.js 22+
**Isolation:** `nlci/005/**` and `.github/workflows/nlci-005.yml` only.

## Objective

Assess the *availability and declared metadata* of evidence references attached to NLCI-004 grounding candidates. Preserve the distinction between a language-derived mention, a lexical grounding candidate, a knowledge record, and evidence metadata. This milestone does not decide whether evidence actually proves, refutes, or is relevant to a claim.

## Input and adapter contract

`assessNLCIEvidence(groundingResult, evidenceSource)` accepts an NLCI-004 result and a read-only structural adapter exposing `listEvidence()`.

Each evidence record must contain:
- `id`: unique non-empty evidence reference ID;
- `knowledgeId`: exact target knowledge-record ID;
- `stance`: source-declared `supports`, `contradicts`, `contextual`, or `unknown`;
- `sourceType`: non-empty declared source category;
- `sourceRef`: non-empty provenance reference;
- `recordedAt`: valid ISO-8601 timestamp.

Evidence content is intentionally not required or interpreted. This contract is an adapter boundary, not a change to E004.2B's knowledge schema.

## Assessment policy

1. Resolve evidence references by exact ID only; do not use lexical or semantic matching.
2. Require the evidence record's `knowledgeId` to equal the grounding candidate's `knowledgeId`. A mismatched target is reported separately and excluded from stance counts.
3. Preserve the evidence source's declared stance; do not infer stance from text.
4. Report missing references, target mismatches, recognized stance counts, source-type counts, and distinct provenance references.
5. Produce descriptive metadata states: `no_evidence_references`, `unresolved_evidence_references`, `target_mismatch_only`, `mixed_declared_stances`, `support_only_metadata`, `contradiction_only_metadata`, `context_only_metadata`, or `unknown_stance_metadata`.
6. Source diversity is descriptive only. Different source references do not prove independence, credibility, accuracy, or corroboration.
7. Do not compute a truth score, support probability, evidence quality score, calibrated confidence, or claim-level verdict.
8. Preserve NLCI-004 candidate and epistemic statuses unchanged. Ambiguous grounding remains ambiguous.
9. Never write to the evidence source, knowledge classification, graph, memory, or persistence layer.
10. Return deterministic, deeply immutable output.

## Output

Versioned `schemaVersion: 1`, `capability: "NLCI-005"`, source NLCI-004 record identity/hash, per-mention candidate assessments, exact evidence-reference resolution details, metadata counts, and explicit non-inference policy.

## Explicit non-goals

No natural-language entailment, semantic relevance, evidence-quality judgement, source credibility ranking, source-independence inference, contradiction resolution, fact checking, truth determination, confidence aggregation, Bayesian/Wilson calculations, knowledge-status promotion, relation creation, graph writes, LLM, embeddings, or network access.

## Acceptance criteria

- Accept valid NLCI-004 grounding results and read-only evidence adapters.
- Resolve evidence IDs exactly and deterministically.
- Separate target mismatches from evidence belonging to the candidate.
- Preserve declared stances and source metadata without interpreting evidence text.
- Distinguish missing, mismatched, mixed, and single-stance metadata states.
- Preserve all NLCI-004 candidate statuses and knowledge epistemic statuses.
- Demonstrate no mutation of the evidence source.
- Reject malformed envelopes, records, duplicate evidence IDs, and invalid timestamps.
- Return deterministic deeply immutable output.
- Run NLCI-001 through NLCI-005 regression on Node.js 22, 24 and 26.
- Modify only the NLCI-005 directory and its dedicated workflow.

## Example

If a grounding candidate references `ev-1` and `ev-2`, and the evidence adapter declares one as `supports` and one as `contradicts`, NLCI-005 reports `mixed_declared_stances`. This means only that the stored metadata contains both labels; it does not mean the underlying evidence is relevant, valid, or genuinely contradictory.
