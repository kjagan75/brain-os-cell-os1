// General Tamil-to-English prototype.
// This is an explicit lexicon and grammar engine, not a trained model.

const PRONOUNS = new Map([
  ["நான்", { english: "I", auxiliary: "am" }],
  ["நீ", { english: "you", auxiliary: "are" }],
  ["நீங்கள்", { english: "you", auxiliary: "are" }],
  ["அவன்", { english: "he", auxiliary: "is" }],
  ["அவள்", { english: "she", auxiliary: "is" }],
  ["அவர்", { english: "they", auxiliary: "are" }],
  ["நாம்", { english: "we", auxiliary: "are" }],
  ["நாங்கள்", { english: "we", auxiliary: "are" }],
  ["அவர்கள்", { english: "they", auxiliary: "are" }]
]);

const WORDS = new Map([
  ["புத்தகம்", "a book"],
  ["புத்தகத்தை", "a book"],
  ["தண்ணீர்", "water"],
  ["தண்ணீரை", "water"],
  ["உணவு", "food"],
  ["உணவை", "food"],
  ["தமிழ்", "Tamil"],
  ["ஆங்கிலம்", "English"],
  ["பள்ளி", "school"],
  ["பள்ளிக்கு", "to school"],
  ["வீடு", "home"],
  ["வீட்டிற்கு", "home"],
  ["வீட்டில்", "at home"],
  ["நண்பன்", "a friend"],
  ["நண்பரை", "a friend"],
  ["குழந்தை", "a child"],
  ["இன்று", "today"],
  ["நேற்று", "yesterday"],
  ["நாளை", "tomorrow"],
  ["இங்கே", "here"],
  ["அங்கே", "there"]
]);

const VERBS = new Map([
  ["செல்கிறேன்", { stem: "going", tense: "present", person: "first" }],
  ["செல்கிறாய்", { stem: "going", tense: "present", person: "second" }],
  ["செல்கிறான்", { stem: "going", tense: "present", person: "third" }],
  ["செல்கிறாள்", { stem: "going", tense: "present", person: "third" }],
  ["செல்கிறோம்", { stem: "going", tense: "present", person: "plural" }],
  ["செல்கிறீர்கள்", { stem: "going", tense: "present", person: "plural" }],
  ["செல்கிறார்கள்", { stem: "going", tense: "present", person: "plural" }],
  ["படிக்கிறேன்", { stem: "reading", tense: "present", person: "first" }],
  ["படிக்கிறான்", { stem: "reading", tense: "present", person: "third" }],
  ["படிக்கிறாள்", { stem: "reading", tense: "present", person: "third" }],
  ["படிக்கிறோம்", { stem: "reading", tense: "present", person: "plural" }],
  ["படிக்கிறீர்கள்", { stem: "reading", tense: "present", person: "plural" }],
  ["குடிக்கிறேன்", { stem: "drinking", tense: "present", person: "first" }],
  ["குடிக்கிறான்", { stem: "drinking", tense: "present", person: "third" }],
  ["குடிக்கிறாள்", { stem: "drinking", tense: "present", person: "third" }],
  ["குடிக்கிறீர்கள்", { stem: "drinking", tense: "present", person: "plural" }],
  ["சாப்பிடுகிறேன்", { stem: "eating", tense: "present", person: "first" }],
  ["சாப்பிடுகிறான்", { stem: "eating", tense: "present", person: "third" }],
  ["சாப்பிடுகிறாள்", { stem: "eating", tense: "present", person: "third" }],
  ["பேசுகிறேன்", { stem: "speaking", tense: "present", person: "first" }],
  ["பேசுகிறான்", { stem: "speaking", tense: "present", person: "third" }],
  ["பேசுகிறாள்", { stem: "speaking", tense: "present", person: "third" }],
  ["பேசுகிறீர்கள்", { stem: "speaking", tense: "present", person: "plural" }],
  ["சென்றேன்", { stem: "went", tense: "past", person: "first" }],
  ["சென்றான்", { stem: "went", tense: "past", person: "third" }],
  ["வந்தேன்", { stem: "came", tense: "past", person: "first" }],
  ["வந்தான்", { stem: "came", tense: "past", person: "third" }],
  ["படித்தேன்", { stem: "read", tense: "past", person: "first" }],
  ["படித்தான்", { stem: "read", tense: "past", person: "third" }],
  ["குடித்தேன்", { stem: "drank", tense: "past", person: "first" }],
  ["குடித்தான்", { stem: "drank", tense: "past", person: "third" }],
  ["சாப்பிட்டேன்", { stem: "ate", tense: "past", person: "first" }],
  ["சாப்பிட்டான்", { stem: "ate", tense: "past", person: "third" }],
  ["பேசினேன்", { stem: "spoke", tense: "past", person: "first" }],
  ["பேசினான்", { stem: "spoke", tense: "past", person: "third" }]
]);

