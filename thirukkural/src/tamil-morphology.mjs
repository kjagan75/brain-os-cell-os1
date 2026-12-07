// TLI-002: conservative Tamil noun morphology.
// Exact paradigm entries are preferred; productive suffix rules return candidates only.
// This module never assigns an English meaning to an unknown stem.

const PARADIGMS = new Map([
  ["மரம்", {
    lemma: "மரம்",
    forms: {
      "மரம்": "nominative",
      "மரத்தை": "accusative",
      "மரத்திற்கு": "dative",
      "மரத்தில்": "locative",
      "மரத்தால்": "instrumental",
      "மரத்தின்": "genitive",
      "மரத்திலிருந்து": "ablative"
    }
  }],
  ["வீடு", {
    lemma: "வீடு",
    forms: {
      "வீடு": "nominative",
      "வீட்டை": "accusative",
      "வீட்டிற்கு": "dative",
      "வீட்டில்": "locative",
      "வீட்டால்": "instrumental",
      "வீட்டின்": "genitive",
      "வீட்டிலிருந்து": "ablative"
    }
  }],
  ["புத்தகம்", {
    lemma: "புத்தகம்",
    forms: {
      "புத்தகம்": "nominative",
      "புத்தகத்தை": "accusative",
      "புத்தகத்திற்கு": "dative",
      "புத்தகத்தில்": "locative",
      "புத்தகத்தால்": "instrumental",
      "புத்தகத்தின்": "genitive",
      "புத்தகத்திலிருந்து": "ablative"
    }
  }],
  ["தமிழ்", {
    lemma: "தமிழ்",
    forms: {
      "தமிழ்": "nominative",
      "தமிழை": "accusative",
      "தமிழுக்கு": "dative",
      "தமிழில்": "locative",
      "தமிழால்": "instrumental",
      "தமிழின்": "genitive",
      "தமிழிலிருந்து": "ablative"
    }
  }]
]);

// Reviewed plural forms with stem-specific alternations; these are not inferred by suffix stripping.
const PLURAL_PARADIGMS = new Map([
  ["மரம்", { lemma: "மரம்", forms: {
    "மரங்கள்": "nominative", "மரங்களை": "accusative", "மரங்களுக்கு": "dative",
    "மரங்களில்": "locative", "மரங்களால்": "instrumental", "மரங்களின்": "genitive",
    "மரங்களிலிருந்து": "ablative"
  }}],
  ["வீடு", { lemma: "வீடு", forms: {
    "வீடுகள்": "nominative", "வீடுகளை": "accusative", "வீடுகளுக்கு": "dative",
    "வீடுகளில்": "locative", "வீடுகளால்": "instrumental", "வீடுகளின்": "genitive",
    "வீடுகளிலிருந்து": "ablative"
  }}],
  ["புத்தகம்", { lemma: "புத்தகம்", forms: {
    "புத்தகங்கள்": "nominative", "புத்தகங்களை": "accusative", "புத்தகங்களுக்கு": "dative",
    "புத்தகங்களில்": "locative", "புத்தகங்களால்": "instrumental", "புத்தகங்களின்": "genitive",
    "புத்தகங்களிலிருந்து": "ablative"
  }}]
]);
const FORM_INDEX = new Map();
for (const [lemma, paradigm] of PARADIGMS) {
  for (const [surface, grammaticalCase] of Object.entries(paradigm.forms)) {
    FORM_INDEX.set(surface, { lemma, grammaticalCase, number: "singular", paradigm: "explicit-noun-paradigm" });
  }
}
for (const [lemma, paradigm] of PLURAL_PARADIGMS) {
  for (const [surface, grammaticalCase] of Object.entries(paradigm.forms)) {
    FORM_INDEX.set(surface, { lemma, grammaticalCase, number: "plural", paradigm: "explicit-plural-paradigm" });
  }
}

const SUFFIX_RULES = [
  { suffix: "இலிருந்து", grammaticalCase: "ablative" },
  { suffix: "த்திலிருந்து", grammaticalCase: "ablative", note: "possible dental-stem alternation" },
  { suffix: "த்திற்காக", grammaticalCase: "purposive" },
  { suffix: "க்காக", grammaticalCase: "purposive" },
  { suffix: "உடைய", grammaticalCase: "genitive" },
  { suffix: "இருந்து", grammaticalCase: "ablative" },
  { suffix: "உடன்", grammaticalCase: "comitative" },
  { suffix: "ஓடு", grammaticalCase: "comitative" },
  { suffix: "ஆல்", grammaticalCase: "instrumental" },
  { suffix: "இற்கு", grammaticalCase: "dative" },
  { suffix: "ற்கு", grammaticalCase: "dative" },
  { suffix: "க்கு", grammaticalCase: "dative" },
  { suffix: "இல்", grammaticalCase: "locative" },
  { suffix: "இன்", grammaticalCase: "genitive" },
  { suffix: "ஐ", grammaticalCase: "accusative" }
];

