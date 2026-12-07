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
// Explicit pronoun paradigms. Forms are stored individually because Tamil
// pronoun stems change across cases; no generic suffix stripping is used here.
const PRONOUN_PARADIGMS = [
  { lemma: "நான்", person: "first", number: "singular", forms: {
    "நான்": "nominative", "என்னை": "accusative", "எனக்கு": "dative",
    "என்னால்": "instrumental", "என்னிடம்": "locative", "என்": "genitive",
    "எனது": "genitive", "என்னுடைய": "genitive", "என்னுடன்": "comitative"
  }},
  { lemma: "நாம்", person: "first", number: "plural-inclusive", forms: {
    "நாம்": "nominative", "நம்மை": "accusative", "நமக்கு": "dative",
    "நம்மால்": "instrumental", "நம்மிடம்": "locative", "நம்": "genitive",
    "நமது": "genitive", "நம்முடைய": "genitive", "நம்முடன்": "comitative"
  }},
  { lemma: "நாங்கள்", person: "first", number: "plural-exclusive", forms: {
    "நாங்கள்": "nominative", "எங்களை": "accusative", "எங்களுக்கு": "dative",
    "எங்களால்": "instrumental", "எங்களிடம்": "locative", "எங்கள்": "genitive",
    "எங்களுடைய": "genitive", "எங்களுடன்": "comitative"
  }},
  { lemma: "நீ", person: "second", number: "singular", forms: {
    "நீ": "nominative", "உன்னை": "accusative", "உனக்கு": "dative",
    "உன்னால்": "instrumental", "உன்னிடம்": "locative", "உன்": "genitive",
    "உனது": "genitive", "உன்னுடைய": "genitive", "உன்னுடன்": "comitative"
  }},
  { lemma: "நீங்கள்", person: "second", number: "plural-or-honorific", forms: {
    "நீங்கள்": "nominative", "உங்களை": "accusative", "உங்களுக்கு": "dative",
    "உங்களால்": "instrumental", "உங்களிடம்": "locative", "உங்கள்": "genitive",
    "உங்களுடைய": "genitive", "உங்களுடன்": "comitative"
  }},
  { lemma: "அவன்", person: "third", number: "singular", gender: "masculine", forms: {
    "அவன்": "nominative", "அவனை": "accusative", "அவனுக்கு": "dative",
    "அவனால்": "instrumental", "அவனிடம்": "locative", "அவனின்": "genitive",
    "அவனுடைய": "genitive", "அவனுடன்": "comitative", "அவனிடமிருந்து": "ablative"
  }},
  { lemma: "அவள்", person: "third", number: "singular", gender: "feminine", forms: {
    "அவள்": "nominative", "அவளை": "accusative", "அவளுக்கு": "dative",
    "அவளால்": "instrumental", "அவளிடம்": "locative", "அவளின்": "genitive",
    "அவளுடைய": "genitive", "அவளுடன்": "comitative", "அவளிடமிருந்து": "ablative"
  }},
  { lemma: "அவர்", person: "third", number: "singular-honorific", gender: "honorific", forms: {
    "அவர்": "nominative", "அவரை": "accusative", "அவருக்கு": "dative",
    "அவரால்": "instrumental", "அவரிடம்": "locative", "அவரின்": "genitive",
    "அவருடைய": "genitive", "அவருடன்": "comitative", "அவரிடமிருந்து": "ablative"
  }},
  { lemma: "அவர்கள்", person: "third", number: "plural-or-honorific", gender: "human", forms: {
    "அவர்கள்": "nominative", "அவர்களை": "accusative", "அவர்களுக்கு": "dative",
    "அவர்களால்": "instrumental", "அவர்களிடம்": "locative", "அவர்களின்": "genitive",
    "அவர்களுடைய": "genitive", "அவர்களுடன்": "comitative", "அவர்களிடமிருந்து": "ablative"
  }}
];

