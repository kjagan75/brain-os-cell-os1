import test from "node:test";
import assert from "node:assert/strict";
import { parseWiktionaryEntry } from "../src/wiktionary-entry-parser.mjs";

test("extracts English senses and Tamil translation candidates without flattening polysemy", () => {
  const page = [
    "==English==",
    "===Noun===",
    "# A quality of being honest.",
    "====Translations====",
    "* Tamil: {{t|ta|நேர்மை}}",
    "# A statement that is true.",
    "====Translations====",
    "* Tamil: {{t+|ta|உண்மை}}",
    "===Verb===",
    "# To tell the truth.",
    "====Translations====",
    "* Tamil: {{t|ta|உண்மையைச் சொல்}}",
    "==Tamil==",
    "===பெயர்ச்சொல்===",
    "# unrelated Tamil definition"
  ].join("\n");
  const senses = parseWiktionaryEntry(page, { languageCode: "en", targetLanguage: "ta" });
  assert.equal(senses.length, 3);
  assert.equal(senses[0].pos, "noun");
  assert.equal(senses[0].definition, "A quality of being honest.");
  assert.deepEqual(senses[0].translations, ["நேர்மை"]);
  assert.deepEqual(senses[1].translations, ["உண்மை"]);
  assert.equal(senses[2].pos, "verb");
});

test("extracts Tamil senses and English translations from the Tamil section only", () => {
  const page = [
    "==English==",
    "===Noun===",
    "# English-only definition",
    "==Tamil==",
    "===பெயர்ச்சொல்===",
    "# அறம்; நல்வழி.",
    "====மொழிபெயர்ப்புகள்====",
    "* English: {{t|en|virtue}} {{t+|en|righteousness}}",
    "===வினைச்சொல்===",
    "# செய்யுதல்.",
    "====மொழிபெயர்ப்புகள்====",
    "* English: {{t|en|to do}}"
  ].join("\n");
  const senses = parseWiktionaryEntry(page, { languageCode: "ta", targetLanguage: "en" });
  assert.equal(senses.length, 2);
  assert.equal(senses[0].pos, "noun");
  assert.deepEqual(senses[0].translations, ["virtue", "righteousness"]);
  assert.equal(senses[1].pos, "verb");
});

test("ignores unsupported headings and malformed translation templates conservatively", () => {
  const page = [
    "==English==",
    "===Pronunciation===",
    "# should not be a lexical sense",
    "===Noun===",
    "# A [[linked|linked]] meaning {{lb|en|rare}}.",
    "* {{t|ta}}",
    "==Tamil==",
    "===பெயர்ச்சொல்===",
    "# outside the requested language"
  ].join("\n");
  const senses = parseWiktionaryEntry(page, { languageCode: "en", targetLanguage: "ta" });
  assert.equal(senses.length, 1);
  assert.equal(senses[0].definition, "A linked meaning .");
  assert.deepEqual(senses[0].translations, []);
});

test("rejects unsupported or same-language extraction requests", () => {
  assert.throws(() => parseWiktionaryEntry("", { languageCode: "en", targetLanguage: "en" }), /different supported/);
});
