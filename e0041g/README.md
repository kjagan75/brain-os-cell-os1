# E004.1G — SQLite-selected graph knowledge-store validation

## Local / Codespaces quick start

1. Open this repository in GitHub Codespaces using `.devcontainer/devcontainer.json`.
2. Install the SQLite-selected E004.1G package dependencies:

```bash
cd e0041g && npm install
```

3. Run the core SQLite contract tests and benchmarks without starting an external database:

```bash
npm test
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
