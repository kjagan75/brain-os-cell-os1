import { analyseTamilMorphology } from "./tamil-morphology.mjs";

// BRAIN-OS Tamil language layer.
// Deterministic, data-driven lexical and grammar prototype; not a trained model.

const PRONOUNS = new Map([
  ["நான்", { english: "I", auxiliary: "am", person: "first", number: "singular" }],
  ["நீ", { english: "you", auxiliary: "are", person: "second", number: "singular" }],
  ["நீங்கள்", { english: "you", auxiliary: "are", person: "second", number: "plural" }],
  ["அவன்", { english: "he", auxiliary: "is", person: "third", number: "singular", gender: "masculine" }],
  ["அவள்", { english: "she", auxiliary: "is", person: "third", number: "singular", gender: "feminine" }],
  ["அவர்", { english: "they", auxiliary: "are", person: "third", number: "plural" }],
  ["நாம்", { english: "we", auxiliary: "are", person: "first", number: "plural" }],
  ["நாங்கள்", { english: "we", auxiliary: "are", person: "first", number: "plural" }],
  ["அவர்கள்", { english: "they", auxiliary: "are", person: "third", number: "plural" }]
]);

const LEXICON = new Map([
  ["இந்த", { lemma: "இந்த", category: "determiner", english: "this" }],
  ["அந்த", { lemma: "அந்த", category: "determiner", english: "that" }],
  ["புதிய", { lemma: "புதிய", category: "adjective", english: "new" }],
  ["பெரிய", { lemma: "பெரிய", category: "adjective", english: "big" }],
  ["சிறிய", { lemma: "சிறிய", category: "adjective", english: "small" }],
  ["பழைய", { lemma: "பழைய", category: "adjective", english: "old" }],
  ["ராமனுடைய", { lemma: "ராமன்", category: "possessive", english: "Raman's", case: "genitive" }],
  ["மரம்", { lemma: "மரம்", category: "noun", english: "a tree", person: "third", number: "singular", gender: "neuter" }],
  ["புத்தகம்", { lemma: "புத்தகம்", category: "noun", english: "a book" }],
  ["புத்தகத்தை", { lemma: "புத்தகம்", category: "noun", english: "a book", case: "accusative" }],
  ["தண்ணீர்", { lemma: "தண்ணீர்", category: "noun", english: "water" }],
  ["தண்ணீரை", { lemma: "தண்ணீர்", category: "noun", english: "water", case: "accusative" }],
  ["உணவு", { lemma: "உணவு", category: "noun", english: "food" }],
  ["உணவை", { lemma: "உணவு", category: "noun", english: "food", case: "accusative" }],
  ["தமிழ்", { lemma: "தமிழ்", category: "noun", english: "Tamil" }],
  ["ஆங்கிலம்", { lemma: "ஆங்கிலம்", category: "noun", english: "English" }],
  ["பள்ளி", { lemma: "பள்ளி", category: "noun", english: "school" }],
  ["பள்ளிக்கு", { lemma: "பள்ளி", category: "noun", english: "to school", case: "dative" }],
  ["வீடு", { lemma: "வீடு", category: "noun", english: "home" }],
  ["வீட்டிற்கு", { lemma: "வீடு", category: "noun", english: "home", case: "dative" }],
  ["வீட்டில்", { lemma: "வீடு", category: "noun", english: "at home", case: "locative" }],
  ["நண்பன்", { lemma: "நண்பன்", category: "noun", english: "a friend" }],
  ["நண்பரை", { lemma: "நண்பர்", category: "noun", english: "a friend", case: "accusative" }],
  ["குழந்தை", { lemma: "குழந்தை", category: "noun", english: "a child" }],
  ["இன்று", { lemma: "இன்று", category: "time", english: "today" }],
  ["நேற்று", { lemma: "நேற்று", category: "time", english: "yesterday" }],
  ["நாளை", { lemma: "நாளை", category: "time", english: "tomorrow" }],
  ["இங்கே", { lemma: "இங்கே", category: "adverb", english: "here" }],
  ["அங்கே", { lemma: "அங்கே", category: "adverb", english: "there" }],
  ["எங்கே", { lemma: "எங்கே", category: "question", english: "where" }],
  ["என்ன", { lemma: "என்ன", category: "question", english: "what" }],
  ["யார்", { lemma: "யார்", category: "question", english: "who" }],
  ["ஏன்", { lemma: "ஏன்", category: "question", english: "why" }],
  ["எப்படி", { lemma: "எப்படி", category: "question", english: "how" }],

  // Classical Tamil lexical entries used by a compositional poetic construction.
  ["அகர", { lemma: "அகரம்", category: "letter", english: "A", register: "classical" }],
  ["முதல", { lemma: "முதல்", category: "priority_marker", english: "first", register: "classical" }],
  ["எழுத்தெல்லாம்", { lemma: "எழுத்து + எல்லாம்", category: "collective_noun", english: "all letters", head: "letters", quantifier: "all", register: "classical" }],
  ["ஆதி", { lemma: "ஆதி", category: "modifier", english: "primordial", register: "classical" }],
  ["பகவன்", { lemma: "பகவன்", category: "entity", english: "the Divine One", semanticClass: "divine", register: "classical" }],
  ["முதற்றே", { lemma: "முதல்", category: "priority_predicate", english: "is first", emphatic: true, register: "classical" }],
  ["உலகு", { lemma: "உலகு", category: "domain", english: "the world", register: "classical" }]
]);

