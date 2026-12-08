# A0.9 — Actual BRAIN-OS runtime execution demonstration

## Purpose
Provide a reproducible example showing the actual request and result emitted by the BRAIN-OS runtime, not an answer composed by ChatGPT.

## What executes
`scripts/a09-run-runtime-demo.mjs`:
1. Creates or opens a local E004.1P SQLite database.
2. Seeds one clearly identified, evidence-labelled demonstration fixture if the exact scoped record is not already present.
3. Creates the A0.7 chat application adapter.
4. Invokes the shared cognitive orchestrator with the provider disabled.
5. Emits the actual CognitiveRequest, CognitiveResult and CognitiveTrace as JSON.

The retrieval path uses the shared E004.1P store, E004.2B classification and P3 retrieval adapter. The test asserts that the result came from `shared_memory`, is marked `validated`, includes the fixture evidence reference and records the retrieval trace.

## Run locally
```bash
npm run brain-os:demo:a09
```

Optional database path:
```bash
BRAIN_OS_DEMO_DB_PATH=.brain-os/my-a09-demo.sqlite npm run brain-os:demo:a09
```

The test uses a temporary SQLite database and prints the actual execution JSON in the GitHub Actions log.

## Demonstration input
`What is the BRAIN-OS runtime demonstration?`

## Expected interpretation
The answer is deliberately a seeded fixture, not a claim that BRAIN-OS can answer arbitrary natural-language questions. This demonstrates a real end-to-end shared-runtime request, scoped exact validated-memory retrieval, provider-off operation and trace production. It does not demonstrate autonomous reasoning, language translation, general knowledge acquisition, or AGI.

## Validation
`npm run test:brain-os-ingestion` includes the A0.9 test. The test prints the actual request/result/trace JSON and asserts the exact source, status, answer, evidence reference and trace event.
