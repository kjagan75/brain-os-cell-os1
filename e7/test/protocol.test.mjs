import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const plan = await readFile(new URL("../E7_PLAN.md", import.meta.url), "utf8");

test("E7 protocol freezes partial-observation mechanisms before implementation", () => {
  for (const id of ["PO-01", "PO-02", "PO-03", "PO-04", "PO-05", "PO-06", "PO-07", "PO-08"]) {
    assert.ok(plan.includes(id), `missing frozen observation mechanism ${id}`);
  }
});

test("E7 protocol explicitly separates unknown, absent and present facts", () => {
  assert.match(plan, /unknown \/ observed absent \/ observed present/);
  assert.match(plan, /Missing fields are unknown/);
  assert.match(plan, /Null is not overloaded/);
});

test("E7 protocol prevents evaluator leakage and duplicate evidence inflation", () => {
  assert.match(plan, /evaluator alone owns the complete latent world/i);
  assert.match(plan, /No stable hidden entity IDs, future observations, evaluator labels, generator seeds, or observation masks may leak/i);
  assert.match(plan, /repeated copies of one observation cannot count as independent support/i);
});

test("E7 protocol requires held-out multi-seed evaluation and meaningful controls", () => {
  assert.match(plan, /at least eight deterministic seeds/i);
  for (const baseline of ["no-memory single-frame", "last-observation", "frequency/majority", "random exploration", "shuffled-observation"]) {
    assert.ok(plan.includes(baseline), `missing baseline/control: ${baseline}`);
  }
});

test("E7 protocol retains MNAR identifiability limits and forbids AGI overclaim", () => {
  assert.match(plan, /Value-dependent masking \(MNAR\)/);
  assert.match(plan, /fundamentally unidentifiable/i);
  assert.match(plan, /does not establish real-world perception/i);
});