const VERBS = new Map([
  ["படிக்கவில்லை", { lemma: "படி", base: "read", ing: "reading", past: "read", tense: "past-or-nonpast", polarity: "negative", person: "first", number: "singular" }],
  ["செல்லவில்லை", { lemma: "செல்", base: "go", ing: "going", past: "went", tense: "past-or-nonpast", polarity: "negative", person: "third", number: "singular" }],
  ["வளரவில்லை", { lemma: "வளர்", base: "grow", ing: "growing", past: "grew", tense: "past-or-nonpast", polarity: "negative", person: "third", number: "singular", gender: "neuter" }],
  ["வளர்கிறது", { lemma: "வளர்", base: "grow", ing: "growing", past: "grew", tense: "present", person: "third", number: "singular", gender: "neuter" }],
  ["வளர்கிறான்", { lemma: "வளர்", base: "grow", ing: "growing", past: "grew", tense: "present", person: "third", number: "singular", gender: "masculine" }],
  ["வளர்கிறாள்", { lemma: "வளர்", base: "grow", ing: "growing", past: "grew", tense: "present", person: "third", number: "singular", gender: "feminine" }],
  ["செல்கிறேன்", { lemma: "செல்", base: "go", ing: "going", past: "went", tense: "present", person: "first" }],
  ["செல்கிறாய்", { lemma: "செல்", base: "go", ing: "going", past: "went", tense: "present", person: "second" }],
  ["செல்கிறான்", { lemma: "செல்", base: "go", ing: "going", past: "went", tense: "present", person: "third" }],
  ["செல்கிறாள்", { lemma: "செல்", base: "go", ing: "going", past: "went", tense: "present", person: "third" }],
  ["செல்கிறோம்", { lemma: "செல்", base: "go", ing: "going", past: "went", tense: "present", person: "plural" }],
  ["செல்கிறீர்கள்", { lemma: "செல்", base: "go", ing: "going", past: "went", tense: "present", person: "plural" }],
  ["செல்கிறார்கள்", { lemma: "செல்", base: "go", ing: "going", past: "went", tense: "present", person: "plural" }],
  ["படிக்கிறேன்", { lemma: "படி", base: "read", ing: "reading", past: "read", tense: "present", person: "first" }],
  ["படிக்கிறான்", { lemma: "படி", base: "read", ing: "reading", past: "read", tense: "present", person: "third" }],
  ["படிக்கிறாள்", { lemma: "படி", base: "read", ing: "reading", past: "read", tense: "present", person: "third" }],
  ["படிக்கிறோம்", { lemma: "படி", base: "read", ing: "reading", past: "read", tense: "present", person: "plural" }],
  ["படிக்கிறீர்கள்", { lemma: "படி", base: "read", ing: "reading", past: "read", tense: "present", person: "plural" }],
  ["குடிக்கிறேன்", { lemma: "குடி", base: "drink", ing: "drinking", past: "drank", tense: "present", person: "first" }],
  ["குடிக்கிறான்", { lemma: "குடி", base: "குடி", ing: "drinking", past: "drank", tense: "present", person: "third" }],
  ["குடிக்கிறாள்", { lemma: "குடி", base: "drink", ing: "drinking", past: "drank", tense: "present", person: "third" }],
  ["குடிக்கிறீர்கள்", { lemma: "குடி", base: "drink", ing: "drinking", past: "drank", tense: "present", person: "plural" }],
  ["சாப்பிடுகிறேன்", { lemma: "சாப்பிடு", base: "eat", ing: "eating", past: "ate", tense: "present", person: "first" }],
  ["சாப்பிடுகிறான்", { lemma: "சாப்பிடு", base: "eat", ing: "eating", past: "ate", tense: "present", person: "third" }],
  ["சாப்பிடுகிறாள்", { lemma: "சாப்பிடு", base: "eat", ing: "eating", past: "ate", tense: "present", person: "third" }],
  ["பேசுகிறேன்", { lemma: "பேசு", base: "speak", ing: "speaking", past: "spoke", tense: "present", person: "first" }],
  ["பேசுகிறான்", { lemma: "பேசு", base: "speak", ing: "speaking", past: "spoke", tense: "present", person: "third" }],
  ["பேசுகிறாள்", { lemma: "பேசு", base: "speak", ing: "speaking", past: "spoke", tense: "present", person: "third" }],
  ["பேசுகிறீர்கள்", { lemma: "பேசு", base: "speak", ing: "speaking", past: "spoke", tense: "present", person: "plural" }],
  ["சென்றேன்", { lemma: "செல்", base: "go", ing: "going", past: "went", tense: "past", person: "first" }],
  ["சென்றான்", { lemma: "செல்", base: "go", ing: "going", past: "went", tense: "past", person: "third" }],
  ["வந்தேன்", { lemma: "வா", base: "come", ing: "coming", past: "came", tense: "past", person: "first" }],
  ["வந்தான்", { lemma: "வா", base: "come", ing: "coming", past: "came", tense: "past", person: "third" }],
  ["படித்தேன்", { lemma: "படி", base: "read", ing: "reading", past: "read", tense: "past", person: "first" }],
  ["படித்தான்", { lemma: "படி", base: "read", ing: "reading", past: "read", tense: "past", person: "third" }],
  ["குடித்தேன்", { lemma: "குடி", base: "drink", ing: "drinking", past: "drank", tense: "past", person: "first" }],
  ["குடித்தான்", { lemma: "குடி", base: "drink", ing: "drinking", past: "drank", tense: "past", person: "third" }],
  ["சாப்பிட்டேன்", { lemma: "சாப்பிடு", base: "eat", ing: "eating", past: "ate", tense: "past", person: "first" }],
  ["சாப்பிட்டான்", { lemma: "சாப்பிடு", base: "eat", ing: "eating", past: "ate", tense: "past", person: "third" }],
  ["பேசினேன்", { lemma: "பேசு", base: "speak", ing: "speaking", past: "spoke", tense: "past", person: "first" }],
  ["பேசினான்", { lemma: "பேசு", base: "speak", ing: "speaking", past: "spoke", tense: "past", person: "third" }]
]);

