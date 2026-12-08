import test from "node:test";
import assert from "node:assert/strict";
import { parseConllu } from "../src/ud-conllu-parser.mjs";
import { buildLanguageAcquisitionRecords } from "../src/brain-os-language-acquisition-core.mjs";

const sample = [
  "# sent_id = 1",
  "# text = என் பையன்கள் வந்தார்கள் .",
  "# source = A Grammar of Modern Tamil",
  "1\tஎன்\tநான்\tPRON\t_\tAnimacy=Anim|Case=Gen|Gender=Com|Number=Sing|Person=1|PronType=Prs\t2\tnmod:poss\t_\tTranslit=eṉ",
  "2\tபையன்கள்\tபையன்\tNOUN\t_\tCase=Nom|Number=Plur\t3\tnsubj\t_\t_",
  "3\tவந்தார்கள்\tவா\tVERB\t_\tMood=Ind|Tense=Past|VerbForm=Fin\t0\troot\t_\t_",
  "4\t.\t.\tPUNCT\t_\tPunctType=Peri\t3\tpunct\t_\t_",
  ""
].join("\n");

test("parses Tamil CoNLL-U lemmas, morphology, syntax and exact source locators", () => {
  const [sentence] = parseConllu(sample, { sourceUrl: "https://example.test/ta.conllu" });
  assert.equal(sentence.sentId, "1");
  assert.equal(sentence.text, "என் பையன்கள் வந்தார்கள் .");
  assert.equal(sentence.tokens.length, 4);
  assert.equal(sentence.tokens[0].lemma, "நான்");
  assert.equal(sentence.tokens[0].morphology.Case, "Gen");
  assert.equal(sentence.tokens[2].deprel, "root");
  assert.ok(sentence.tokens[2].claims.some(claim => claim.type === "syntax"));
  assert.match(sentence.locator, /#L4-L7&sent_id=1/);
});

test("skips multiword ranges and empty nodes while retaining ordinary tokens", () => {
  const input = [
    "# sent_id = 2",
    "# text = foo bar",
    "1-2\tfoo bar\t_\t_\t_\t_\t_\t_\t_\t_",
    "1\tfoo\tfoo\tNOUN\t_\t_\t0\troot\t_\t_",
    "1.1\tghost\tghost\tX\t_\t_\t_\t_\t_\t_",
    "2\tbar\tbar\tNOUN\t_\t_\t1\tobj\t_\t_",
    ""
  ].join("\n");
  const [sentence] = parseConllu(input);
  assert.deepEqual(sentence.tokens.map(token => token.surface), ["foo", "bar"]);
});

test("rejects malformed CoNLL-U rows rather than silently ingesting them", () => {
  assert.throws(() => parseConllu("# sent_id = 3\n1\ttoo-few\tcolumns"), /column count/);
});

test("shared language acquisition accepts evidence-backed morphology claims without invented glosses", () => {
  const result = buildLanguageAcquisitionRecords({
    entries: [{ locator: "https://example.test/tamil.conllu#L1-L1", text: "வந்தான்" }],
    source: {
      sourceId: "ud:ta-fixture", sourceType: "corpus", licence: "CC-BY-SA-4.0",
      register: "modern-written", languages: ["ta"]
    },
    recordedAt: "2026-12-08T00:00:00.000Z",
    language: "ta",
    analyse: () => ({
      tokens: [{
        surface: "வந்தான்", lemma: "வா", category: "VERB",
        claims: [
          { type: "lemma", value: "வா" },
          { type: "morphology", value: { Tense: "Past", Person: "3" } },
          { type: "syntax", value: { head: 0, dependency: "root" } }
        ]
      }]
    })
  });
  assert.equal(result.records.length, 1);
  assert.deepEqual(result.records[0].claims.map(claim => claim.type), ["lemma", "morphology", "syntax"]);
  assert.ok(result.records[0].claims.every(claim => claim.evidenceRefs.length === 1));
});

test("uses exact CoNLL-U row locators when tokenized forms are segmented differently in sentence text", () => {
  const result = buildLanguageAcquisitionRecords({
    entries: [{ locator: "https://example.test/tamil.conllu#L1-L2", text: "வேலையைச் செய்வானேன் ." }],
    source: {
      sourceId: "ud:ta-fixture", sourceType: "corpus", licence: "CC-BY-SA-4.0",
      register: "modern-written", languages: ["ta"]
    },
    recordedAt: "2026-12-08T00:00:00.000Z",
    language: "ta",
    analyse: () => ({
      tokens: [{
        surface: "செய்வான்", lemma: "செய்", category: "VERB",
        sourceLine: 10, tokenId: "5",
        claims: [{ type: "lemma", value: "செய்" }]
      }]
    })
  });
  assert.equal(result.records.length, 1);
  assert.deepEqual(result.records[0].sourceSpan, { unit: "conllu-row", line: 10, tokenId: "5" });
  assert.match(result.records[0].claims[0].evidenceRefs[0], /line:10:token:5/);
});
