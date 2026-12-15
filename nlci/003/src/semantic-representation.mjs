import { analyzeEnglishUtterance } from "../../002/src/utterance-structure.mjs";

const VERBS = new Map([
  ["be", "be"], ["am", "be"], ["is", "be"], ["are", "be"], ["was", "be"], ["were", "be"], ["been", "be"], ["being", "be"],
  ["have", "have"], ["has", "have"], ["had", "have"],
  ["do", "do"], ["does", "do"], ["did", "do"],
  ["build", "build"], ["builds", "build"], ["built", "build"],
  ["create", "create"], ["creates", "create"], ["created", "create"],
  ["send", "send"], ["sends", "send"], ["sent", "send"],
  ["read", "read"], ["reads", "read"],
  ["write", "write"], ["writes", "write"], ["wrote", "write"],
  ["like", "like"], ["likes", "like"], ["liked", "like"],
  ["love", "love"], ["loves", "love"], ["loved", "love"],
  ["use", "use"], ["uses", "use"], ["used", "use"],
  ["know", "know"], ["knows", "know"], ["knew", "know"],
  ["rain", "rain"], ["rains", "rain"], ["rained", "rain"],
  ["fail", "fail"], ["fails", "fail"], ["failed", "fail"],
  ["work", "work"], ["works", "work"], ["worked", "work"],
  ["support", "support"], ["supports", "support"], ["supported", "support"],
  ["move", "move"], ["moves", "move"], ["moved", "move"],
  ["explore", "explore"], ["explores", "explore"], ["explored", "explore"],
  ["travel", "travel"], ["travels", "travel"], ["travelled", "travel"], ["traveled", "travel"]
]);
const MODALS = new Set(["may", "might", "must", "should", "can", "could", "will", "would", "shall"]);
const SUBJECT_BOUNDARY_CUES = new Set([
  "am", "is", "are", "was", "were", "be", "been", "being",
  "have", "has", "had", "do", "does", "did",
  ...MODALS, "not", "never", "no"
]);
const IRREGULAR_PAST = new Set(["built", "sent", "wrote", "knew", "read", "made", "went", "came", "ran", "fell"]);
const PRONOUNS = new Set(["i", "you", "he", "she", "it", "we", "they", "me", "him", "her", "us", "them", "this", "that", "these", "those"]);
const DETERMINERS = new Set(["a", "an", "the", "this", "that", "these", "those", "my", "your", "his", "her", "its", "our", "their"]);
const COPULA_PROPERTIES = new Set(["available", "unavailable", "ready", "large", "small", "good", "bad", "true", "false", "open", "closed", "important", "possible", "safe", "unsafe", "happy", "tired"]);