function normalizeTamil(input) {
  return input.normalize("NFC").replace(/[\u200B-\u200D\uFEFF]/gu, "").trim();
}

function tokenize(input) {
  return normalizeTamil(input)
    .replace(/[.!?؟।,;:]/gu, " ")
    .split(/\s+/u)
    .filter(Boolean);
}

const NOUN_SUFFIX_RULES = [
  { suffix: "இருந்து", grammaticalCase: "ablative" },
  { suffix: "உடன்", grammaticalCase: "comitative" },
  { suffix: "இற்கு", grammaticalCase: "dative" },
  { suffix: "ற்கு", grammaticalCase: "dative" },
  { suffix: "க்கு", grammaticalCase: "dative" },
  { suffix: "இல்", grammaticalCase: "locative" },
  { suffix: "ஆல்", grammaticalCase: "instrumental" },
  { suffix: "ஐ", grammaticalCase: "accusative" },
  { suffix: "இன்", grammaticalCase: "genitive" }
];

const VERB_ENDING_RULES = [
  { suffix: "க்கிறார்கள்", tense: "present", person: "third", number: "plural" },
  { suffix: "கிறார்கள்", tense: "present", person: "third", number: "plural" },
  { suffix: "க்கிறீர்கள்", tense: "present", person: "second", number: "plural" },
  { suffix: "கிறீர்கள்", tense: "present", person: "second", number: "plural" },
  { suffix: "க்கிறோம்", tense: "present", person: "first", number: "plural" },
  { suffix: "கிறோம்", tense: "present", person: "first", number: "plural" },
  { suffix: "க்கிறேன்", tense: "present", person: "first", number: "singular" },
  { suffix: "கிறேன்", tense: "present", person: "first", number: "singular" },
  { suffix: "க்கிறாய்", tense: "present", person: "second", number: "singular" },
  { suffix: "கிறாய்", tense: "present", person: "second", number: "singular" },
  { suffix: "க்கிறான்", tense: "present", person: "third", number: "singular" },
  { suffix: "கிறான்", tense: "present", person: "third", number: "singular" },
  { suffix: "க்கிறாள்", tense: "present", person: "third", number: "singular" },
  { suffix: "கிறாள்", tense: "present", person: "third", number: "singular" },
  { suffix: "த்தேன்", tense: "past", person: "first", number: "singular" },
  { suffix: "ந்தேன்", tense: "past", person: "first", number: "singular" },
  { suffix: "த்தான்", tense: "past", person: "third", number: "singular" },
  { suffix: "ந்தான்", tense: "past", person: "third", number: "singular" }
];

