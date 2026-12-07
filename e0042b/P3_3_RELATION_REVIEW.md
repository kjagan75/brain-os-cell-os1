# P3.3 — Evidence-Backed Relation Review

## Purpose
P3.3 adds a controlled lifecycle for candidate relations. A relation begins as `proposed`; an explicit review decision can move it once to `validated` or `rejected`.

## Review contract
Both `KnowledgeClassification` and `SqliteKnowledgeStore` expose `reviewRelation(id, decision)`.

A decision must include:
- `status`: `validated` or `rejected`
- `confidence`: finite value in [0, 1]
- `provenance`: source type, source reference and ISO timestamp
- `evidenceRefs`: at least one evidence reference

Review provenance must come from a direct observation, user input, experiment or external reference. A system-generated inference cannot validate itself. A validated relation must have evidence. Rejected relations also retain the evidence or review reference supporting the rejection.

Only `proposed` relations can be reviewed. Validated and rejected states are terminal in this lifecycle; a second review attempt is rejected. SQLite updates the relation and store revision in one transaction. Per-instance writes are serialized so two competing decisions cannot both win.

## Retrieval behaviour
The existing retriever can select relation statuses. Consumers can query only validated relations by passing `relationStatuses: ["validated"]`; proposed candidates remain separately inspectable.

## Validation
Tests cover review acceptance/rejection, evidence requirements, provenance restrictions, terminal state, competing review attempts, restart persistence and retrieval after validation.

## Scope limits
This is an explicit review workflow, not an autonomous truth detector. A human or trusted evidence-producing process must supply the decision and supporting references.
