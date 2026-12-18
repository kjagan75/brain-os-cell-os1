import test from "node:test";
import assert from "node:assert/strict";
import { EvidenceLedger } from "../src/evidence-ledger.mjs";

test("no evidence is unknown, not observed absent", () => {
  const ledger = new EvidenceLedger();
  assert.equal(ledger.belief("hypothesis-A", "powered").state, "unknown");
  const result = ledger.observe({
    observationId: "frame-1", subjectRef: "hypothesis-A", factKey: "powered", status: "unknown"
  });
  assert.equal(result.recorded, false);
  assert.equal(result.belief.state, "unknown");
});

test("explicit absence remains distinct from an unknown fact", () => {
  const ledger = new EvidenceLedger();
  ledger.observe({
    observationId: "frame-1", subjectRef: "hypothesis-A", factKey: "damaged", status: "absent"
  });
  assert.equal(ledger.belief("hypothesis-A", "damaged").state, "absent");
  assert.equal(ledger.belief("hypothesis-A", "powered").state, "unknown");
});

test("present false and present null are values, not absence", () => {
  const ledger = new EvidenceLedger();
  ledger.observe({
    observationId: "frame-1", subjectRef: "hypothesis-A", factKey: "powered", status: "present", value: false
  });
  ledger.observe({
    observationId: "frame-2", subjectRef: "hypothesis-A", factKey: "calibration", status: "present", value: null
  });
  assert.equal(ledger.belief("hypothesis-A", "powered").state, "present");
  assert.equal(ledger.belief("hypothesis-A", "powered").hypotheses[0].value, false);
  assert.equal(ledger.belief("hypothesis-A", "calibration").hypotheses[0].value, null);
});

test("duplicate evidence from one observation is idempotent", () => {
  const ledger = new EvidenceLedger();
  const record = {
    observationId: "frame-1", subjectRef: "hypothesis-A", factKey: "kind", status: "present", value: "sensor"
  };
  assert.equal(ledger.observe(record).recorded, true);
  const duplicate = ledger.observe(record);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.belief.evidenceCount, 1);
  assert.equal(duplicate.belief.hypotheses[0].support, 1);
});

test("distinct observation IDs provide independent evidence", () => {
  const ledger = new EvidenceLedger();
  for (const observationId of ["frame-1", "frame-2", "frame-3"]) {
    ledger.observe({ observationId, subjectRef: "hypothesis-A", factKey: "kind", status: "present", value: "sensor" });
  }
  const belief = ledger.belief("hypothesis-A", "kind");
  assert.equal(belief.evidenceCount, 3);
  assert.equal(belief.hypotheses[0].support, 3);
  assert.equal(belief.confidence, 0.75);
});

test("contradictory evidence is retained as contested rather than last-write-wins", () => {
  const ledger = new EvidenceLedger();
  ledger.observe({ observationId: "frame-1", subjectRef: "hypothesis-A", factKey: "powered", status: "present", value: true });
  ledger.observe({ observationId: "frame-2", subjectRef: "hypothesis-A", factKey: "powered", status: "present", value: false });
  ledger.observe({ observationId: "frame-3", subjectRef: "hypothesis-A", factKey: "powered", status: "absent" });
  const belief = ledger.belief("hypothesis-A", "powered");
  assert.equal(belief.state, "contested");
  assert.equal(belief.hypotheses.length, 3);
  assert.equal(belief.evidenceCount, 3);
  assert.ok(belief.confidence < 0.5);
});

test("one observation cannot contradict itself for the same subject fact", () => {
  const ledger = new EvidenceLedger();
  ledger.observe({ observationId: "frame-1", subjectRef: "hypothesis-A", factKey: "powered", status: "present", value: true });
  assert.throws(() => ledger.observe({
    observationId: "frame-1", subjectRef: "hypothesis-A", factKey: "powered", status: "present", value: false
  }), /one observation cannot provide contradictory values/);
});

test("different facts in the same observation remain independently admissible", () => {
  const ledger = new EvidenceLedger();
  ledger.observe({ observationId: "frame-1", subjectRef: "hypothesis-A", factKey: "powered", status: "present", value: true });
  ledger.observe({ observationId: "frame-1", subjectRef: "hypothesis-A", factKey: "kind", status: "present", value: "sensor" });
  assert.equal(ledger.belief("hypothesis-A", "powered").evidenceCount, 1);
  assert.equal(ledger.belief("hypothesis-A", "kind").evidenceCount, 1);
});

test("summary is deterministic and sorted", () => {
  const ledger = new EvidenceLedger();
  ledger.observe({ observationId: "frame-1", subjectRef: "B", factKey: "z", status: "absent" });
  ledger.observe({ observationId: "frame-2", subjectRef: "A", factKey: "a", status: "absent" });
  assert.deepEqual(ledger.summary().map(item => [item.subjectRef, item.factKey]), [["A", "a"], ["B", "z"]]);
});

test("invalid or ambiguous evidence records fail closed", () => {
  const ledger = new EvidenceLedger();
  assert.throws(() => ledger.observe({ observationId: "x", subjectRef: "s", factKey: "f", status: "present" }), /requires a scalar value/);
  assert.throws(() => ledger.observe({ observationId: "x", subjectRef: "s", factKey: "f", status: "present", value: Number.NaN }), /requires a scalar value/);
  assert.throws(() => ledger.observe({ observationId: "x", subjectRef: "s", factKey: "f", status: "present", value: Number.POSITIVE_INFINITY }), /requires a scalar value/);
  assert.throws(() => ledger.observe({ observationId: "x", subjectRef: "s", factKey: "f", status: "absent", value: false }), /only present evidence/);
  assert.throws(() => ledger.observe({ observationId: "", subjectRef: "s", factKey: "f", status: "unknown" }), /observationId must be/);
});