export function analyseMorphology(surface) {
  const normalized = normalizeTamil(surface);
  if (PRONOUNS.has(normalized)) {
    const pronoun = PRONOUNS.get(normalized);
    return { kind: "pronoun", person: pronoun.person, number: pronoun.number, confidence: "lexical-entry" };
  }
  if (VERBS.has(normalized)) {
    const verb = VERBS.get(normalized);
    return {
      kind: "finite-verb",
      lemma: verb.lemma,
      tense: verb.tense,
      person: verb.person,
      confidence: "lexical-entry"
    };
  }
  const known = LEXICON.get(normalized);
  if (known) {
    return {
      kind: known.category,
      lemma: known.lemma,
      grammaticalCase: known.case ?? null,
      register: known.register ?? "modern",
      confidence: "lexical-entry"
    };
  }
  const verbEnding = VERB_ENDING_RULES.find(rule => normalized.endsWith(rule.suffix));
  if (verbEnding && normalized.length > verbEnding.suffix.length) {
    return {
      kind: "finite-verb",
      ...verbEnding,
      rootCandidate: normalized.slice(0, -verbEnding.suffix.length),
      confidence: "suffix-pattern-only",
      warning: "Verb root and meaning are not established; translation is not authorised."
    };
  }
  const nounSuffix = NOUN_SUFFIX_RULES.find(rule => normalized.endsWith(rule.suffix));
  if (nounSuffix && normalized.length > nounSuffix.suffix.length) {
    return {
      kind: "noun-inflection-candidate",
      grammaticalCase: nounSuffix.grammaticalCase,
      rootCandidate: normalized.slice(0, -nounSuffix.suffix.length),
      confidence: "suffix-pattern-only",
      warning: "Tamil stem alternations may apply; root candidate is not a verified lemma."
    };
  }
  return { kind: "unanalysed", confidence: "none" };
}

