import { createHash } from "node:crypto";

export const ENGLISH_TRAINING = Object.freeze({
  alphabet: "abcdefghijklmnopqrstuvwxyz".split(""),
  vowels: ["a", "e", "i", "o", "u"],
  lexicon: [
    ["I","pronoun","the speaker"],["you","pronoun","the person addressed"],["we","pronoun","the speaker and others"],["they","pronoun","other people or things"],
    ["my","determiner","belonging to me"],["the","article","points to a specific noun"],["a","article","one non-specific noun"],["an","article","one non-specific noun before a vowel sound"],
    ["school","noun","a place where people learn"],["student","noun","a person who studies"],["teacher","noun","a person who teaches"],["friend","noun","a person you like and know"],["book","noun","a set of written pages"],["subject","noun","an area of study"],["game","noun","an activity played for enjoyment"],["place","noun","a location"],["thing","noun","an object or idea"],
    ["cat","noun","a small domesticated animal"],["dog","noun","a domesticated animal"],["apple","noun","a fruit"],["rice","noun","a food grain"],["house","noun","a building where people live"],
    ["learn","verb","to gain knowledge"],["play","verb","to take part in a game"],["read","verb","to understand written words"],["help","verb","to make something easier for someone"],["walk","verb","to move on foot"],["eat","verb","to consume food"],["run","verb","to move quickly on foot"],["be","verb","to exist or describe a state"],["is","verb","present form of be"],["are","verb","present plural form of be"],
    ["big","adjective","large in size"],["kind","adjective","caring and helpful"],["happy","adjective","feeling pleasure"],["good","adjective","of a positive quality"],["welcoming","adjective","friendly to visitors"],["important","adjective","having great value"],["many","determiner","a large number of"],["new","adjective","not existing before"],
    ["at","preposition","in or near a place"],["with","preposition","together with"],["and","conjunction","joins words or ideas"],["also","adverb","in addition"],["finally","adverb","at the end"],["because","conjunction","gives a reason"],["not","adverb","makes a statement negative"],["do","verb","an auxiliary verb"],["does","verb","third-person form of do"],["will","auxiliary","marks future time"],["yesterday","adverb","the day before today"],["tomorrow","adverb","the day after today"],["today","adverb","on this day"]
  ],
  inflectionPairs: {
    plural: [["cat","cats"],["book","books"],["friend","friends"],["teacher","teachers"]],
    past: [["walk","walked"],["play","played"],["learn","learned"],["help","helped"]],
    thirdPerson: [["read","reads"],["help","helps"],["play","plays"],["learn","learns"]]
  },
  syntaxExamples: [
    [{word:"I",role:"subject"},{word:"read",role:"verb"},{word:"books",role:"object"}],
    [{word:"Students",role:"subject"},{word:"learn",role:"verb"},{word:"English",role:"object"}],
    [{word:"My",role:"determiner"},{word:"teacher",role:"subject"},{word:"helps",role:"verb"},{word:"students",role:"object"}]
  ],
  connectors: ["Also","Finally"]
});

