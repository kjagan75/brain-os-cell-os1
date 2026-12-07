# E004.1G.2 — Abstraction summary and cache contract

## Purpose
Validate whether nested graph abstractions can be constructed, retrieved and cached consistently across Neo4j Community and the SQLite baseline. This is a persistence/correctness gate, not the E004.2 neural activation engine.

## Terminology
- **Graph abstraction:** a named logical graph containing knowledge nodes and/or child graph abstractions.
- **Summary:** a deterministic, bounded snapshot derived from a graph abstraction. It contains selected node facts, typed relationship facts, nested graph membership and provenance/dependency identifiers. It is not an LLM-generated paraphrase.
- **Contributor:** any node, relationship or graph-membership edge included in, or used to derive, a summary.
- **Cache entry:** a summary plus its dependency set, graph revision and summary schema version.

## Canonical summary contract
Both adapters must return the same canonical structure:
```js
{
  schemaVersion: 1,
  graphId: "…",
  graphRevision: 0,
  bounds: { maxGraphDepth: 3, maxNodes: 500, maxEdges: 1500 },
  nodes: [{ id, kind, content, createdAt, metadata }],
  edges: [{ from, to, kind, weight, createdAt }],
  childGraphs: [{ id, name, level }],
  dependencies: {
    nodeIds: ["…"],
    edgeIds: ["from|kind|to"],
    graphIds: ["…"]
  }
}
```
All arrays must be sorted deterministically by stable identifiers. The implementation must reject invalid bounds, detect cycles in nested graph containment, and stop at configured bounds without silently returning a summary that claims to be complete. A bounded/truncated result must carry an explicit `truncated` indicator and truncation counts.

## Required API behaviour
1. Create a graph abstraction and attach knowledge nodes or child graphs.
2. Build a summary recursively, with configurable maximum graph depth, node count and edge count.
3. Retrieve the summary and its dependencies.
4. Cache the summary with a bounded TTL/size policy; a cache hit must return the same canonical summary as a fresh build when the graph has not changed.
5. Mutations must invalidate every cached summary that depends on the changed contributor:
   - node content/kind/metadata update or deletion;
   - relationship create, update or deletion;
   - graph membership attach/detach;
   - child graph change, including nested descendants.
6. An unrelated mutation must not invalidate summaries that do not depend on it.
7. After a relevant mutation commits, the next read must rebuild or fail closed; it must never return stale summary data.
8. Cache invalidation must occur only after a successful durable mutation. Failed/rolled-back writes must not publish new revisions or evict valid entries unnecessarily.
9. Cache state is derived and disposable. The graph store remains the source of truth.

## Correctness test matrix
Run the same contract against Neo4j and SQLite:
- cold cache miss builds the summary;
- second read is a warm hit with canonical equality;
- nested child graph content is included within configured bounds;
- stable ordering is independent of insertion order;
- cycles and invalid bounds are rejected safely;
- a node content update invalidates summaries that include that node;
- a relationship weight/type mutation invalidates summaries that include that edge;
- node/relationship deletion invalidates dependent summaries;
- child graph membership changes invalidate parent summaries;
- nested descendant mutation invalidates all ancestor summaries that depend on it;
- unrelated graph mutation leaves an unaffected summary valid;
- failed mutation does not corrupt cache/revision state;
- after every relevant mutation, stale-read count remains exactly zero.

## Benchmark workloads
Measure separately:
- cold summary build latency;
- warm cache-hit latency;
- relevant mutation + invalidation latency;
- first read after invalidation (rebuild latency);
- cache hit ratio under repeated mixed reads/writes;
- memory consumed by cached summaries and dependency indexes.

Use deterministic fixtures, at least one warm-up and at least five measured repetitions. Preserve raw samples. Compare identical canonical summary payloads and contributor sets across backends.

## Implementation constraints
- Keep the existing Neo4j and SQLite baselines intact; add the same public contract to comparison adapters.
- Do not use an LLM to generate summaries in this gate.
- Do not treat a cache TTL as correctness invalidation. TTL may bound memory/lifetime, but dependency-aware invalidation is mandatory.
- Do not return stale cached content when revision/dependency validation fails.
- Avoid invalidating every summary on every write unless a documented fallback is temporarily used and its correctness/performance cost is measured.
- Do not merge to `main`.

## Exit criteria
- Both backends pass the full contract matrix.
- Canonical summaries and dependency sets match exactly.
- Relevant mutations invalidate all and only dependent summaries.
- Stale-read count is zero.
- Benchmark artifact retains raw samples and environment metadata.
- Results report correctness and performance trade-offs separately.

## Relationship to E004.2
Only after this gate and the remaining E004.1G review are complete should E004.2A begin. E004.2A will define neuron/synapse state and the deterministic wave contract; it must consume a backend-neutral graph interface and must not depend directly on Neo4j-specific APIs.


## Snapshot consistency requirements (E004.1G closure addition)
A summary build must not combine graph contents from different committed revisions.

1. Capture each graph's revision immediately before reading that graph's contents.
2. After all bounded graph contents have been collected, read the complete sorted revision vector again.
3. Accept the summary only when the before and after vectors are identical.
4. On mismatch, discard the candidate and retry a bounded number of times; after the retry budget is exhausted, fail closed and do not cache or return the candidate.
5. The cache's post-build revision check remains as a second validation boundary.
6. Cache hits validate the complete dependency revision vector before returning the cached value. A read concurrent with a later commit may linearize at its successful validation point; a read started after a committed mutation must observe the new revision.

The Neo4j adapter uses one shared session, so operations on that session must remain sequential. Snapshot validation must not use overlapping transactions on the same session.

## Mutation API parity additions
Both comparison adapters must expose equivalent operations for:
- updating and deleting a typed relationship;
- detaching a knowledge node from a graph;
- detaching a child graph from its parent;
- updating graph name/level metadata.

Each successful mutation must advance revisions for the directly affected graph and all containing ancestors in the same durable transaction. No-op or failed mutations must not advance revisions. For relationship mutations, only graphs containing both endpoints are dependencies. For graph metadata updates, the graph and its containing ancestors are dependencies.

## Required concurrency and rollback evidence
- Force a mutation after a graph's contents have been read but before its revision is revalidated; prove the candidate is rejected and a fresh candidate is returned.
- Run the same scenario through the real Neo4j adapter and through the SQLite adapter.
- Verify relationship update/delete, node detach, child-graph detach and graph metadata changes against both adapters.
- Verify cycle rejection and invalid/missing mutation targets do not publish revision changes.
- Preserve the existing failed-transaction rollback checks and stale-read count of zero.
