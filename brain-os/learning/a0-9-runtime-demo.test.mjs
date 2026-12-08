import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runA09RuntimeDemo } from "../../scripts/a09-run-runtime-demo.mjs";

test("A0.9 emits an actual provider-off BRAIN-OS shared-memory execution", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-a09-"));
  const filePath = join(directory, "runtime-demo.sqlite");
  try {
    const report = await runA09RuntimeDemo({ filePath });
    assert.equal(report.provider, "disabled");
    assert.equal(report.input.task.input.query, "What is the BRAIN-OS runtime demonstration?");
    assert.equal(report.output.status, "completed");
    assert.equal(report.output.source, "shared_memory");
    assert.equal(report.output.epistemicStatus, "validated");
    assert.equal(report.output.output.answer, "This response was retrieved from the shared BRAIN-OS E004.1P knowledge store.");
    assert.ok(report.output.evidenceRefs.includes("a09:fixture-setup"));
    assert.ok(report.trace.events.some(event => event.stage === "shared-memory-retrieval" && event.outcome === "completed"));
    assert.ok(report.trace.knowledgeRefs.includes("a09-shared-runtime-demo-seed"));

    process.stdout.write("\n--- BRAIN-OS ACTUAL EXECUTION (A0.9) ---\n");
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
    process.stdout.write("--- END BRAIN-OS ACTUAL EXECUTION ---\n");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
