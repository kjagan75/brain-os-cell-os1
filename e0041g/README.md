# E004.1G — Neo4j Community graph evaluation

## Local / Codespaces quick start

1. Open this repository in GitHub Codespaces using `.devcontainer/devcontainer.json`.
2. Start Neo4j Community Edition from the repository root:

```bash
docker compose -f infra/neo4j/docker-compose.yml up -d
```

3. Install both benchmark packages:

```bash
cd e0041p && npm install
cd ../e0041g && npm install
```

4. Run tests and the comparison:

```bash
NEO4J_PASSWORD=brainos-local-change-me npm test
NEO4J_PASSWORD=brainos-local-change-me npm run benchmark
```

Neo4j Browser: http://localhost:7474  
Bolt endpoint: bolt://localhost:7687

The local compose file uses a named Docker volume for Neo4j data. Change the example password before exposing ports beyond your private development environment. Never commit real credentials.

## GitHub Actions
The E004.1G workflow starts a temporary Neo4j Community Edition service, runs graph tests and compares a deterministic graph workload with the SQLite relational baseline. The service is ephemeral; benchmark artifacts are retained for 90 days.

## Scope
This is an architecture and performance evaluation. It does not replace E004.1P, promote Neo4j to the production source of truth, or implement the later abstraction/cache stages.