function freezeDeep(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeDeep(child);
    Object.freeze(value);
  }
  return value;
}
function spanText(text, start, end) {
  return { start, end, text: text.slice(start, end) };
}
function trimTokenRange(tokens, from, to) {
  while (from < to && DETERMINERS.has(tokens[from].text.toLowerCase())) from++;
  while (to > from && /[,.!?;:]$/u.test(tokens[to - 1].text)) to--;
  return from < to ? { start: tokens[from].start, end: tokens[to - 1].end } : null;
}
function mentionFor(text, range, id, role) {
  if (!range) return null;
  const surface = text.slice(range.start, range.end);
  const words = surface.toLowerCase().split(/\s+/u);
  const pronoun = words.length === 1 && PRONOUNS.has(words[0]);
  return {
    id, kind: pronoun ? "pronoun_referent" : "entity_mention_candidate",
    role, ...spanText(text, range.start, range.end),
    resolution: pronoun ? "unresolved" : "local_surface_only"
  };
}
function inferTense(tokens, verbIndex, surface) {
  const prior = tokens.slice(Math.max(0, verbIndex - 2), verbIndex).map(t => t.text.toLowerCase());
  if (prior.some(w => ["will", "shall"].includes(w))) return "future";
  if (prior.some(w => ["did", "was", "were", "had"].includes(w)) || /(?:ed)$/iu.test(surface) || IRREGULAR_PAST.has(surface.toLowerCase())) return "past";
  if (prior.some(w => ["am", "is", "are", "do", "does", "has", "have"].includes(w))) return "present";
  if (/^(am|is|are|has|have|does)$/iu.test(surface)) return "present";
  if (/^(was|were|had|did)$/iu.test(surface)) return "past";
  return "unknown";
}
function inferAspect(tokens, verbIndex) {
  const prior = tokens.slice(Math.max(0, verbIndex - 2), verbIndex).map(t => t.text.toLowerCase());
  if (prior.includes("been") || prior.includes("being")) return "perfect_or_progressive_candidate";
  if (prior.some(w => ["am", "is", "are", "was", "were"].includes(w)) && tokens[verbIndex]?.text.toLowerCase().endsWith("ing")) return "progressive";
  if (prior.some(w => ["has", "have", "had"].includes(w))) return "perfect";
  return "simple_or_unknown";
}
function findPredicate(tokens) {
  for (let i = 0; i < tokens.length; i++) {
    const word = tokens[i].text.toLowerCase();
    if (!VERBS.has(word)) continue;
    // Prefer a lexical verb after do/have auxiliaries; retain be as a copula
    // unless a supported lexical verb follows it.
    if (["do", "have"].includes(VERBS.get(word))) {
      const later = tokens.slice(i + 1).findIndex(t => VERBS.has(t.text.toLowerCase()) && !["be", "do", "have"].includes(VERBS.get(t.text.toLowerCase())));
      if (later >= 0) continue;
    }
    if (VERBS.get(word) === "be") {
      const later = tokens.slice(i + 1).findIndex(t => VERBS.has(t.text.toLowerCase()) && !["be", "do", "have"].includes(VERBS.get(t.text.toLowerCase())));
      if (later >= 0) continue;
    }
    return { index: i, lemma: VERBS.get(word), surface: tokens[i].text };
  }
  return null;
}
function analyzeClause(text, clause, sentenceIndex, clauseIndex, connective) {
  const tokens = clause.tokens;
  const predicate = findPredicate(tokens);
  const prefix = `s${sentenceIndex}c${clauseIndex}`;
  if (!predicate) return {
    clauseId: prefix, ...spanText(text, clause.start, clause.end),
    status: "unparsed_candidate", connective,
    ambiguity: ["no_supported_predicate_pattern"]
  };

  const verbIndex = predicate.index;
  // Auxiliary, modal and negation tokens belong to the predicate frame, not the subject.
  const boundary = tokens.slice(0, verbIndex).findIndex(token =>
    SUBJECT_BOUNDARY_CUES.has(token.text.toLowerCase())
  );
  const subjectEnd = boundary >= 0 ? boundary : verbIndex;
  const subjectRange = trimTokenRange(tokens, 0, subjectEnd);
  const afterIndex = verbIndex + 1;
  const objectRange = trimTokenRange(tokens, afterIndex, tokens.length);
  const subject = mentionFor(text, subjectRange, `${prefix}m1`, "subject_candidate");
  const object = mentionFor(text, objectRange, `${prefix}m2`, "object_or_complement_candidate");
  const lowerWindow = tokens.slice(Math.max(0, verbIndex - 2), Math.min(tokens.length, verbIndex + 2)).map(t => t.text.toLowerCase());
  const negated = lowerWindow.some(w => ["not", "never"].includes(w)) ||
    tokens.slice(0, verbIndex).some(t => t.text.toLowerCase() === "no");
  const modal = tokens.slice(0, verbIndex).map(t => t.text.toLowerCase()).find(w => MODALS.has(w)) ?? null;
  const mentions = [subject, object].filter(Boolean);
  const isCopula = predicate.lemma === "be";
  const complementText = object?.text?.toLowerCase();
  const property = isCopula && object && COPULA_PROPERTIES.has(complementText) ? {
    id: `${prefix}p1`, subjectMentionId: subject?.id ?? null,
    property: object.text, polarity: negated ? "negative" : "positive",
    modality: modal, ...spanText(text, object.start, object.end)
  } : null;

  const start = tokens[verbIndex].start, end = tokens[verbIndex].end;
  const event = isCopula && property ? null : {
    id: `${prefix}e1`, predicate: predicate.lemma, surface: predicate.surface,
    subjectMentionId: subject?.id ?? null, objectMentionId: object?.id ?? null,
    polarity: negated ? "negative" : "positive",
    tense: inferTense(tokens, verbIndex, predicate.surface),
    aspect: inferAspect(tokens, verbIndex),
    modality: modal,
    ...spanText(text, start, end)
  };
  const ambiguity = [];
  if (!subject) ambiguity.push("subject_not_identified");
  if (!object && !property) ambiguity.push("object_or_complement_not_identified");
  if (isCopula && !property) ambiguity.push("copular_complement_not_classified_as_known_property");
  return {
    clauseId: prefix, ...spanText(text, clause.start, clause.end),
    status: "parsed_candidate", connective,
    mentions, event, property, ambiguity
  };
}

/**
 * Create an auditable semantic candidate representation from NLCI-001/002.
 * This is a bounded pattern baseline, not a general semantic parser.
 */
export function representEnglishSemantics(inputRecord) {
  const structure = analyzeEnglishUtterance(inputRecord);
  const source = inputRecord.text;
  const sentences = structure.sentences.map(sentence => {
    const rawClauses = sentence.clauseCandidates.length
      ? sentence.clauseCandidates : [{ text: sentence.text, start: sentence.start, end: sentence.end }];
    const clauseResults = rawClauses.map((clause, index) => {
      const tokens = sentence.tokens.filter(t => t.start >= clause.start && t.end <= clause.end);
      const connective = index > 0 ? sentence.connectives[index - 1] ?? null : null;
      return analyzeClause(source, { ...clause, tokens }, sentence.index, index, connective ? {
        text: connective.connective, relationClass: connective.relationClass,
        confidence: "provisional", start: connective.start, end: connective.end
      } : null);
    });
    return {
      index: sentence.index, start: sentence.start, end: sentence.end,
      text: sentence.text, utteranceType: sentence.utteranceType,
      clauses: clauseResults,
      connectiveRelations: sentence.connectives.map(item => ({
        ...item, status: "provisional_candidate"
      }))
    };
  });
  return freezeDeep({
    schemaVersion: 1, capability: "NLCI-003",
    sourceRecordId: structure.sourceRecordId,
    sourceTextSha256: structure.sourceTextSha256,
    offsetUnit: structure.offsetUnit,
    analyzer: "bounded-semantic-pattern-baseline",
    sentences
  });
}
