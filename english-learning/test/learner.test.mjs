import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { learnEnglish, classifyWord, analyseSentence, inflectVerb, writeParagraph, evaluateEnglishLevels, persistEnglishModel } from "../src/learner.mjs";

test("EN-001 Levels 1-6 pass their held-out capability checks", () => {
  const model = learnEnglish();
  const result = evaluateEnglishLevels(model);
  assert.equal(result.passed, 6, JSON.stringify(result.checks));
  assert.deepEqual(result.checks.map(item => item.level), [1,2,3,4,5,6]);
});

test("alphabet and basic morphology generalise beyond memorised forms", () => {
  const model = learnEnglish();
  assert.equal(model.alphabet.length, 26);
  assert.equal(classifyWord("teachers", model).lemma, "teacher");
  assert.equal(classifyWord("played", model).lemma, "play");
  assert.equal(classifyWord("reads", model).lemma, "read");
});

test("new sentence combines learned word classes and SVO order", () => {
  const model = learnEnglish();
  const result = analyseSentence("The student reads a book.", model);
  assert.equal(result.roles.subject, "student");
  assert.equal(result.roles.verb, "reads");
  assert.equal(result.roles.object, "book");
  assert.equal(result.pattern, "subject-verb-object");
});

test("tense generation applies learned inflection patterns", () => {
  const model = learnEnglish();
  assert.equal(inflectVerb("walk","past",model), "walked");
  assert.equal(inflectVerb("help","present",model,"teacher"), "helps");
  assert.equal(inflectVerb("learn","future",model), "will learn");
});

test("paragraph is composed from supplied facts rather than a stored essay", () => {
  const model = learnEnglish();
  const result = writeParagraph({ topic:"My School", facts:[
    {subject:"My school",verb:"be",object:"a welcoming place"},
    {subject:"I",verb:"learn",object:"many subjects"},
    {subject:"My teacher",verb:"help",object:"students"},
    {subject:"My friends",verb:"play",object:"games with me"}
  ]}, model);
  assert.equal(result.sentenceCount, 4);
  assert.match(result.paragraph, /my teacher helps students\./);
  assert.match(result.paragraph, /Finally, my friends play games with me\./);
});

test("learned English knowledge survives SQLite close and reopen", async () => {
  const directory = await mkdtemp(join(tmpdir(),"brain-os-en001-"));
  const filePath = join(directory,"english.sqlite");
  let store = new SqliteKnowledgeStore({filePath});
  try {
    await store.open();
    const model = learnEnglish();
    const before = await persistEnglishModel(model,store,"2026-12-18T00:00:00.000Z");
    const expected = store.list().map(row => row.id).sort();
    await store.close();
    store = new SqliteKnowledgeStore({filePath});
    await store.open();
    assert.deepEqual(store.list().map(row => row.id).sort(),expected);
    assert.equal(store.count,before.persisted);
  } finally {
    await store.close().catch(()=>{});
    await rm(directory,{recursive:true,force:true});
  }
});
