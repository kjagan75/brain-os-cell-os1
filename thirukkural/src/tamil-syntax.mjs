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
    token.category === "pronoun" ||
    (token.category === "noun" && NOMINATIVE.has(tokenCase(token)))
  );

  if (subjects.length !== 1) {
    return {
      status: "analysis-only",
      input,
      tokens,
      dependencies: [],
      unresolved: ["Exactly one explicitly nominative pronoun or noun subject is required in this parser version."],
      translationAuthorized: false
    };
  }

  const subject = subjects[0];
  const dependents = argumentsBeforeVerb.filter(token => token !== subject);
  const subjectFeatures = {
    person: subject.person ?? subject.morphologyDetail?.person ?? null,
    number: subject.number ?? subject.morphologyDetail?.number ?? null,
    gender: subject.gender ?? subject.morphologyDetail?.gender ?? null
  };
  const predicateFeatures = {
    person: predicate.person ?? predicate.morphology?.person ?? null,
    number: predicate.number ?? predicate.morphology?.number ?? null,
    gender: predicate.gender ?? predicate.morphology?.gender ?? null
  };
  const agreementChecks = [];
  for (const feature of ["person", "number", "gender"]) {
    if (subjectFeatures[feature] && predicateFeatures[feature]) {
      agreementChecks.push({
        feature,
        subject: subjectFeatures[feature],
        predicate: predicateFeatures[feature],
        status: subjectFeatures[feature] === predicateFeatures[feature] ? "matched" : "mismatch"
      });
    }
  }
  const agreementMismatch = agreementChecks.some(check => check.status === "mismatch");
  const unresolved = [];
  if (agreementMismatch) {
    unresolved.push("Explicit subject–predicate agreement features do not match.");
  }
  const dependencies = [{
    head: predicate.surface,
    dependent: subject.surface,
    relation: "nsubj",
    evidence: `recognised nominative ${subject.category} subject`
  }];

  const roles = {
    subject: { surface: subject.surface, lemma: subject.lemma ?? subject.surface, ...subjectFeatures, modifiers: [] },
    directObjects: [],
    dativeComplements: [],
    locativeComplements: [],
    instrumentalComplements: [],
    temporalAdjuncts: [],
    adverbialAdjuncts: [],
    otherComplements: [],
    predicate: {
      surface: predicate.surface,
      lemma: predicate.lemma,
      tense: predicate.tense,
      polarity: predicate.polarity ?? "positive",
      person: predicate.person,
      number: predicate.number ?? null,
      gender: predicate.gender ?? null
    },
    agreement: {
      status: agreementMismatch ? "mismatch" : agreementChecks.length ? "matched" : "not-evaluated",
      checks: agreementChecks
    }
  };

  const nounPhraseModifiers = dependents.filter(token =>
    ["determiner", "adjective", "possessive"].includes(token.category)
  );
  const adjuncts = dependents.filter(token => ["time", "adverb"].includes(token.category));
  for (const token of adjuncts) {
    const relation = token.category === "time" ? "advmod:time" : "advmod:place-or-manner";
    dependencies.push({
      head: predicate.surface,
      dependent: token.surface,
      relation,
      evidence: `explicit lexical ${token.category} entry`
    });
    if (token.category === "time") roles.temporalAdjuncts.push({ surface: token.surface, lemma: token.lemma ?? token.surface });
    else roles.adverbialAdjuncts.push({ surface: token.surface, lemma: token.lemma ?? token.surface });
  }
  const complements = dependents.filter(token =>
    !["determiner", "adjective", "possessive", "time", "adverb"].includes(token.category)
  );
  const modifiersByHead = new Map();
  const nounPhraseHeads = [
    ...(subject.category === "noun" ? [subject] : []),
    ...complements.filter(token =>
      token.category === "noun" && CASE_ROLES.has(tokenCase(token))
    )
  ];

  for (const modifier of nounPhraseModifiers) {
    // Bind to the nearest following explicit case-marked noun. This prevents
    // modifiers from leaking across the next noun-phrase boundary.
    const head = nounPhraseHeads.find(token => token.position > modifier.position);
    if (!head) {
      unresolved.push(`No following recognised case-marked noun phrase head for "${modifier.surface}".`);
      continue;
    }
    const modifiers = modifiersByHead.get(head.surface) ?? [];
    const kind = modifier.category;
    modifiers.push({
      surface: modifier.surface,
      kind,
      english: modifier.english
    });
    modifiersByHead.set(head.surface, modifiers);
    const relation = kind === "determiner"
      ? "det"
      : kind === "adjective"
        ? "amod"
        : "nmod:poss";
    dependencies.push({
      head: head.surface,
      dependent: modifier.surface,
      relation,
      evidence: head === subject
        ? `recognised ${kind} attached to the explicit nominative subject`
        : `recognised ${kind} attached to a following explicit case-marked noun`
    });
  }

  roles.subject.modifiers = modifiersByHead.get(subject.surface) ?? [];

  for (const token of complements) {
    const grammaticalCase = tokenCase(token);
    const relation = CASE_ROLES.get(grammaticalCase);
    if (!relation) {
      unresolved.push(`No validated grammatical role for "${token.surface}".`);
      continue;
    }
    const item = { surface: token.surface, lemma: token.lemma ?? token.surface, grammaticalCase, modifiers: modifiersByHead.get(token.surface) ?? [] };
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

  const nounPhrases = [
    {
      head: subject.surface,
      lemma: subject.lemma ?? subject.surface,
      grammaticalCase: "nominative",
      startPosition: subject.position,
      endPosition: subject.position,
      modifiers: modifiersByHead.get(subject.surface) ?? []
    },
    ...nounPhraseHeads.filter(head => head !== subject).map(head => {
      const attached = modifiersByHead.get(head.surface) ?? [];
      const positions = [
        head.position,
        ...nounPhraseModifiers
          .filter(modifier => attached.some(item => item.surface === modifier.surface))
          .map(modifier => modifier.position)
      ];
      return {
        head: head.surface,
        lemma: head.lemma ?? head.surface,
        grammaticalCase: tokenCase(head),
        startPosition: Math.min(...positions),
        endPosition: head.position,
        modifiers: attached
      };
    })
  ].sort((a, b) => a.startPosition - b.startPosition);

  if (unresolved.length) {
    return {
      status: "partial",
      input,
      tokens,
      roles,
      nounPhrases,
      dependencies,
      unresolved,
      grammar: "Tamil SOV candidate; roles assigned only where case evidence is explicit.",
      agreement: roles.agreement,
      translationAuthorized: false
    };
  }

  return {
    status: "parsed",
    input,
    tokens,
    wordOrder: "SOV",
    roles,
    nounPhrases,
    dependencies,
    grammar: "Tamil SOV; explicit noun-phrase heads, attached modifiers and case-marked complements linked to the final predicate; explicitly listed finite negative forms carry negative polarity.",
    agreement: roles.agreement,
    confidence: "rule-and-lexicon",
    translationAuthorized: false
  };
}
