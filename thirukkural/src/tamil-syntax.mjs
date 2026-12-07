import { analyseTamil } from "./tamil-language.mjs";

const NOMINATIVE = new Set(["nominative"]);
const CASE_ROLES = new Map([
  ["accusative", "direct-object"],
  ["dative", "dative-complement"],
  ["locative", "locative-complement"],
  ["instrumental", "instrumental-complement"],
  ["comitative", "comitative-complement"],
  ["genitive", "genitive-modifier"],
  ["ablative", "source-complement"]
]);

function tokenCase(token) {
  return token.case ?? token.morphologyDetail?.grammaticalCase ?? null;
}

/**
 * Conservative first-pass Tamil parser.
 * It assigns roles only from recognised lexical entries and explicit case evidence.
 * It does not infer a semantic role from a suffix candidate or invent a translation.
 */
export function parseTamilSentence(input) {
  const analysis = analyseTamil(input);
  const tokens = analysis.tokens;

  if (analysis.unknownTokens.length) {
    return {
      status: "partial",
      input,
      tokens,
      unknownTokens: analysis.unknownTokens,
      dependencies: [],
      unresolved: ["One or more tokens are outside the current lexicon."],
      translationAuthorized: false
    };
  }

  const verbTokens = tokens.filter(token => token.category === "verb");
  if (verbTokens.length !== 1 || tokens.at(-1)?.category !== "verb") {
    return {
      status: "analysis-only",
      input,
      tokens,
      dependencies: [],
      unresolved: ["The current parser requires exactly one recognised final predicate."],
      translationAuthorized: false
    };
  }

  const predicate = verbTokens[0];
  const argumentsBeforeVerb = tokens.slice(0, -1);
  const subjects = argumentsBeforeVerb.filter(token =>
    token.category === "pronoun" &&
    NOMINATIVE.has(tokenCase(token) ?? "nominative")
  );

  if (subjects.length !== 1) {
    return {
      status: "analysis-only",
      input,
      tokens,
      dependencies: [],
      unresolved: ["Exactly one explicit nominative pronoun subject is required in this parser version."],
      translationAuthorized: false
    };
  }

  const subject = subjects[0];
  const dependents = argumentsBeforeVerb.filter(token => token !== subject);
  const unresolved = [];
  const dependencies = [{
    head: predicate.surface,
    dependent: subject.surface,
    relation: "nsubj",
    evidence: "recognised pronoun in subject position"
  }];

  const roles = {
    subject: { surface: subject.surface, lemma: subject.lemma ?? subject.surface },
    directObjects: [],
    dativeComplements: [],
    locativeComplements: [],
    instrumentalComplements: [],
    otherComplements: [],
    predicate: {
      surface: predicate.surface,
      lemma: predicate.lemma,
      tense: predicate.tense,
      person: predicate.person,
      number: predicate.number ?? null
    }
  };

  for (const token of dependents) {
    const grammaticalCase = tokenCase(token);
    const relation = CASE_ROLES.get(grammaticalCase);
    if (!relation) {
      unresolved.push(`No validated grammatical role for "${token.surface}".`);
      continue;
    }
    const item = { surface: token.surface, lemma: token.lemma ?? token.surface, grammaticalCase };
    if (relation === "direct-object") roles.directObjects.push(item);
    else if (relation === "dative-complement") roles.dativeComplements.push(item);
    else if (relation === "locative-complement") roles.locativeComplements.push(item);
    else if (relation === "instrumental-complement") roles.instrumentalComplements.push(item);
    else roles.otherComplements.push({ ...item, relation });

    dependencies.push({
      head: predicate.surface,
      dependent: token.surface,
      relation,
      evidence: `explicit lexical/morphological case: ${grammaticalCase}`
    });
  }

  if (unresolved.length) {
    return {
      status: "partial",
      input,
      tokens,
      roles,
      dependencies,
      unresolved,
      grammar: "Tamil SOV candidate; roles assigned only where case evidence is explicit.",
      translationAuthorized: false
    };
  }

  return {
    status: "parsed",
    input,
    tokens,
    wordOrder: "SOV",
    roles,
    dependencies,
    grammar: "Tamil SOV; explicit subject and case-marked complements linked to the final predicate.",
    confidence: "rule-and-lexicon",
    translationAuthorized: false
  };
}
