import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { SqliteKnowledgeRetrieval } from "../../e0042b/src/sqlite-knowledge-retrieval.mjs";

const ALPHABET_ID = "e4-e7.1:english:alphabet";
const VOWELS_ID = "e4-e7.1:english:vowels";
const SOURCE = "E4-E7.1/English-Level-1/teaching-fixture";

function requireText(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new TypeError(label + " is required");
  return value.trim();
}

function decodeRecord(record, expectedUnit) {
  if (!record) return null;
  let value;
  try { value = JSON.parse(record.content); } catch { return null; }
  return value?.unit === expectedUnit ? value : null;
}

export async function runEnglishLevel1Pilot({ databasePath, alphabet = "abcdefghijklmnopqrstuvwxyz", vowels = ["a","e","i","o","u"], heldOut = ["q","x","z","?"] } = {}) {
  requireText(databasePath, "databasePath");
  if (typeof alphabet !== "string" || !/^[a-z]+$/.test(alphabet) || new Set(alphabet).size !== alphabet.length) {
    throw new TypeError("alphabet must be a unique lowercase a-z teaching sequence");
  }
  if (!Array.isArray(vowels) || vowels.length === 0 || vowels.some(value => typeof value !== "string" || !/^[a-z]$/.test(value))) {
    throw new TypeError("vowels must be a non-empty list of lowercase letters");
  }
  if (new Set(vowels).size !== vowels.length || vowels.some(value => !alphabet.includes(value))) {
    throw new TypeError("vowels must be unique members of the taught alphabet");
  }
  if (!Array.isArray(heldOut) || heldOut.some(value => typeof value !== "string" || value.length !== 1)) {
    throw new TypeError("heldOut must contain single-character probes");
  }

  const store = await new SqliteKnowledgeStore({ filePath: databasePath }).open();
  try {
    const retrieval = new SqliteKnowledgeRetrieval({ store });
    const recordedAt = new Date().toISOString();
    const provenance = { sourceType: "experiment", sourceRef: SOURCE, recordedAt };
    const teachingRecords = [
      {
        id: ALPHABET_ID,
        content: JSON.stringify({ unit: "alphabet", sequence: alphabet }),
        kind: "rule", status: "hypothesis", confidence: 1,
        tags: ["language:en","english:level-1","alphabet"],
        provenance, evidenceRefs: []
      },
      {
        id: VOWELS_ID,
        content: JSON.stringify({ unit: "vowels", letters: [...vowels] }),
        kind: "concept", status: "hypothesis", confidence: 1,
        tags: ["language:en","english:level-1","vowels"],
        provenance, evidenceRefs: []
      }
    ];

    for (const record of teachingRecords) {
      if (!retrieval.getRecord(record.id)) await retrieval.addRecord(record);
    }
    retrieval.refresh();

    const alphabetRecord = decodeRecord(retrieval.getRecord(ALPHABET_ID), "alphabet");
    const vowelRecord = decodeRecord(retrieval.getRecord(VOWELS_ID), "vowels");
    if (!alphabetRecord || !vowelRecord) throw new Error("persisted Level 1 teaching records could not be retrieved");

    const knownLetters = new Set([...alphabetRecord.sequence]);
    const knownVowels = new Set(vowelRecord.letters);
    const classify = letter => {
      if (typeof letter !== "string" || !/^[a-z]$/.test(letter) || !knownLetters.has(letter)) {
        return { input: letter, classification: "unknown", confidence: 0, abstained: true };
      }
      return {
        input: letter,
        classification: knownVowels.has(letter) ? "vowel" : "consonant",
        confidence: 0.95,
        abstained: false,
        rule: "alphabet-membership plus stored vowel set"
      };
    };

    const results = heldOut.map(classify);
    const expected = new Map([["q","consonant"],["x","consonant"],["z","consonant"]]);
    const scored = results.filter(item => expected.has(item.input));
    const correct = scored.filter(item => item.classification === expected.get(item.input)).length;
    const unknownProbe = results.find(item => item.input === "?");

    return {
      milestone: "E4-E7.1",
      pilot: "English Level 1 — alphabet and vowel/consonant classification",
      interface: {
        memory: "E004.1P SqliteKnowledgeStore",
        retrieval: "E004.2B SqliteKnowledgeRetrieval",
        patternTransfer: "bounded rule application over held-out letters; not a claim that E5/E6 engines were invoked",
        selfEvaluation: "pilot-level confidence and abstention check; not a substitute for E7 independent review"
      },
      teachingSource: SOURCE,
      teachingRecords: [ALPHABET_ID, VOWELS_ID],
      persistedRecordCount: store.count,
      retrievalRevision: retrieval.revision,
      results,
      evaluation: {
        heldOutKnownLetters: scored.length,
        correctKnownLetters: correct,
        accuracy: scored.length ? correct / scored.length : null,
        unknownProbeAbstained: unknownProbe?.abstained === true,
        passed: scored.length > 0 && correct === scored.length && unknownProbe?.abstained === true
      },
      claimBoundary: "This pilot learns from an explicit alphabet/vowel teaching fixture, persists and retrieves it through E4, then applies a rule to held-out probes. It does not establish autonomous English acquisition, E5/E6 engine integration, E7 acceptance, or essay-writing ability."
    };
  } finally {
    await store.close();
  }
}