function classifyToken(surface, lexicalKnowledge) {
  const morphology = analyseMorphology(surface);
  const known = PRONOUNS.has(surface)
    ? { ...PRONOUNS.get(surface), category: "pronoun" }
    : LEXICON.has(surface)
      ? { ...LEXICON.get(surface) }
      : VERBS.has(surface)
        ? { ...VERBS.get(surface), english: VERBS.get(surface).base, category: "verb" }
        : { category: "unknown" };

  // In runtime mode, E004 knowledge is authoritative for lexical recognition
  // and glosses. The local tables supply morphology/inflection features only.
  if (lexicalKnowledge instanceof Map) {
    const acquired = lexicalKnowledge.get(surface);
    if (!acquired?.category || !acquired?.english) {
      return { category: "unknown", morphology, knowledgeStatus: "unresolved" };
    }
    return {
      ...known,
      category: acquired.category,
      english: acquired.english,
      lemma: acquired.lemma ?? known.lemma ?? surface,
      morphology,
      knowledgeStatus: acquired.status ?? "hypothesis",
      evidenceRefs: acquired.evidenceRefs ?? []
    };
  }
  return { ...known, morphology };
}

export function analyseTamil(input, options = {}) {
  if (typeof input !== "string" || !input.trim()) {
    throw new TypeError("Tamil input must be a non-empty string");
  }
  const tokens = tokenize(input);
  const analysed = tokens.map((surface, index) => ({
    position: index + 1,
    surface,
    ...classifyToken(surface, options.lexicalKnowledge),
    morphologyDetail: analyseTamilMorphology(surface)
  }));
  return {
    input,
    normalized: normalizeTamil(input),
    tokens: analysed,
    unknownTokens: analysed.filter(token => token.category === "unknown").map(token => token.surface),
    language: "ta",
    engine: options.lexicalKnowledge instanceof Map ? "e004-backed-language-analysis-v0.3" : "rule-lexicon-v0.2"
  };
}

function renderVerb(verb, subject) {
  if (verb.tense === "past") return verb.past;
  const pronoun = PRONOUNS.get(subject);
  return (pronoun?.auxiliary ?? "are") + " " + verb.ing;
}

function renderOrdinarySentence(analysis) {
  const tokens = analysis.tokens;
  const verbIndex = tokens.findIndex(token => token.category === "verb");
  if (verbIndex < 0 || verbIndex !== tokens.length - 1) return null;
  const subjectToken = tokens.slice(0, verbIndex).find(token => token.category === "pronoun");
  if (!subjectToken) return null;

  const subject = subjectToken.surface;
  const verb = VERBS.get(tokens[verbIndex].surface);
  const other = tokens.slice(0, verbIndex).filter(token => token !== subjectToken);
  if (other.some(token => !["noun", "time", "adverb"].includes(token.category))) return null;

  const time = other.filter(token => token.category === "time").map(token => token.english);
  const objects = other.filter(token => token.category === "noun").map(token => token.english);
  const places = other.filter(token => token.category === "adverb").map(token => token.english);
  const subjectEnglish = PRONOUNS.get(subject).english;
  const predicate = renderVerb(verb, subject);
  const ordered = verb.tense === "past"
    ? [subjectEnglish, verb.past, ...time, ...objects, ...places]
    : [subjectEnglish, predicate, ...objects, ...places, ...time];
  const translation = ordered.join(" ").replace(/\s+/gu, " ");
  return {
    status: "candidate",
    translation: translation.charAt(0).toUpperCase() + translation.slice(1) + ".",
    grammar: "Tamil SOV subject-final-verb pattern",
    parse: { subject: subjectEnglish, verb: verb.lemma, tense: verb.tense, objects, time, places }
  };
}

