# E004.1G — Graph-first Knowledge Architecture Evaluation

## Status
- Evaluation branch: `e004-1g-fair-comparison`
- Backend decision: **SQLite selected as the BRAIN-OS knowledge-store implementation** for the current embedded/local profile.
- Neo4j: retained only as an optional research/comparison implementation; it is not a core runtime dependency or an E004.1G closure prerequisite.
- E004.1G status: OPEN pending SQLite contract, durability, concurrency, integration and independent-review gates.
- Reviewed workflow: #47627437132 (success); evidence artifact: 15978387195.
- Results and limitations: see [E0041G_RESULTS.md](./E0041G_RESULTS.md).
- No changes to `main`, E004.1, or E004.1P.

## Objective
Evaluate graph persistence options. The evaluation is complete enough to select SQLite for BRAIN-OS; this plan now governs validation of that selected SQLite implementation. The experiment evaluates graph modelling and retrieval, not general intelligence.

## Architecture hypothesis
A connected property graph is a better primary knowledge representation than isolated records when BRAIN-OS must traverse multi-hop relationships, represent evidence and contradictions, and build nested domain abstractions. The graph model and public store contract remain backend-neutral, while SQLite is the selected durable implementation. Neo4j measurements remain historical comparative evidence only.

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
- Performance is reported honestly; no requirement that Neo4j must beat SQLite. The recorded decision weighs traversal performance, write/read performance, memory, operational complexity and developer ergonomics; E004.1G now validates SQLite rather than reopening selection.
- No merge to `main`.

## Codespaces / local development
- Core BRAIN-OS development and tests must run with SQLite and must not require Docker, a Neo4j service, or Neo4j credentials.
- Neo4j may be started separately only for optional comparative experiments using `infra/neo4j/docker-compose.yml`.
- SQLite database location, lifecycle, migration and backup boundaries must be explicit; never commit runtime database files or secrets.
- Codespaces storage is not a production backup. Export/backup and restore policies remain future work.

## Non-goals
- No production deployment or external persistent hosted database.
- No reopening of the SQLite-versus-Neo4j backend selection within E004.1G.
- No automatic LLM-based knowledge classification.
- No abstraction generation or cache implementation in this gate; this stage establishes a durable graph representation and measures traversal. Hierarchical abstraction and cache coherence are later E004 stages.
- No replacement or deletion of the E004.1 JSON or E004.1P SQLite implementations.

## Reproducibility
- Pin Node.js, Neo4j image and npm dependencies.
- Use deterministic IDs, topology and seed.
- Preserve source commit, workflow run, raw benchmark JSON and report.
- Distinguish GitHub-hosted Linux runner measurements from Codespaces and Windows measurements.
