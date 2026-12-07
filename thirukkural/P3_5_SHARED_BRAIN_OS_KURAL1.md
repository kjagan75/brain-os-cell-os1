# P3.5 — Thirukkural Kural 1 Through Shared BRAIN-OS

## Execution path
The existing bounded Tamil prototype supplies a translation candidate. The shared BRAIN-OS runtime validates the records, stores them in SQLite, closes the process, reopens the database, and retrieves the candidate and interpretive notes by following the persisted relation graph.

This is one shared runtime, not a separate Thirukkural knowledge engine.

## Executable command
```sh
npm install --prefix e0041p --no-audit --no-fund
node thirukkural/run-kural1-through-brain-os.mjs
```

## Expected request and retrieved response
- Input Tamil: `அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு.`
- Retrieved English candidate: `Just as A is the first of all letters, the Primordial One is the first principle of the world.`
- Interpretive note: `ஆதி பகவன்` is rendered as “the Primordial One”; religious and philosophical interpretations may differ. `முதற்றே` is treated as a poetic form conveying priority or being first.

The command emits the full structured JSON response, including ingestion counts, retrieval path, record IDs, relation status, source attribution and epistemic status.

## Epistemic boundary
The English candidate is produced by the existing bounded TLI prototype, not independently composed by BRAIN-OS. BRAIN-OS is responsible for validation, persistence, restart recovery and associative retrieval. The translation and notes remain `hypothesis` records with confidence 0.6 and proposed links; they are not validated translations.

## Validation
The Thirukkural CI workflow executes this command and the application tests. The root regression suite also runs the shared runtime governance tests.
