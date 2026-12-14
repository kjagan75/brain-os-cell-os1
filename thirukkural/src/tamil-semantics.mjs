import { parseTamilSentence } from "./tamil-syntax.mjs";

// TLI-004: conservative compositional semantics.
// Semantic roles are assigned only from validated syntax/case evidence and
// explicitly reviewed predicate frames. No English translation is generated.

const PREDICATE_FRAMES = new Map([
  ["படி", { eventType: "cognition", predicate: "read", subjectRole: "agent", objectRole: "theme" }],
  ["செல்", { eventType: "motion", predicate: "go", subjectRole: "agent", dativeRole: "destination" }],
  ["வா", { eventType: "motion", predicate: "come", subjectRole: "agent", dativeRole: "destination" }],
  ["குடி", { eventType: "consumption", predicate: "drink", subjectRole: "agent", objectRole: "theme" }],
  ["சாப்பிடு", { eventType: "consumption", predicate: "eat", subjectRole: "agent", objectRole: "theme" }],
  ["பேசு", { eventType: "communication", predicate: "speak", subjectRole: "speaker", objectRole: "content" }],
  ["வளர்", { eventType: "change-of-state", predicate: "grow", subjectRole: "undergoer" }]
]);

const CASE_ROLE = new Map([
  ["accusative", "theme"],
  ["instrumental", "instrument"],
  ["locative", "location"],
  ["genitive", "possessor"],
  ["ablative", "source"],
  ["comitative", "companion"]
]);

function tokenMeaning(token) {
  return {
    surface: token.surface,
    lemma: token.lemma ?? token.morphologyDetail?.lemma ?? token.surface,
    lexicalMeaning: token.english ?? null,
    category: token.category,
    grammaticalCase: token.case ?? token.morphologyDetail?.grammaticalCase ?? null,
    evidence: token.english ? "explicit-lexicon-entry" : "surface-form-only"
  };
}

/**
 * Builds a semantic frame from the current syntax parse.
 * A partial syntax parse remains partial; candidate morphology is never
 * promoted to a semantic role or a verified lemma.
 */
export function understandTamilSentence(input) {
  const syntax = parseTamilSentence(input);
  const tokens = syntax.tokens ?? [];
  const predicateToken = tokens.find(token => token.category === "verb");
  const frame = predicateToken
    ? PREDICATE_FRAMES.get(predicateToken.lemma)
    : null;

  const unresolved = [...(syntax.unresolved ?? [])];
  if (!predicateToken) unresolved.push("No recognised predicate is available.");
  if (predicateToken && !frame) {
    unresolved.push(`No reviewed semantic frame for predicate "${predicateToken.lemma}".`);
  }

  const roles = [];
  const parsedRoles = syntax.roles;
  if (parsedRoles && frame) {
    const subject = parsedRoles.subject;
    roles.push({
      role: frame.subjectRole,
      argument: {
        surface: subject.surface,
        lemma: subject.lemma,
        features: {
          person: subject.person,
          number: subject.number,
          gender: subject.gender
        }
      },
      evidence: "explicit-nominative-subject"
    });

    for (const object of parsedRoles.directObjects ?? []) {
      roles.push({
        role: frame.objectRole ?? "theme",
        argument: { surface: object.surface, lemma: object.lemma },
        evidence: "explicit-accusative-case"
      });
    }
    for (const item of parsedRoles.dativeComplements ?? []) {
      roles.push({
        role: frame.dativeRole ?? "recipient-or-beneficiary",
        argument: { surface: item.surface, lemma: item.lemma },
        evidence: "explicit-dative-case",
        ambiguity: frame.dativeRole ? null : "Dative interpretation depends on predicate context."
      });
    }
    for (const item of parsedRoles.locativeComplements ?? []) {
      roles.push({
        role: "location",
        argument: { surface: item.surface, lemma: item.lemma },
        evidence: "explicit-locative-case"
      });
    }
    for (const item of parsedRoles.instrumentalComplements ?? []) {
      roles.push({
        role: "instrument",
        argument: { surface: item.surface, lemma: item.lemma },
        evidence: "explicit-instrumental-case"
      });
    }
    for (const item of parsedRoles.otherComplements ?? []) {
      roles.push({
        role: CASE_ROLE.get(item.grammaticalCase) ?? "unresolved-complement",
        argument: { surface: item.surface, lemma: item.lemma },
        evidence: `explicit-${item.grammaticalCase}-case`
      });
    }
  }

  const temporal = tokens
    .filter(token => token.category === "time")
    .map(tokenMeaning);
  const modifiers = (syntax.nounPhrases ?? []).flatMap(phrase =>
    (phrase.modifiers ?? []).map(modifier => ({
      head: phrase.head,
      modifier: modifier.surface,
      kind: modifier.kind,
      meaning: modifier.english ?? null,
      evidence: "explicit-noun-phrase-attachment"
    }))
  );

  const semanticRepresentation = {
    type: "event-frame",
    predicate: frame ? frame.predicate : predicateToken?.lemma ?? null,
    eventType: frame?.eventType ?? "unclassified",
    arguments: roles,
    time: temporal,
    polarity: predicateToken?.polarity ?? "unknown",
    tense: predicateToken?.tense ?? null,
    aspect: predicateToken?.aspect ?? "unspecified",
    modality: "not-represented",
    modifiers,
    discourse: {
      relation: "not-established",
      evidence: []
    }
  };

  const status = syntax.status === "parsed" && frame && unresolved.length === 0
    ? "understood"
    : "partial";

  return {
    status,
    input,
    semanticRepresentation,
    syntaxStatus: syntax.status,
    unknownTokens: syntax.unknownTokens ?? [],
    unresolved,
    confidence: status === "understood" ? "explicit-rules-and-lexicon" : "incomplete-evidence",
    translationAuthorized: false,
    engine: "tli-004-semantic-v0.1"
  };
}
