import test from "node:test";
import assert from "node:assert/strict";
import { buildAbstractionSummary } from "../src/abstraction-summary.mjs";

function fixtureStore({ reverse = false, cycle = false } = {}) {
  const graphs = new Map([
    ["root", { id: "root", name: "Root", level: 0, revision: 2 }],
    ["child", { id: "child", name: "Child", level: 1, revision: 3 }],
    ["grandchild", { id: "grandchild", name: "Grandchild", level: 2, revision: 4 }]
  ]);
  const contents = new Map([
    ["root", {
      nodes: [{ id: "b", kind: "Fact", content: "B" }, { id: "a", kind: "Fact", content: "A" }],
      edges: [{ from: "a", to: "b", kind: "RELATED", weight: 1 }],
      childGraphs: [{ id: "child", name: "Child", level: 1 }]
    }],
    ["child", {
      nodes: [{ id: "c", kind: "Fact", content: "C" }],
      edges: [{ from: "b", to: "c", kind: "SUPPORTS", weight: 0.8 }],
      childGraphs: [{ id: "grandchild", name: "Grandchild", level: 2 }]
    }],
    ["grandchild", {
      nodes: [{ id: "d", kind: "Fact", content: "D" }],
      edges: [],
      childGraphs: cycle ? [{ id: "root", name: "Root", level: 0 }] : []
    }]
  ]);
  return {
    async getGraph(id) { return graphs.get(id) ?? null; },
    async getGraphContents(id) {
      const item = contents.get(id);
      if (!item) throw new Error("missing graph contents");
      const clone = value => structuredClone(value);
      const result = clone(item);
      if (reverse) { result.nodes.reverse(); result.edges.reverse(); result.childGraphs.reverse(); }
      return result;
    }
  };
}

test("summary is deterministic across insertion order and includes nested dependencies", async () => {
  const a = await buildAbstractionSummary(fixtureStore(), "root");
  const b = await buildAbstractionSummary(fixtureStore({ reverse: true }), "root");
  assert.deepEqual(a, b);
  assert.deepEqual(a.dependencies.graphIds, ["child", "grandchild", "root"]);
  assert.deepEqual(a.dependencies.nodeIds, ["a", "b", "c", "d"]);
  assert.match(a.graphRevision, /^[a-f0-9]{64}$/);
  assert.equal(a.truncated, false);
});

test("summary reports node and edge truncation explicitly", async () => {
  const summary = await buildAbstractionSummary(fixtureStore(), "root", { maxNodes: 2, maxEdges: 1 });
  assert.equal(summary.truncated, true);
  assert.ok(summary.truncation.nodes > 0);
  assert.ok(summary.truncation.edges > 0);
  assert.equal(summary.nodes.length, 2);
  assert.equal(summary.edges.length, 1);
});

test("summary enforces graph-depth bound and reports omitted descendants", async () => {
  const summary = await buildAbstractionSummary(fixtureStore(), "root", { maxGraphDepth: 1 });
  assert.equal(summary.truncated, true);
  assert.equal(summary.truncation.graphs, 1);
  assert.deepEqual(summary.dependencies.graphIds, ["child", "root"]);
});

test("summary rejects containment cycles", async () => {
  await assert.rejects(() => buildAbstractionSummary(fixtureStore({ cycle: true }), "root"), /cycle detected/);
});

test("summary rejects missing graphs, invalid bounds and invalid adapter", async () => {
  await assert.rejects(() => buildAbstractionSummary(fixtureStore(), "absent"), /graph not found/);
  await assert.rejects(() => buildAbstractionSummary(fixtureStore(), "root", { maxNodes: 0 }), /maxNodes/);
  await assert.rejects(() => buildAbstractionSummary({}, "root"), /store must implement/);
});


test("revision fingerprint distinguishes different per-graph revision vectors with equal sums", async () => {
  const first = fixtureStore();
  const second = fixtureStore();
  const original = first.getGraph;
  first.getGraph = async id => { const graph = await original(id); return graph && ({ ...graph, revision: ({ root: 1, child: 4, grandchild: 4 })[id] }); };
  const originalSecond = second.getGraph;
  second.getGraph = async id => { const graph = await originalSecond(id); return graph && ({ ...graph, revision: ({ root: 2, child: 3, grandchild: 4 })[id] }); };
  const a = await buildAbstractionSummary(first, "root");
  const b = await buildAbstractionSummary(second, "root");
  assert.notEqual(a.graphRevision, b.graphRevision);
});