const VERB_ENDINGS = [
  { suffix: "க்கிறார்கள்", tense: "present", person: "third", number: "plural", aspect: "progressive" },
  { suffix: "கிறார்கள்", tense: "present", person: "third", number: "plural", aspect: "progressive" },
  { suffix: "க்கிறீர்கள்", tense: "present", person: "second", number: "plural", aspect: "progressive" },
  { suffix: "கிறீர்கள்", tense: "present", person: "second", number: "plural", aspect: "progressive" },
  { suffix: "க்கிறோம்", tense: "present", person: "first", number: "plural", aspect: "progressive" },
  { suffix: "கிறோம்", tense: "present", person: "first", number: "plural", aspect: "progressive" },
  { suffix: "க்கிறேன்", tense: "present", person: "first", number: "singular", aspect: "progressive" },
  { suffix: "கிறேன்", tense: "present", person: "first", number: "singular", aspect: "progressive" },
  { suffix: "க்கிறாய்", tense: "present", person: "second", number: "singular", aspect: "progressive" },
  { suffix: "கிறாய்", tense: "present", person: "second", number: "singular", aspect: "progressive" },
  { suffix: "க்கிறான்", tense: "present", person: "third", number: "singular", aspect: "progressive" },
  { suffix: "கிறான்", tense: "present", person: "third", number: "singular", aspect: "progressive" },
  { suffix: "க்கிறாள்", tense: "present", person: "third", number: "singular", aspect: "progressive" },
  { suffix: "கிறாள்", tense: "present", person: "third", number: "singular", aspect: "progressive" },
  { suffix: "த்தேன்", tense: "past", person: "first", number: "singular", aspect: "completed" },
  { suffix: "ந்தேன்", tense: "past", person: "first", number: "singular", aspect: "completed" },
  { suffix: "த்தான்", tense: "past", person: "third", number: "singular", aspect: "completed" },
  { suffix: "ந்தான்", tense: "past", person: "third", number: "singular", aspect: "completed" }
];

function normalize(value) {
  return value.normalize("NFC").trim();
}

export function analyseTamilMorphology(surface) {
  if (typeof surface !== "string" || !surface.trim()) {
    throw new TypeError("Tamil surface form must be a non-empty string");
  }
  const normalized = normalize(surface);

  const exact = FORM_INDEX.get(normalized);
  if (exact) {
    return {
      surface: normalized,
      kind: "noun",
      lemma: exact.lemma,
      grammaticalCase: exact.grammaticalCase,
      number: exact.number,
      segmentation: { surfaceForm: normalized, lemma: exact.lemma, paradigm: exact.paradigm, number: exact.number },
      confidence: "explicit-paradigm-entry",
      translationAuthorized: false,
      note: "Morphology identifies a lexical form; English generation still requires syntax and a validated lexical sense."
    };
  }

  const verb = VERB_ENDINGS.find(rule => normalized.endsWith(rule.suffix) && normalized.length > rule.suffix.length);
  if (verb) {
    return {
      surface: normalized,
      kind: "finite-verb-candidate",
      ...verb,
      stemCandidate: normalized.slice(0, -verb.suffix.length),
      confidence: "suffix-pattern-only",
      translationAuthorized: false,
      warning: "The verb lemma and meaning are not established by the ending alone."
    };
  }

  const suffix = SUFFIX_RULES.find(rule => normalized.endsWith(rule.suffix) && normalized.length > rule.suffix.length);
  if (suffix) {
    return {
      surface: normalized,
      kind: "noun-inflection-candidate",
      grammaticalCase: suffix.grammaticalCase,
      stemCandidate: normalized.slice(0, -suffix.suffix.length),
      suffix: suffix.suffix,
      confidence: "suffix-pattern-only",
      translationAuthorized: false,
      warning: suffix.note ?? "Stem alternations and lexical identity are not verified; this is a segmentation candidate only."
    };
  }

  return {
    surface: normalized,
    kind: "unanalysed",
    confidence: "none",
    translationAuthorized: false
  };
}

export function getTamilNounParadigm(lemma) {
  const paradigm = PARADIGMS.get(normalize(lemma));
  if (!paradigm) return null;
  const plural = PLURAL_PARADIGMS.get(normalize(lemma));
  return {
    lemma: paradigm.lemma,
    forms: { ...paradigm.forms },
    pluralForms: plural ? { ...plural.forms } : {}
  };
}
