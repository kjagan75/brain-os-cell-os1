import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { translateWithBrainOs } from "../thirukkural/src/brain-os-translation-runtime.mjs";

// Keep the live experiment isolated: it exercises the same E004.1P store
// implementation but never reads, clears, or writes the user's workspace DB.
const kurals = [
  {
    number: 1,
    tamil: "அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு."
  },
  {
    number: 2,
    tamil: "கற்றதனால் ஆய பயனென்கொல் வாலறிவன் நற்றாள் தொழாஅர் எனின்."
  },
  {
    number: 3,
    tamil: "மலர்மிசை ஏகினான் மாணடி சேர்ந்தார் நிலமிசை நீடுவாழ் வார்."
  },
  {
    number: 6,
    tamil: "பொறிவாயில் ஐந்தவித்தான் பொய்தீர் ஒழுக்க நெறிநின்றார் நீடுவாழ் வார்."
  },
  {
    number: 7,
    tamil: "தனக்குவமை இல்லாதான் தாள்சேர்ந்தார்க் கல்லால் மனக்கவலை மாற்றல் அரிது."
  },
  {
    number: 8,
    tamil: "அறவாழி அந்தணன் தாள்சேர்ந்தார்க் கல்லால் பிறவாழி நீந்தல் அரிது."
  },
  {
    number: 9,
    tamil: "கோளில் பொறியின் குணமிலவே எண்குணத்தான் தாளை வணங்காத் தலை."
  }
];

const directory = await mkdtemp(join(tmpdir(), "brain-os-multi-kural-"));
const filePath = join(directory, "brain-os.sqlite");
let passed = 0;

function report(step, kural, result) {
  process.stdout.write(JSON.stringify({
    step,
    kural: kural.number,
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

try {
  process.stdout.write("BRAIN-OS multi-Kural live acquisition and reuse test\n");
  process.stdout.write(`Isolated database: ${filePath}\n`);
  process.stdout.write("Seven distinct Kurals; reference-supported candidates may be reused, while failed or unverified hypotheses must be reacquired.\n");

  for (const kural of kurals) {
    const first = await translateWithBrainOs({ text: kural.tamil, filePath });
    report("cold acquisition", kural, first);

    assert.equal(first.result.status, "candidate", `Kural ${kural.number} must produce a candidate`);
    assert.equal(first.source, "external_model", `Kural ${kural.number} must be a genuine Qwen acquisition on its first request`);
    assert.equal(first.modelUsed, true);
    assert.equal(first.acquisition.providerCalls, 1, `Kural ${kural.number} must call the provider exactly once`);
    assert.equal(first.knowledge.retained, true, `Kural ${kural.number} must be retained in E004.1P`);
    assert.ok(["validated", "hypothesis"].includes(first.result.epistemicStatus));

    const second = await translateWithBrainOs({ text: kural.tamil, filePath });
    report(first.result.epistemicStatus === "validated" ? "validated memory reuse" : "hypothesis reacquisition", kural, second);

    assert.equal(second.result.status, "candidate");
    if (first.result.epistemicStatus === "validated") {
      assert.equal(second.source, "brain_os", `validated Kural ${kural.number} should be reused from BRAIN-OS`);
      assert.equal(second.modelUsed, false);
      assert.equal(second.acquisition.providerCalls, 0);
      assert.equal(second.result.translation, first.result.translation);
      assert.equal(second.knowledge.knowledgeRef, first.knowledge.knowledgeRef);
      assert.equal(second.knowledge.totalPersistedRecords, first.knowledge.totalPersistedRecords);
    } else {
      assert.equal(second.source, "external_model", `Kural ${kural.number} hypothesis must not be treated as validated memory`);
      assert.equal(second.modelUsed, true);
      assert.equal(second.acquisition.providerCalls, 1, "an unverified translation must be reacquired rather than trusted");
      assert.equal(second.result.epistemicStatus, "hypothesis");
      assert.equal(second.knowledge.totalPersistedRecords, first.knowledge.totalPersistedRecords + 1);
    }

    passed += 1;
    process.stdout.write(`PASS: Kural ${kural.number} acquired; unverified answer was not reused as trusted knowledge.\n`);
  }

  assert.equal(passed, kurals.length);
  process.stdout.write(`\nPASS: all ${passed} Kurals completed acquisition and hypothesis-safety checks. Expected provider calls: ${passed * 2}; hypothesis reuse calls: ${passed}.\n`);
} finally {
  await rm(directory, { recursive: true, force: true });
}