// Reflexive forms are explicit surface entries. தான்/தாம் can also be emphatic
// particles; the morphology label is therefore a candidate pending sentence syntax.
const REFLEXIVE_PRONOUN_PARADIGMS = [
  { lemma: "தான்", number: "singular", forms: {
    "தான்": "nominative", "தன்னை": "accusative", "தனக்கு": "dative",
    "தன்னால்": "instrumental", "தன்னிடம்": "locative", "தனது": "genitive",
    "தன்னுடைய": "genitive", "தன்னுடன்": "comitative", "தன்னிலிருந்து": "ablative"
  }},
  { lemma: "தாம்", number: "plural-or-honorific", forms: {
    "தாம்": "nominative", "தம்மை": "accusative", "தமக்கு": "dative",
    "தம்மால்": "instrumental", "தம்மிடம்": "locative", "தமது": "genitive",
    "தம்முடைய": "genitive", "தம்முடன்": "comitative", "தம்மிடமிருந்து": "ablative"
  }}
];
const REFLEXIVE_PRONOUN_FORM_INDEX = new Map();
for (const paradigm of REFLEXIVE_PRONOUN_PARADIGMS) {
  for (const [surface, grammaticalCase] of Object.entries(paradigm.forms)) {
    REFLEXIVE_PRONOUN_FORM_INDEX.set(surface, {
      lemma: paradigm.lemma, number: paradigm.number, grammaticalCase
    });
  }
}

// Explicit demonstrative and interrogative pronoun forms. Determiners such as
// இந்த/அந்த are deliberately excluded because they normally modify a noun.
const REFERENCE_PRONOUN_PARADIGMS = [
  { lemma: "இவன்", kind: "demonstrative-pronoun", person: "third", number: "singular", forms: {
    "இவன்": "nominative", "இவனை": "accusative", "இவனுக்கு": "dative", "இவனால்": "instrumental", "இவனிடம்": "locative", "இவனுடைய": "genitive"
  }},
  { lemma: "இவள்", kind: "demonstrative-pronoun", person: "third", number: "singular", gender: "feminine", forms: {
    "இவள்": "nominative", "இவளை": "accusative", "இவளுக்கு": "dative", "இவளால்": "instrumental", "இவளிடம்": "locative", "இவளுடைய": "genitive"
  }},
  { lemma: "இது", kind: "demonstrative-pronoun", person: "third", number: "singular-neuter", gender: "neuter", forms: {
    "இது": "nominative", "இதை": "accusative", "இதற்கு": "dative", "இதனால்": "instrumental", "இதில்": "locative", "இதன்": "genitive", "இதனுடைய": "genitive"
  }},
  { lemma: "இவை", kind: "demonstrative-pronoun", person: "third", number: "plural-neuter", gender: "neuter", forms: {
    "இவை": "nominative", "இவற்றை": "accusative", "இவற்றுக்கு": "dative", "இவற்றால்": "instrumental", "இவற்றில்": "locative", "இவற்றின்": "genitive"
  }},
  { lemma: "யார்", kind: "interrogative-pronoun", forms: {
    "யார்": "nominative", "யாரை": "accusative", "யாருக்கு": "dative", "யாரால்": "instrumental", "யாரிடம்": "locative", "யாருடைய": "genitive", "யாருடன்": "comitative"
  }},
  { lemma: "எது", kind: "interrogative-pronoun", forms: {
    "எது": "nominative", "எதை": "accusative", "எதற்கு": "dative", "எதனால்": "instrumental", "எதில்": "locative", "எதன்": "genitive"
  }},
  { lemma: "எவை", kind: "interrogative-pronoun", number: "plural-neuter", forms: {
    "எவை": "nominative", "எவற்றை": "accusative", "எவற்றுக்கு": "dative", "எவற்றால்": "instrumental", "எவற்றில்": "locative"
  }}
];
const REFERENCE_PRONOUN_FORM_INDEX = new Map();
for (const paradigm of REFERENCE_PRONOUN_PARADIGMS) {
  for (const [surface, grammaticalCase] of Object.entries(paradigm.forms)) {
    REFERENCE_PRONOUN_FORM_INDEX.set(surface, {
      lemma: paradigm.lemma, kind: paradigm.kind, person: paradigm.person ?? null,
      number: paradigm.number ?? null, gender: paradigm.gender ?? null, grammaticalCase
    });
  }
}