const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const clean = value => String(value ?? "").toLocaleLowerCase("en").replace(/[^\p{L}'-]/gu, "");
const words = value => String(value ?? "").match(/[\p{L}']+/gu) ?? [];
const plural = new Map(ENGLISH_TRAINING.inflectionPairs.plural.map(([a,b]) => [a,b]));
const past = new Map(ENGLISH_TRAINING.inflectionPairs.past.map(([a,b]) => [a,b]));
const third = new Map(ENGLISH_TRAINING.inflectionPairs.thirdPerson.map(([a,b]) => [a,b]));

function inferSuffix(pairs) {
  const suffixes = pairs.map(([base, form]) => form.startsWith(base) ? form.slice(base.length) : "");
  const counts = new Map();
  for (const suffix of suffixes) counts.set(suffix, (counts.get(suffix) ?? 0) + 1);
  return [...counts].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
}

export function learnEnglish(training = ENGLISH_TRAINING) {
  const alphabet = new Set(training.alphabet);
  const lexicon = new Map(training.lexicon.map(([word, category, meaning]) => [clean(word), { word: clean(word), category, meaning }]));
  const roleOrders = new Map();
  for (const example of training.syntaxExamples) {
    const order = example.filter(item => ["subject","verb","object"].includes(item.role)).map(item => item.role).join("-");
    roleOrders.set(order, (roleOrders.get(order) ?? 0) + 1);
  }
  const syntaxOrder = [...roleOrders].sort((a,b) => b[1] - a[1])[0]?.[0] ?? null;
  const model = {
    language: "en",
    alphabet: [...alphabet],
    vowels: [...training.vowels],
    lexicon: Object.fromEntries(lexicon),
    learnedPatterns: {
      pluralSuffix: inferSuffix(training.inflectionPairs.plural),
      pastSuffix: inferSuffix(training.inflectionPairs.past),
      thirdPersonSuffix: inferSuffix(training.inflectionPairs.thirdPerson),
      sentenceOrder: syntaxOrder
    },
    inflections: structuredClone(training.inflectionPairs),
    connectors: [...training.connectors],
    trainingFingerprint: hash(training)
  };
  return Object.freeze(model);
}

export function classifyWord(input, model) {
  const word = clean(input);
  if (!word) return { word, category: "unknown", confidence: 0 };
  const known = model.lexicon[word];
  if (known) return { ...known, confidence: 1, source: "learned-lexicon" };

  for (const [category, pairs, suffix] of [
    ["noun", model.inflections.plural, model.learnedPatterns.pluralSuffix],
    ["verb-past", model.inflections.past, model.learnedPatterns.pastSuffix],
    ["verb-third-person", model.inflections.thirdPerson, model.learnedPatterns.thirdPersonSuffix]
  ]) {
    const pair = pairs.find(([,form]) => form === word);
    if (pair) return { word, lemma: pair[0], category: category === "noun" ? "noun-plural" : category, confidence: 0.95, source: "learned-inflection" };
    if (suffix && word.endsWith(suffix)) {
      const lemma = word.slice(0, -suffix.length);
      if (model.lexicon[lemma]) {
        const expectedCategory = category === "noun" ? "noun" : "verb";
        if (model.lexicon[lemma].category === expectedCategory) {
          return { word, lemma, category: category === "noun" ? "noun-plural" : category, confidence: 0.7, source: "generalised-suffix" };
        }
      }
    }
  }
  return { word, category: "unknown", confidence: 0 };
}

export function analyseSentence(sentence, model) {
  const tokens = words(sentence).map((surface, index) => ({ surface, index, ...classifyWord(surface, model) }));
  const content = tokens.filter(token => !["article","determiner","preposition","conjunction","adverb","auxiliary"].includes(token.category));
  const subject = content.find(token => token.category === "pronoun" || token.category === "noun" || token.category === "noun-plural");
  const verb = content.find(token => token.category === "verb" || token.category.startsWith("verb-"));
  const object = content.find(token => token.index > (verb?.index ?? -1) && token !== subject &&
    (token.category === "noun" || token.category === "noun-plural" || token.category === "verb-third-person" || token.category === "verb-past"));
  return {
    text: sentence,
    tokens,
    pattern: subject && verb && object ? model.learnedPatterns.sentenceOrder : null,
    roles: {
      subject: subject?.surface ?? null,
      verb: verb?.surface ?? null,
      object: object?.surface ?? null
    },
    unresolved: tokens.filter(token => token.category === "unknown").map(token => token.surface)
  };
}

export function inflectVerb(lemma, tense, model, subject = "I") {
  const base = clean(lemma);
  if (tense === "past") return model.inflections.past.find(([from]) => from === base)?.[1] ??
    (model.learnedPatterns.pastSuffix ? base + model.learnedPatterns.pastSuffix : base);
  const subjectWords = words(subject);\n  const finalSubjectWord = subjectWords.at(-1) ?? "";\n  const pluralSubject = classifyWord(finalSubjectWord, model).category === "noun-plural";\n  if (tense === "present" && !["i","you","we","they"].includes(clean(subject)) && !pluralSubject) {
    return model.inflections.thirdPerson.find(([from]) => from === base)?.[1] ??
      (model.learnedPatterns.thirdPersonSuffix ? base + model.learnedPatterns.thirdPersonSuffix : base);
  }
  if (tense === "future") return "will " + base;
  return base;
}

export function writeParagraph({ topic, facts }, model) {
  if (typeof topic !== "string" || !topic.trim() || !Array.isArray(facts) || facts.length < 3) {
    throw new TypeError("topic and at least three facts are required");
  }
  const sentences = facts.map((fact, index) => {
    if (!fact || !fact.subject || !fact.verb || !fact.object) throw new TypeError("each fact needs subject, verb and object");
    const verb = fact.verb === "be" ? (["i"].includes(clean(fact.subject)) ? "am" : "is") :
      inflectVerb(fact.verb, fact.tense ?? "present", model, fact.subject);
    const connector = index === 0 ? "" : index === facts.length - 1 ? "Finally, " : "Also, ";
    const sentence = connector + fact.subject + " " + verb + " " + fact.object;
    return sentence[0].toLocaleUpperCase("en") + sentence.slice(1).replace(/\s+/g," ").replace(/[.!?]*$/,"") + ".";
  });
  return { topic, paragraph: sentences.join(" "), sentenceCount: sentences.length, wordCount: words(sentences.join(" ")).length };
}

export function evaluateEnglishLevels(model) {
  const checks = [
    { level: 1, name: "alphabet", pass: model.alphabet.length === 26 && model.vowels.join("") === "aeiou" && model.alphabet[25] === "z" },
    { level: 2, name: "word-formation", pass: classifyWord("cats", model).lemma === "cat" && classifyWord("walked", model).lemma === "walk" },
    { level: 3, name: "vocabulary", pass: classifyWord("teacher", model).category === "noun" && classifyWord("kind", model).category === "adjective" && classifyWord("learn", model).category === "verb" },
    { level: 4, name: "sentence-structure", pass: model.learnedPatterns.sentenceOrder === "subject-verb-object" && analyseSentence("The student reads a book.", model).roles.subject === "student" },
    { level: 5, name: "grammar", pass: inflectVerb("walk","past",model) === "walked" && inflectVerb("help","present",model,"teacher") === "helps" && inflectVerb("learn","future",model) === "will learn" },
    { level: 6, name: "paragraph", pass: (() => { const result = writeParagraph({ topic:"My School", facts:[
      {subject:"My school",verb:"be",object:"a welcoming place"},
      {subject:"I",verb:"learn",object:"many subjects"},
      {subject:"My teacher",verb:"help",object:"students"},
      {subject:"My friends",verb:"play",object:"games with me"}
    ]}, model); return result.sentenceCount === 4 && result.wordCount >= 20 && result.paragraph.includes("My teacher helps students."); })() }
  ];
  return { passed: checks.filter(item => item.pass).length, total: checks.length, checks };
}

export async function persistEnglishModel(model, store, recordedAt = new Date().toISOString()) {
  if (!store || typeof store.addMany !== "function") throw new TypeError("an open shared BRAIN-OS SQLite knowledge store is required");
  const records = [];
  for (const [word, item] of Object.entries(model.lexicon)) {
    records.push({
      id: "english:lexeme:" + word,
      content: JSON.stringify({ language:"en", unit:"lexeme", ...item }),
      createdAt: recordedAt,
      metadata: { kind:"concept", status:"hypothesis", confidence:1, tags:["language:en","english:lexicon","level:3"], provenance:{sourceType:"experiment",sourceRef:"EN-001/training/lexicon",recordedAt}, evidenceRefs:["EN-001/training/lexicon"] }
    });
  }
  records.push({
    id:"english:learned-model:" + model.trainingFingerprint,
    content:JSON.stringify({language:"en",unit:"learned-model",learnedPatterns:model.learnedPatterns,inflections:model.inflections,alphabet:model.alphabet,vowels:model.vowels}),
    createdAt:recordedAt,
    metadata:{kind:"rule",status:"hypothesis",confidence:0.8,tags:["language:en","english:learned-model","EN-001"],provenance:{sourceType:"experiment",sourceRef:"EN-001/training/corpus",recordedAt},evidenceRefs:["EN-001/training/corpus"]}
  });
  await store.addMany(records);
  return { persisted:records.length, fingerprint:model.trainingFingerprint, storeCount:store.count };
}

export async function runEnglishExperiment({ store, recordedAt } = {}) {
  const model = learnEnglish();
  const evaluation = evaluateEnglishLevels(model);
  const persistence = await persistEnglishModel(model, store, recordedAt);
  return { experiment:"EN-001", levels:"1-6", model, evaluation, persistence };
}
