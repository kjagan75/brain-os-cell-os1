# E004.1G — SQLite-selected graph knowledge-store validation

## Local / Codespaces quick start

1. Open this repository in GitHub Codespaces using `.devcontainer/devcontainer.json`.
2. Install the SQLite-selected E004.1G package dependencies:

```bash
cd e0041g && npm install
```

3. Run the required SQLite-only core contract suite without starting an external database:

```bash
npm run test:sqlite
```

4. Optional research adapter tests and comparative benchmarks are separate. They may require the Neo4j service and credentials/configuration described by the workflow; they are not required for the SQLite core gate:

```bash
npm run test:research
npm run benchmark
```

SQLite is the selected BRAIN-OS persistence backend. The Neo4j service below is optional and must not be required by core install, startup or tests. If intentionally running historical comparison experiments, start it separately:

```bash
docker compose -f ../infra/neo4j/docker-compose.yml up -d
```

Never commit credentials or runtime database files.

## GitHub Actions
The E004.1G workflow validates the selected SQLite implementation. Optional Neo4j comparison jobs may run as research evidence, but they must not be a prerequisite for core SQLite validation. Benchmark and machine-readable validation artifacts are retained by the workflow.

## Scope
SQLite is the selected core backend. Neo4j is optional comparative research only. This milestone does not claim production readiness or authorise a merge to `main`; it validates contract correctness, durability, cache coherence and supported concurrency boundaries.


## Concurrency evidence boundary

The current E004.1G acceptance test opens two SQLite connections in the same process, forces a writer lock, verifies that the competing write fails atomically with a zero busy timeout, then verifies recovery after the lock is released. The adapter opens SQLite in WAL mode with `synchronous=FULL` and foreign-key enforcement enabled.

This is evidence for the tested two-connection lock/recovery case only. The E004.1G experiment has not established or benchmarked multi-process writer coordination, process-crash recovery under contention, or a supported multi-process deployment model. Do not claim those guarantees from this test. Any production process model must be validated separately, including busy-timeout policy, process lifecycle, backup/recovery and deployment topology.
