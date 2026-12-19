import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openEnglishLearner } from "../src/layered-english-learner.mjs";

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "brainos-en-e4-e7-"));
  const filePath = join(dir, "knowledge.sqlite");
  const opened = await openEnglishLearner(filePath);
  let closed = false;
  const close = async () => { if (!closed) { closed = true; await opened.close(); } };
  t.after(async () => { await close(); await rm(dir, { recursive: true, force: true }); });
  return { ...opened, close, filePath };
}

test("Level 1 learns letter categories and abstains on an unknown symbol", async t => {
  const { learner } = await fixture(t);
  await learner.trainAlphabet([
    { letter: "a", category: "vowel" }, { letter: "e", category: "vowel" },
    { letter: "i", category: "vowel" }, { letter: "b", category: "consonant" },
    { letter: "c", category: "consonant" }, { letter: "d", category: "consonant" }
  ]);
  assert.equal(learner.classifyLetter("b").category, "consonant");
  assert.equal(learner.classifyLetter("?").abstained, true);
});

test("Level 2 learns vocabulary categories and refuses unseen words", async t => {
  const { learner } = await fixture(t);
  await learner.trainVocabulary([
    { word: "teacher", category: "noun" }, { word: "student", category: "noun" },
    { word: "learn", category: "verb" }, { word: "read", category: "verb" },
    { word: "kind", category: "adjective" }
  ]);
  assert.equal(learner.classifyWord("teacher").category, "noun");
  assert.equal(learner.classifyWord("spaceship").abstained, true);
});

test("Level 3 infers sentence role order and composes an unseen combination", async t => {
  const { learner } = await fixture(t);
  await learner.trainSyntax([{ order: "SVO" }, { order: "SVO" }, { order: "SVO" }]);
  assert.equal(learner.composeSentence({ subject: "The pupil", verb: "opens", object: "a book" }).sentence, "The pupil opens a book.");
});

test("Level 4 learns tense pairs and generalises the regular -ed pattern", async t => {
  const { learner } = await fixture(t);
  await learner.trainTense([
    { base: "walk", past: "walked" }, { base: "help", past: "helped" },
    { base: "play", past: "played" }, { base: "go", past: "went" }
  ]);
  assert.equal(learner.transformPast("go").past, "went");
  assert.equal(learner.transformPast("jump").past, "jumped");
  assert.equal(learner.transformPast("be").abstained, true);
});

test("Level 5 retrieves learned school propositions and creates an evidence-linked essay", async t => {
  const { learner } = await fixture(t);
  await learner.learnSchoolFacts([
    "My school welcomes students",
    "Teachers explain lessons",
    "Students read books",
    "The library has many books",
    "Friends play games during breaks",
    "Students practise writing",
    "The classroom has desks"
  ]);
  const result = learner.writeSchoolEssay({ targetWords: 100 });
  assert.equal(result.abstained, false);
  assert.equal(result.wordCount, 100);
  assert.ok(result.evidenceIds.length >= 5);
  assert.match(result.essay, /school/i);
});

test("SQLite restart preserves learned levels and generated essay evidence", async t => {
  const { learner, close, filePath } = await fixture(t);
  await learner.trainAlphabet([{ letter: "a", category: "vowel" }, { letter: "b", category: "consonant" }, { letter: "e", category: "vowel" }, { letter: "c", category: "consonant" }]);
  await learner.trainVocabulary([{ word: "teacher", category: "noun" }, { word: "learn", category: "verb" }, { word: "kind", category: "adjective" }, { word: "student", category: "noun" }]);
  await learner.trainSyntax([{ order: "SVO" }, { order: "SVO" }, { order: "SVO" }]);
  await learner.learnSchoolFacts(["My school welcomes students", "Teachers explain lessons", "Students read books", "Friends play games", "The library has books"]);
  await close();
  const reopened = await openEnglishLearner(filePath);
  try {
    assert.equal(reopened.learner.classifyLetter("a").category, "vowel");
    assert.equal(reopened.learner.classifyWord("teacher").category, "noun");
    assert.equal(reopened.learner.composeSentence({ subject: "A student", verb: "reads", object: "a story" }).abstained, false);
    assert.equal(reopened.learner.writeSchoolEssay({ targetWords: 100 }).wordCount, 100);
  } finally { await reopened.close(); }
});

test("training rejects malformed examples instead of silently inventing labels", async t => {
  const { learner } = await fixture(t);
  await assert.rejects(() => learner.trainAlphabet([{ letter: "?", category: "vowel" }]), /invalid alphabet example/);
});