const PRONOUN_FORM_INDEX = new Map();
for (const paradigm of PRONOUN_PARADIGMS) {
  for (const [surface, grammaticalCase] of Object.entries(paradigm.forms)) {
    PRONOUN_FORM_INDEX.set(surface, {
      lemma: paradigm.lemma,
      person: paradigm.person,
      number: paradigm.number,
      gender: paradigm.gender ?? null,
      grammaticalCase
    });
  }
}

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
  // Future endings: recognised as candidate morphology, not proof of the verb lemma.
  { suffix: "ப்பீர்கள்", tense: "future", person: "second", number: "plural", aspect: "simple" },
  { suffix: "ப்பார்கள்", tense: "future", person: "third", number: "plural", aspect: "simple" },
  { suffix: "ப்போம்", tense: "future", person: "first", number: "plural", aspect: "simple" },
  { suffix: "ப்பேன்", tense: "future", person: "first", number: "singular", aspect: "simple" },
  { suffix: "ப்பாய்", tense: "future", person: "second", number: "singular", aspect: "simple" },
  { suffix: "ப்பான்", tense: "future", person: "third", number: "singular", gender: "masculine", aspect: "simple" },
  { suffix: "ப்பாள்", tense: "future", person: "third", number: "singular", gender: "feminine", aspect: "simple" },
  { suffix: "ப்பது", tense: "future", person: "third", number: "singular-neuter", aspect: "simple" },
  { suffix: "வீர்கள்", tense: "future", person: "second", number: "plural", aspect: "simple" },
  { suffix: "வார்கள்", tense: "future", person: "third", number: "plural", aspect: "simple" },
  { suffix: "வோம்", tense: "future", person: "first", number: "plural", aspect: "simple" },
  { suffix: "வேன்", tense: "future", person: "first", number: "singular", aspect: "simple" },
  { suffix: "வாய்", tense: "future", person: "second", number: "singular", aspect: "simple" },
  { suffix: "வான்", tense: "future", person: "third", number: "singular", gender: "masculine", aspect: "simple" },
  { suffix: "வாள்", tense: "future", person: "third", number: "singular", gender: "feminine", aspect: "simple" },
  { suffix: "வது", tense: "future", person: "third", number: "singular-neuter", aspect: "simple" },
  // Additional reviewed past-person endings.
  { suffix: "த்தீர்கள்", tense: "past", person: "second", number: "plural", aspect: "completed" },
  { suffix: "ந்தீர்கள்", tense: "past", person: "second", number: "plural", aspect: "completed" },
  { suffix: "த்தார்கள்", tense: "past", person: "third", number: "plural", aspect: "completed" },
  { suffix: "ந்தார்கள்", tense: "past", person: "third", number: "plural", aspect: "completed" },
  { suffix: "த்தோம்", tense: "past", person: "first", number: "plural", aspect: "completed" },
  { suffix: "ந்தோம்", tense: "past", person: "first", number: "plural", aspect: "completed" },
  { suffix: "த்தாய்", tense: "past", person: "second", number: "singular", aspect: "completed" },
  { suffix: "ந்தாய்", tense: "past", person: "second", number: "singular", aspect: "completed" },
  { suffix: "த்தாள்", tense: "past", person: "third", number: "singular", gender: "feminine", aspect: "completed" },
  { suffix: "ந்தாள்", tense: "past", person: "third", number: "singular", gender: "feminine", aspect: "completed" },
  { suffix: "த்தது", tense: "past", person: "third", number: "singular-neuter", aspect: "completed" },
  { suffix: "ந்தது", tense: "past", person: "third", number: "singular-neuter", aspect: "completed" },
  { suffix: "ன்றேன்", tense: "past", person: "first", number: "singular", aspect: "completed" },
  { suffix: "ன்றான்", tense: "past", person: "third", number: "singular", gender: "masculine", aspect: "completed" },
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

  const reflexivePronoun = REFLEXIVE_PRONOUN_FORM_INDEX.get(normalized);
  if (reflexivePronoun) {
    return {
      surface: normalized, kind: "reflexive-pronoun-candidate", ...reflexivePronoun,
      confidence: "explicit-reflexive-form",
      translationAuthorized: false,
      note: "The form may be reflexive or emphatic; sentence syntax is required to determine its function and English wording."
    };
  }

  const referencePronoun = REFERENCE_PRONOUN_FORM_INDEX.get(normalized);
  if (referencePronoun) {
    return {
      surface: normalized, ...referencePronoun,
      confidence: "explicit-reference-pronoun-paradigm",
      translationAuthorized: false,
      note: "Pronoun form is identified; sentence context is required to resolve reference and English wording."
    };
  }

  const pronoun = PRONOUN_FORM_INDEX.get(normalized);
  if (pronoun) {
    return {
      surface: normalized,
      kind: "pronoun",
      ...pronoun,
      confidence: "explicit-pronoun-paradigm",
      translationAuthorized: false,
      note: "Pronoun morphology is identified; sentence role and English wording require syntactic context."
    };
  }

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

export function getTamilPronounParadigm(lemma) {
  const paradigm = PRONOUN_PARADIGMS.find(item => item.lemma === normalize(lemma));
  return paradigm ? {
    lemma: paradigm.lemma,
    person: paradigm.person,
    number: paradigm.number,
    gender: paradigm.gender ?? null,
    forms: { ...paradigm.forms }
  } : null;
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