const QUESTIONS = new Map([
  ["எங்கே", "where"],
  ["என்ன", "what"],
  ["யார்", "who"],
  ["ஏன்", "why"],
  ["எப்படி", "how"]
]);

function tokenize(input) {
  return input
    .replace(/[.!?؟]/gu, " ")
    .trim()
    .split(/\s+/u)
    .filter(Boolean);
}

function verbPhrase(verb, subject) {
  if (verb.tense === "past") return verb.stem;
  const pronoun = PRONOUNS.get(subject);
  const auxiliary = pronoun?.auxiliary ?? (verb.person === "first" ? "am" : "are");
  return auxiliary + " " + verb.stem;
}

export function analyseTamil(input) {
  if (typeof input !== "string" || !input.trim()) {
    throw new TypeError("Tamil input must be a non-empty string");
  }

  const tokens = tokenize(input);
  const verbIndex = tokens.findIndex(token => VERBS.has(token));
  const unknownTokens = tokens.filter(token =>
    !PRONOUNS.has(token) && !WORDS.has(token) &&
    !VERBS.has(token) && !QUESTIONS.has(token)
  );

  return {
    input,
    tokens: tokens.map((surface, index) => ({
      position: index + 1,
      surface,
      category: PRONOUNS.has(surface) ? "pronoun" :
        WORDS.has(surface) ? "noun_or_adverb" :
        VERBS.has(surface) ? "verb" :
        QUESTIONS.has(surface) ? "question_word" : "unknown"
    })),
    verbIndex,
    unknownTokens
  };
}

export function translateTamilSentence(input) {
  const analysis = analyseTamil(input);
  const tokens = analysis.tokens.map(item => item.surface);\n  const verbIndex = tokens.findIndex(token => VERBS.has(token));\n  const { unknownTokens } = analysis;

  if (unknownTokens.length) {
    return {
      status: "partial",
      input,
      unknownTokens,
      analysis: analysis.tokens,
      message: "No full translation produced because one or more words are outside the current lexicon."
    };
  }

  if (verbIndex < 0 || verbIndex !== tokens.length - 1) {
    return {
      status: "analysis-only",
      input,
      analysis: analysis.tokens,
      message: "Words were recognised, but this sentence structure is not yet supported."
    };
  }

  const verb = VERBS.get(tokens[verbIndex]);
  const subject = tokens.slice(0, verbIndex).find(token => PRONOUNS.has(token));
  if (!subject) {
    return {
      status: "analysis-only",
      input,
      analysis: analysis.tokens,
      message: "A recognised subject is required by the current sentence rule."
    };
  }

  const questionWord = tokens.find(token => QUESTIONS.has(token));
  const remaining = tokens.slice(0, verbIndex).filter(token =>
    token !== subject && token !== questionWord
  );
  const phrases = remaining.map(token => WORDS.get(token));

  if (questionWord === "எங்கே" && verb.stem === "going") {
    const subjectEnglish = PRONOUNS.get(subject).english;
    const auxiliary = PRONOUNS.get(subject).auxiliary;
    return {
      status: "candidate",
      input,
      translation: "Where " + auxiliary + " " + subjectEnglish.toLowerCase() + " going?",
      analysis: analysis.tokens,
      grammar: "where + auxiliary + subject + verb"
    };
  }

  if (questionWord) {
    return {
      status: "analysis-only",
      input,
      analysis: analysis.tokens,
      message: "This question construction is recognised lexically but not yet supported by a translation rule."
    };
  }

  const subjectEnglish = PRONOUNS.get(subject).english;
  const predicate = verbPhrase(verb, subject);
  const translation = [subjectEnglish, predicate, ...phrases].join(" ")
    .replace(/\\s+/gu, " ");

  return {
    status: "candidate",
    input,
    translation: translation.charAt(0).toUpperCase() + translation.slice(1) + ".",
    analysis: analysis.tokens,
    grammar: "subject + optional object/location + verb (Tamil SOV)"
  };
}
