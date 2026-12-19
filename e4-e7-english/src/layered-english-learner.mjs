import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { SqliteKnowledgeRetrieval } from "../../e0042b/src/sqlite-knowledge-retrieval.mjs";

const now = () => new Date().toISOString();
const clean = value => String(value ?? "").trim();
const words = value => clean(value).match(/[A-Za-z']+/g) ?? [];
const slug = value => clean(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export class LayeredEnglishLearner {
  constructor({ store, source = "english-layered-training" } = {}) {
    if (!store) throw new Error("an open E004.1P store is required");
    this.store = store;
    this.retrieval = new SqliteKnowledgeRetrieval({ store });
    this.source = source;
    this.model = {
      alphabet: new Map(), vocabulary: new Map(), syntax: null,
      tense: new Map(), facts: [], training: [], rules: []
    };
    this.#loadPersisted();
  }

  #loadPersisted() {
    for (const record of this.retrieval.listRecords()) {
      const m = record.tags ?? [];
      if (m.includes("english:letter")) {
        const [letter, category] = record.content.split("|");
        this.model.alphabet.set(letter, category);
      } else if (m.includes("english:word")) {
        const [word, category] = record.content.split("|");
        this.model.vocabulary.set(word, category);
      } else if (m.includes("english:syntax")) {
        this.model.syntax = record.content;
      } else if (m.includes("english:tense")) {
        const [base, past] = record.content.split("|");
        this.model.tense.set(base, past);
      } else if (m.includes("english:school-fact")) {
        this.model.facts.push({ id: record.id, text: record.content });
      } else if (m.includes("english:training")) {
        this.model.training.push(record.content);
      } else if (m.includes("english:rule")) {
        this.model.rules.push(record.content);
      }
    }
  }

  async #remember({ id, content, kind = "observation", status = "observed", confidence = 1, tags = [], evidenceRefs = [] }) {
    const existing = this.store.get(id);
    if (existing) return existing;
    const record = await this.retrieval.addRecord({
      id, content, kind, status, confidence, tags,
      provenance: { sourceType: "experiment", sourceRef: this.source, recordedAt: now() },
      evidenceRefs
    });
    return record;
  }

  async trainAlphabet(examples) {
    if (!Array.isArray(examples)) throw new Error("alphabet examples must be an array");
    for (const item of examples) {
      const letter = clean(item.letter).toLowerCase();
      const category = clean(item.category).toLowerCase();
      if (!/^[a-z]$/.test(letter) || !["vowel", "consonant"].includes(category)) throw new Error("invalid alphabet example");
      await this.#remember({ id: "en-letter-" + letter, content: letter + "|" + category, tags: ["english:letter", "level:1"] });
      this.model.alphabet.set(letter, category);
    }
    if (examples.length < 4) throw new Error("alphabet training needs at least four labelled examples");
    const vowels = [...this.model.alphabet].filter(([, category]) => category === "vowel").map(([letter]) => letter).sort();
    await this.#remember({ id: "en-rule-alphabet-vowels", content: "Vowels observed in the training examples: " + vowels.join(","), kind: "rule", status: "inferred", confidence: 0.9, tags: ["english:rule", "level:1"] });
    return { learned: examples.length, knownLetters: this.model.alphabet.size, rule: "classify letters by the labelled vowel/consonant examples" };
  }

  async trainVocabulary(examples) {
    if (!Array.isArray(examples)) throw new Error("vocabulary examples must be an array");
    for (const item of examples) {
      const word = clean(item.word).toLowerCase();
      const category = clean(item.category).toLowerCase();
      if (!/^[a-z]+$/.test(word) || !["noun", "verb", "adjective"].includes(category)) throw new Error("invalid vocabulary example");
      await this.#remember({ id: "en-word-" + word, content: word + "|" + category, tags: ["english:word", "level:2"] });
      this.model.vocabulary.set(word, category);
    }
    if (examples.length < 4) throw new Error("vocabulary training needs at least four labelled examples");
    await this.#remember({ id: "en-rule-vocabulary-category", content: "Words are classified using categories learned from labelled vocabulary examples.", kind: "rule", status: "inferred", confidence: 0.82, tags: ["english:rule", "level:2"] });
    return { learned: examples.length, knownWords: this.model.vocabulary.size };
  }

  async trainSyntax(examples) {
    if (!Array.isArray(examples) || examples.length < 3) throw new Error("syntax training needs at least three labelled sentence patterns");
    const orders = examples.map(x => clean(x.order).toUpperCase());
    if (!orders.every(x => /^[SVO]{3}$/.test(x)) || new Set(orders).size !== 1) throw new Error("training examples do not support one consistent three-role order");
    this.model.syntax = orders[0];
    await this.#remember({ id: "en-rule-syntax-" + orders[0].toLowerCase(), content: orders[0], kind: "rule", status: "inferred", confidence: 0.86, tags: ["english:syntax", "level:3"] });
    return { learned: examples.length, inferredOrder: this.model.syntax };
  }

  async trainTense(examples) {
    if (!Array.isArray(examples) || examples.length < 3) throw new Error("tense training needs at least three base/past pairs");
    for (const item of examples) {
      const base = clean(item.base).toLowerCase(), past = clean(item.past).toLowerCase();
      if (!/^[a-z]+$/.test(base) || !/^[a-z]+$/.test(past)) throw new Error("invalid tense example");
      await this.#remember({ id: "en-tense-" + base, content: base + "|" + past, kind: "rule", status: "inferred", confidence: 0.88, tags: ["english:tense", "level:4"] });
      this.model.tense.set(base, past);
    }
    const regular = examples.filter(x => clean(x.past).toLowerCase() === clean(x.base).toLowerCase() + "ed").length;
    if (regular >= 2) {
      const rule = "For the observed regular verbs, form the past tense by adding ed.";
      await this.#remember({ id: "en-rule-regular-past-ed", content: rule, kind: "rule", status: "inferred", confidence: 0.8, tags: ["english:rule", "level:4"] });
      this.model.rules.push(rule);
    }
    return { learned: examples.length, storedPairs: this.model.tense.size, inferredRegularEd: regular >= 2 };
  }

  async learnSchoolFacts(facts) {
    if (!Array.isArray(facts) || facts.length < 5) throw new Error("school knowledge needs at least five short propositions");
    for (const [index, fact] of facts.entries()) {
      const text = clean(fact);
      if (words(text).length < 3 || words(text).length > 18) throw new Error("each school fact must be a short proposition");
      const id = "en-school-fact-" + String(index + 1).padStart(2, "0") + "-" + slug(text).slice(0, 32);
      await this.#remember({ id, content: text, kind: "observation", status: "observed", confidence: 1, tags: ["english:school-fact", "topic:school", "level:5"] });
      this.model.facts.push({ id, text });
    }
    return { learnedFacts: facts.length, storedFacts: this.model.facts.length };
  }

  classifyLetter(letter) {
    const key = clean(letter).toLowerCase();
    const category = this.model.alphabet.get(key);
    return category ? { value: key, category, confidence: 0.95, abstained: false } : { value: key, category: null, confidence: 0, abstained: true, reason: "letter not covered by the learned examples" };
  }

  classifyWord(word) {
    const key = clean(word).toLowerCase();
    const category = this.model.vocabulary.get(key);
    return category ? { value: key, category, confidence: 0.9, abstained: false } : { value: key, category: null, confidence: 0, abstained: true, reason: "word category not learned" };
  }

  transformPast(base) {
    const key = clean(base).toLowerCase();
    if (this.model.tense.has(key)) return { base: key, past: this.model.tense.get(key), confidence: 0.95, source: "stored-example", abstained: false };
    if (/^[a-z]+$/.test(key) && this.model.rules.some(rule => rule.includes("adding ed")) && !key.endsWith("e")) {
      return { base: key, past: key + "ed", confidence: 0.72, source: "generalised-regular-ed-rule", abstained: false };
    }
    return { base: key, past: null, confidence: 0, source: null, abstained: true, reason: "no supported tense rule for this verb" };
  }

  composeSentence({ subject, verb, object }) {
    if (!this.model.syntax) return { sentence: null, confidence: 0, abstained: true, reason: "sentence-order rule has not been learned" };
    const parts = { S: clean(subject), V: clean(verb), O: clean(object) };
    if (Object.values(parts).some(value => !value)) return { sentence: null, confidence: 0, abstained: true, reason: "all three sentence roles are required" };
    return { sentence: this.model.syntax.split("").map(role => parts[role]).join(" ") + ".", confidence: 0.86, abstained: false, rule: this.model.syntax };
  }

  writeSchoolEssay({ targetWords = 100 } = {}) {
    if (!Number.isInteger(targetWords) || targetWords < 60 || targetWords > 150) throw new Error("targetWords must be between 60 and 150");
    const facts = this.retrieval.listRecords().filter(record => record.tags.includes("english:school-fact"));
    if (facts.length < 5) return { essay: null, wordCount: 0, abstained: true, reason: "insufficient stored school knowledge", evidenceIds: [] };
    const sentences = facts.map(record => record.content.replace(/[.!?]+$/, ""));
    const frames = [
      fact => fact + ".",
      fact => "At school, " + fact.charAt(0).toLowerCase() + fact.slice(1) + ".",
      fact => "One part of school life is that " + fact.charAt(0).toLowerCase() + fact.slice(1) + "."
    ];
    const output = [];
    let count = 0;
    let index = 0;
    while (count < targetWords) {
      const fact = sentences[index % sentences.length];
      const sentence = frames[index % frames.length](fact);
      const sentenceWords = words(sentence);
      const remaining = targetWords - count;
      if (sentenceWords.length <= remaining) {
        output.push(sentence);
        count += sentenceWords.length;
      } else {
        const finalWords = sentenceWords.slice(0, remaining);
        if (finalWords.length) {
          output.push(finalWords.join(" ").replace(/[.!?]+$/, "") + ".");
          count += finalWords.length;
        }
      }
      index += 1;
      if (index > targetWords * 3) break;
    }
    const essay = output.join(" ");
    if (count !== targetWords) return { essay, wordCount: count, abstained: true, reason: "stored propositions could not produce the requested exact length without unsupported padding", evidenceIds: facts.map(x => x.id) };
    return { essay, wordCount: count, abstained: false, evidenceIds: facts.map(x => x.id), generation: "rule-based composition from persisted propositions; no supplied essay or LLM" };
  }

  assessment() {
    return {
      levels: {
        1: { trained: this.model.alphabet.size > 0, examples: this.model.alphabet.size },
        2: { trained: this.model.vocabulary.size > 0, examples: this.model.vocabulary.size },
        3: { trained: Boolean(this.model.syntax), rule: this.model.syntax },
        4: { trained: this.model.tense.size > 0, examples: this.model.tense.size },
        5: { trained: this.model.facts.length > 0, facts: this.model.facts.length },
        6: { trained: Boolean(this.model.syntax && this.model.vocabulary.size), description: "compositional sentence and paragraph application" },
        7: { status: "governance-limited", description: "confidence and abstention checks only; no new E7 architecture authorised" }
      },
      persistenceRevision: this.store.revision,
      retrievalRevision: this.retrieval.revision
    };
  }
}

export async function openEnglishLearner(filePath, options = {}) {
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  return { store, learner: new LayeredEnglishLearner({ store, ...options }), close: () => store.close() };
}