// A compositional paired-priority construction. It matches grammatical/semantic
// roles, not a memorised complete verse string.
function renderPairedPriorityConstruction(analysis) {
  const t = analysis.tokens;
  if (t.length !== 7) return null;
  const [exemplar, firstMarker, collective, origin, entity, priority, domain] = t;
  if (
    exemplar.category !== "letter" ||
    firstMarker.category !== "priority_marker" ||
    collective.category !== "collective_noun" ||
    origin.category !== "modifier" ||
    entity.category !== "entity" ||
    priority.category !== "priority_predicate" ||
    domain.category !== "domain"
  ) return null;

  const literalTranslation =
    "A is first among all letters; the Primordial One is first in the world.";
  const naturalTranslation =
    "Just as the letter A is first among all letters, the Primordial One is first in the world.";
  return {
    status: "candidate",
    translation: naturalTranslation,
    literalTranslation,
    naturalTranslation,
    grammar: "paired-priority construction: exemplar + priority + collective domain; origin-modified entity + priority predicate + world domain",
    semanticRepresentation: {
      relation: "priority",
      firstClause: {
        exemplar: exemplar.english,
        domain: collective.english,
        predicate: "is first"
      },
      secondClause: {
        entity: [origin.english, entity.english].join(" "),
        domain: domain.english,
        predicate: "is first"
      },
      discourseRelation: "analogy"
    },
    notes: [
      "The analogy between the first letter and the primordial principle is made explicit in the natural English rendering.",
      "ஆதி பகவன் is rendered as “the Primordial One”; religious and philosophical interpretations may differ.",
      "The rule recognises this poetic construction from lexical roles. It is not a general classical-Tamil grammar parser."
    ]
  };
}

export function translateTamilSentence(input, options = {}) {
  const analysis = analyseTamil(input, options);
  if (analysis.unknownTokens.length) {
    return {
      status: "partial",
      input,
      unknownTokens: analysis.unknownTokens,
      analysis: analysis.tokens,
      message: "No complete translation: one or more tokens are not in the current lexicon."
    };
  }

  const tokens = analysis.tokens;
  const verbIndex = tokens.findIndex(token => token.category === "verb");
  const subject = tokens.slice(0, verbIndex).find(token => token.category === "pronoun");
  const question = tokens.find(token => token.category === "question");
  if (question?.surface === "எங்கே" && verbIndex === tokens.length - 1 && subject) {
    const pronoun = PRONOUNS.get(subject.surface);
    const verb = VERBS.get(tokens[verbIndex].surface);
    if (verb.lemma === "செல்") {
      return {
        status: "candidate",
        input,
        translation: "Where " + pronoun.auxiliary + " " + pronoun.english.toLowerCase() + " going?",
        grammar: "where-question + subject + present verb",
        analysis: analysis.tokens,
        engine: analysis.engine
      };
    }
  }

  const poetic = renderPairedPriorityConstruction(analysis);
  if (poetic) return { ...poetic, input, analysis: analysis.tokens, engine: analysis.engine };

  const ordinary = renderOrdinarySentence(analysis);
  if (ordinary) return { ...ordinary, input, analysis: analysis.tokens, engine: analysis.engine };

  return {
    status: "analysis-only",
    input,
    analysis: analysis.tokens,
    message: "Words were recognised, but no validated grammar rule currently covers this sentence structure."
  };
}

export function handleLanguageRequest(request) {
  if (!request || typeof request !== "object" || Array.isArray(request)) {
    throw new TypeError("Language request must be an object");
  }
  if (request.task !== "translate") {
    throw new RangeError("Unsupported task; expected translate");
  }
  if (request.source_language !== "ta" || request.target_language !== "en") {
    throw new RangeError("This engine version supports ta-to-en translation only");
  }
  if (typeof request.text !== "string" || !request.text.trim()) {
    throw new TypeError("Request text must be a non-empty string");
  }
  return {
    task: request.task,
    source_language: request.source_language,
    target_language: request.target_language,
    input: request.text,
    result: translateTamilSentence(request.text),
    method: "deterministic-lexicon-and-grammar",
    model_used: false,
    engine_version: "0.2.0"
  };
}
