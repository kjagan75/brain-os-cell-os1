# E004.1G — Graph-first Knowledge Architecture Evaluation

## Status
- Design and implementation branch: `e004-1g-neo4j-graph-architecture`
- Base: E004.1P SQLite candidate branch head `9e612f173e32c52021108281e28506b6808cc352`
- Status: TECHNICAL FEASIBILITY COMPLETE; backend-selection decision INCONCLUSIVE.
- Reviewed workflow: #47627437132 (success); evidence artifact: 15978387195.
- Results and limitations: see [E0041G_RESULTS.md](./E0041G_RESULTS.md).
- No changes to `main`, E004.1, or E004.1P.

## Objective
Evaluate Neo4j Community Edition as a graph-native persistence candidate for BRAIN-OS knowledge, while retaining the accepted SQLite implementation as a fair relational baseline. The experiment evaluates graph modelling and retrieval, not general intelligence.

## Architecture hypothesis
A connected property graph is a better primary knowledge representation than isolated records when BRAIN-OS must traverse multi-hop relationships, represent evidence and contradictions, and build nested domain abstractions. Neo4j may improve the ergonomics and latency of graph traversal, but it is not assumed to outperform SQLite on all workloads.

## Data model
- `(:Knowledge {id, kind, content, createdAt, metadataJson})`
- `(:Graph {id, name, level, revision})`
- `(:Knowledge)-[:RELATED_TO {kind, weight, createdAt}]->(:Knowledge)`
- `(:Graph)-[:CONTAINS]->(:Knowledge)`
- `(:Graph)-[:CONTAINS]->(:Graph)`
- `(:Knowledge)-[:DERIVED_FROM]->(:Knowledge)`
- `(:Knowledge)-[:SUPPORTED_BY]->(:Evidence)` (future provenance stage; not implemented here)

Relationship semantics are stored as data on a stable relationship type where appropriate; do not generate Cypher identifiers from untrusted input. Graph nodes are logical groupings in one database, not separate physical databases.

## Workloads
1. Create a deterministic synthetic graph with 1,000 and 10,000 knowledge nodes and approximately three directed relationships per node.
2. Batch insert nodes and relationships.
3. Indexed point lookup by stable ID.
4. Bounded multi-hop traversal (depth 1–3).
5. Verify node/relationship counts and deterministic result shape.
6. Compare Neo4j with a SQLite relational representation using the same node/edge dataset and query intent.
7. Report write time, point-read latency, traversal p50/p95, database size where available, process RSS/heap and environment versions.

The 100,000-node scale is a future stress test, not a mandatory first CI gate.

## Pre-registered acceptance
- Neo4j Community starts reliably in Docker in GitHub Actions.
- All automated tests pass, including constraints, round-trip properties, relationships, bounded traversal and invalid input rejection.
- 1,000- and 10,000-node benchmark datasets are deterministic and both backends verify exact node/edge counts.
- Raw JSON metrics and a human-readable report are uploaded as an artifact.
- No data-loss or silent-reset behaviour.
- Performance is reported honestly; no requirement that Neo4j must beat SQLite. Selection requires weighing traversal performance, write/read performance, memory, operational complexity and developer ergonomics.
- No merge to `main`.

## Codespaces / local development
- Use the repository's `.devcontainer` configuration and `infra/neo4j/docker-compose.yml`.
- Neo4j Community is a separate Docker service with a named volume.
- Credentials are supplied by environment variables; never commit secrets.
- Codespaces storage is not a production backup. Export/backup and restore policies remain future work.

## Non-goals
- No production deployment or external persistent hosted database.
- No automatic LLM-based knowledge classification.
- No abstraction generation or cache implementation in this gate; this stage establishes a durable graph representation and measures traversal. Hierarchical abstraction and cache coherence are later E004 stages.
- No replacement or deletion of the E004.1 JSON or E004.1P SQLite implementations.

## Reproducibility
- Pin Node.js, Neo4j image and npm dependencies.
- Use deterministic IDs, topology and seed.
- Preserve source commit, workflow run, raw benchmark JSON and report.
- Distinguish GitHub-hosted Linux runner measurements from Codespaces and Windows measurements.
