# P3.2 — Shared BRAIN-OS Runtime and Kural 1 Retrieval

## Shared runtime
`brain-os/runtime/knowledge-runtime.mjs` composes the existing E004.1P SQLite store and E004.2B knowledge classification/retrieval APIs.

The runtime:
- Validates incoming knowledge records and semantic relations against E004.2B contracts.
- Persists records and relationships in the shared SQLite database.
- Rejects conflicting IDs rather than silently overwriting knowledge.
- Treats identical repeated ingestion as idempotent.
- Rehydrates the shared classification and associative retriever after opening the database.
- Exposes `ingest`, `search`, `snapshot` and `close`.

## Kural 1 integration
`thirukkural/src/brain-os-kural1-seed.mjs` converts the current bounded Kural 1 translator's candidate output into shared BRAIN-OS knowledge records and proposed relations.

`thirukkural/src/brain-os-kural1-runtime.mjs` runs this flow:
1. Prepare the Kural 1 Tamil source, English candidate and interpretive notes.
2. Persist them through the shared BRAIN-OS runtime.
3. Close the runtime to simulate a process restart.
4. Reopen the same SQLite database.
5. Search using the Tamil source and retrieve the connected English candidate and notes through stored relations.

Executable demonstration:

```sh
npm install --prefix e0041p --no-audit --no-fund
node thirukkural/run-kural1-through-brain-os.mjs
```

## Important epistemic boundary
The current bounded Tamil prototype supplies the English candidate. The shared BRAIN-OS runtime persists, restores and retrieves that candidate; it does not yet independently generate a general Tamil-to-English translation.

The translation and notes are stored as `hypothesis` records with confidence 0.6 and proposed relations. They are explicitly not reviewed or validated translations. The source Tamil text is stored as observed input.

## Validation
The Thirukkural integration tests verify the exact input, candidate output, interpretive notes, restart recovery, relation path, idempotent ingestion and conflict rejection.
