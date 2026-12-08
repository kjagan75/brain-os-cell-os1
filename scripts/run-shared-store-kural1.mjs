import assert from "node:assert/strict";
import { resolve } from "node:path";
import { translateWithBrainOs } from "../thirukkural/src/brain-os-translation-runtime.mjs";

const tamil = "அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு.";
const filePath = resolve(process.env.BRAIN_OS_DB_PATH ?? ".brain-os/brain-os.sqlite");

function report(label, result) {
  process.stdout.write(JSON.stringify({
    step: label,
    input: result.input,
    source: result.source,
    modelUsed: result.modelUsed,
    providerCalls: result.acquisition.providerCalls,
    epistemicStatus: result.acquisition.epistemicStatus,
    response: result.result.translation,
    retained: result.knowledge.retained,
    knowledgeRef: result.knowledge.knowledgeRef,
    totalPersistedRecords: result.knowledge.totalPersistedRecords,
    error: result.acquisition.error ?? null
  }, null, 2) + "\n");
}

process.stdout.write("BRAIN-OS shared-store Kural 1 smoke test\n");
process.stdout.write(`Database: ${filePath}\n`);
process.stdout.write("This test uses the configured E004.1P database in place. It does not create, clear, or reset a database.\n");

const first = await translateWithBrainOs({ text: tamil, filePath });
report("first request (cold-or-existing-memory)", first);

if (first.result.status !== "candidate") {
  process.stderr.write("\nSTOP: no translation candidate was produced. Check QWEN_API_KEY, QWEN_BASE_URL and QWEN_MODEL if this was a memory miss.\n");
  process.exitCode = 1;
} else {
  const second = await translateWithBrainOs({ text: tamil, filePath });
  report("second identical request (warm reuse)", second);

  assert.equal(second.result.status, "candidate", "second request should return an answer");
  assert.equal(second.source, "brain_os", "second request should be served from shared BRAIN-OS memory");
  assert.equal(second.acquisition.providerCalls, 0, "warm reuse must not call Qwen");

  if (first.source === "external_model") {
    assert.equal(first.knowledge.retained, true, "cold Qwen answer must be retained in E004.1P");
    process.stdout.write("\nPASS: Qwen acquisition was retained and the repeated request reused BRAIN-OS memory without another provider call.\n");
  } else {
    assert.equal(first.source, "brain_os");
    process.stdout.write("\nPASS: the shared BRAIN-OS store already knew Kural 1; both requests were served without calling Qwen. Cold acquisition was therefore not exercised.\n");
  }
}
