# P3.4 — Shared Runtime Relation Governance

## Purpose
P3.4 exposes the P3.3 evidence-backed relation review workflow through the shared BRAIN-OS runtime. Applications use one runtime API rather than reaching into the SQLite store or in-memory classifier directly.

## API
```js
const runtime = await new BrainOsKnowledgeRuntime({ filePath }).open();
const reviewed = await runtime.reviewRelation(relationId, {
  status: "validated", // or "rejected"
  confidence: 0.94,
  provenance: {
    sourceType: "user_input",
    sourceRef: "review:case-id",
    recordedAt: "2026-12-07T21:05:00.000Z"
  },
  evidenceRefs: ["evidence:one"]
});
```

The runtime delegates the transaction to the durable SQLite store, then rehydrates the shared classification and associative retriever. The new status is immediately visible to snapshots and status-filtered searches, and remains available after restart.

## Validation
Runtime tests cover successful review, evidence/provenance rejection, terminal-state protection, retrieval using validated relations and restart persistence. The tests are included in the root regression suite.

## Epistemic boundary
The runtime does not decide whether a relation is true. It requires an explicit caller-supplied review decision and evidence references. A test fixture or API call is not proof that any real-world translation or claim has been validated. Thirukkural translation candidates remain hypotheses until genuinely reviewed against independent linguistic evidence.
