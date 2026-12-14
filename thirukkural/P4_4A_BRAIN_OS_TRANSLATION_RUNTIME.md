# P4.4A — BRAIN-OS translation runtime

## What this step connects

This milestone adds an executable request path through existing shared BRAIN-OS components:

1. Tamil analysis supplies lexical candidates.
2. The existing language-acquisition adapter submits those candidates through shared P2 ingestion.
3. E004.2B classifies the claims as hypotheses; this step does not self-approve them.
4. The same E004.1P SQLite database persists the knowledge records.
5. The runtime reads the lexical categories and glosses back from SQLite.
6. The existing Tamil grammar composer receives that retrieved lexicon and produces a candidate translation only when every token is supported.

No separate translation database, graph store, external LLM, or language-specific ingestion pipeline is introduced.

## Run it

From the repository root:

```bash
npm install --prefix e0041p --no-audit --no-fund
npm run brain-os:translate
```

This runs the first ten Thirukkural samples. To test custom Tamil text:

```bash
npm run brain-os:translate -- "நான் வீட்டிற்கு செல்கிறேன்"
```

The SQLite file defaults to `.brain-os/brain-os.sqlite`. Override it with `BRAIN_OS_DB_PATH`.

## Output and epistemic status

The output includes the input, result, acquisition counts, persisted knowledge counts, and evidence status. Lexical records created from the current in-repository prototype lexicon remain `hypothesis` records. A successful response is therefore a candidate, not an independently reviewed translation.

Unknown tokens remain unresolved and prevent a complete translation. The runtime does not call ChatGPT or another LLM.

## Current limitations

- The grammar composer is still bounded: ordinary Tamil SOV examples and the existing paired-priority construction are supported; this is not a general classical-Tamil parser.
- The current lexicon is small and in-repository. It is not a broad external dictionary or a trained language model.
- Kurals 2–10 are expected to remain partial until their lexical, morphological, grammatical, and semantic claims are acquired and independently reviewed.
- A candidate output is not proof of translation quality. Expert review and evidence-backed promotion are still required.

## Acceptance checks

- Translation lexicon is read from the shared E004 SQLite store, not silently trusted from the in-memory map.
- P2 ingestion persists candidate claims through the existing pipeline.
- E004.2B retains them as hypotheses.
- Kural 1 produces a candidate output using the retrieved lexicon and existing grammar composer.
- Unknown input is reported as partial with exact unresolved tokens.
- A second runtime invocation can read persisted knowledge.
