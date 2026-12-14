# P4.3D — Evidence-based review of associative knowledge

## Goal
Move semantic relationships from proposed to validated or rejected only after an independent evidence check. Review uses the existing E004 review API and SQLite relation store.

## Implementation
- `reviewLanguageRelations` accepts explicit review decisions for existing proposed relations.
- Each decision identifies the relation, validated/rejected outcome, confidence, reviewer provenance and evidence references.
- At least one evidence reference must be independent of the original proposal.
- Every review reference is passed to a caller-supplied evidence verifier; a false result or verifier error leaves the relation proposed.
- Successful decisions are committed through the existing `knowledgeStore.reviewRelation` method, which applies E004's atomic status transition and provenance validation.
- Already reviewed or missing relations remain unresolved; the module never silently overwrites a previous decision.

## Architecture alignment
This is a review capability within the existing BRAIN-OS cognitive/knowledge architecture. It adds no language-specific engine, graph database, second store, or mandatory LLM. Evidence resolution is an adapter boundary; the verifier must be connected to an actual evidence source before production use.

## Tests and acceptance boundary
Tests exercise validation, rejection, independent-evidence requirements, verifier failure, missing IDs and immutable terminal review status against the real SQLite store. These are lifecycle and policy tests, not proof that arbitrary external evidence is true or that the system can autonomously judge semantics. A production evidence verifier and auditable reviewer identity remain deployment requirements.
