# M16.2 — Foundational Knowledge Model and Temporal World Model

## Purpose
Give BRAIN-OS an explicit, inspectable representation of entities, properties, relations, events, time and evidence. This is a small operational ontology kernel, not an encyclopaedia or a claim that the system understands the world generally.

## Reused research and project foundations
- Knowledge representation: typed entities and subject–predicate–object assertions (RDF-style triples), with application-level typing and provenance.
- Event modelling: event records plus participant roles, separating an event from static properties.
- Temporal databases: valid-time intervals (when a statement is true in the represented world) separated from observed-time (when the system recorded it).
- Epistemic status and provenance: observed, validated, inferred, hypothesis, refuted and superseded; source references and confidence retained.
- Continual learning: append new observations, preserve historical intervals, and query the state as-of a time.
- Existing BRAIN-OS SQLite connection is reused; no second database is introduced.

## Core schema
- Entity: id, kind, label, creation time, source.
- Assertion: subject, predicate, object, property/relation kind, valid-from/to, observed-at, epistemic status, source, confidence.
- Event: type, occurred-at, observed-at, status, source.
- Event participant: entity and role in an event.

## Operational rules
1. Every assertion has a known subject entity and a provenance source.
2. Relations must reference an existing object entity; properties carry JSON values.
3. Hypothesis/refuted/superseded assertions are excluded from default reasoning input.
4. Valid-time and observed-time are distinct; as-of queries use valid time.
5. Contradictions are retained as competing assertions; this milestone does not silently overwrite or resolve them.
6. Events are inserted atomically with their participants.
7. Only trusted statuses are exported to the symbolic reasoning interface.
8. The world model stores representation, not a causal explanation. Temporal order or correlation alone is not causation.

## M16.2 demonstration
The M16.1 learned conveyor displacement is stored as a provenance-bearing property of a conveyor entity, with an associated transition-observed event and participants. Trusted assertions can be exported into RE facts. The paired M13/M15 experiment remains the source of the learned transition evidence.

## Acceptance gates
- SQLite schema can be created idempotently on an existing cognitive-kernel database.
- Entities, properties, relations and events round-trip with provenance.
- As-of queries respect valid-time intervals.
- Untrusted epistemic statuses are excluded from default queries and reasoning export.
- Invalid entity references and invalid temporal intervals are rejected.
- Event and participant insertion is atomic.
- Unit tests pass and CI executes an M16.2 integration demo/report.
- No AGI, open-domain ontology, causal-discovery or broad transfer claim.

## Known limitations
No natural-language parsing, automated ontology induction, entity resolution across sources, belief revision, probabilistic fusion, causal discovery or spatial/physical simulator is implemented. JSON property values are not yet strongly typed beyond serialisability. The next experiment should test whether an unfamiliar task can be represented from observations without supplying its ontology in advance.
