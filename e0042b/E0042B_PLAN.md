# E004.2B — Knowledge Classification

## Purpose
Define a backend-neutral, explicit and auditable representation for BRAIN-OS knowledge. This is the implementation workstream for the canonical E004.2 Knowledge Classification objective. It complements E004.2A activation; it does not replace it.

## Core distinction
A knowledge item's **meaning/type**, **epistemic status**, **confidence**, **provenance**, and **activation** are different dimensions:
- kind says what the item represents;
- epistemic status says how it is currently regarded;
- confidence is an explicit bounded estimate, not truth;
- provenance records where the item came from;
- evidence references identify supporting or refuting material;
- semantic relations describe knowledge relationships;
- E004.2A synapses describe computational activation influence, not semantic truth or causality.

No automatic natural-language inference is performed in this stage. Callers must explicitly provide classification fields. Missing or invalid classification is rejected rather than guessed.

## Knowledge item schema (v1)
```js
{
  id, content,
  kind,                         // concept | entity | event | observation | rule | hypothesis | goal | skill | procedure | decision | plan | constraint | metric
  status,                       // observed | inferred | hypothesis | validated | refuted | superseded
  confidence,                   // finite number in [0, 1]
  tags,                         // sorted unique strings
  provenance: {
    sourceType,                 // direct_observation | user_input | experiment | external_reference | system_inference | imported_knowledge
    sourceRef, recordedAt       // non-empty stable reference and ISO-8601 timestamp
  },
  evidenceRefs                  // sorted unique non-empty references
}
```

Confidence is not inferred from status. A validated/refuted item must cite at least one evidence reference. A hypothesis may have confidence but is not treated as validated.

## Semantic relation schema (v1)
```js
{
  id, from, to,
  type,                         // supports | contradicts | derived_from | part_of | instance_of | causes | precedes | associated_with | requires | achieves
  status,                       // proposed | validated | rejected
  confidence,                   // finite number in [0, 1]
  provenance, evidenceRefs
}
```
Relations are directed and refer to existing knowledge item IDs. A validated relation must cite evidence. Relation type is a semantic assertion, not an activation synapse. No automatic contradiction resolution or causal inference is claimed.

## API
- `normalizeKnowledgeRecord(record)`: validate and return a canonical defensive copy.
- `normalizeKnowledgeRelation(relation)`: validate and return a canonical defensive copy.
- `KnowledgeClassification`: add records and relations, retrieve individual items, list deterministic snapshots and query relations incident to an item.
- No update/delete, persistence adapter, natural-language classifier, learning, activation scheduling or inference in v1.

## Acceptance criteria
1. Reject missing/unknown kinds, statuses, relation types and source types.
2. Reject invalid IDs, content, timestamps, confidence, tags and evidence references.
3. Require evidence for validated/refuted knowledge and validated relations.
4. Reject duplicate IDs, missing relation endpoints and self-relations.
5. Preserve confidence independently from epistemic status.
6. Return defensive copies; caller mutation must not mutate internal state.
7. Sort records, relations, tags and evidence references deterministically.
8. Keep semantic relations distinct from E004.2A synapses.
9. Unit tests and root regression suite pass in CI.
10. No database or LLM dependency; Node.js 20+ only.

## Explicit non-goals
No automatic text classification, embeddings, semantic search, confidence calibration, contradiction resolution, causal discovery, synaptic plasticity, persistence, distributed synchronization or AGI claim. These require separate experiments and evidence.

## Integration path
E004.1 remains the durable storage foundation. This module defines the canonical typed payload to be stored in its metadata or a future versioned repository. Persistence integration will be a separate tested step; this module must not couple itself to SQLite, Neo4j or a specific graph adapter.

E004.2A remains the activation substrate. A later integration stage may map knowledge items to neurons and selected semantic relations to activation links, but must not assume every semantic relation is an excitatory or inhibitory synapse.

## Acceptance statement
Passing this milestone demonstrates that BRAIN-OS can represent and validate explicitly classified knowledge with provenance and typed relationships. It does not demonstrate that BRAIN-OS can autonomously understand or classify arbitrary natural-language input.
