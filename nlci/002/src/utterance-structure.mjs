import { validateEnglishInputRecord } from "../../001/src/english-input.mjs";

const ABBREVIATIONS = new Set([
  "mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "vs", "etc",
  "e.g", "i.e", "no", "fig", "inc", "ltd", "co"
]);

const IMPERATIVE_CUES = new Set([
  "accept", "add", "allow", "answer", "bring", "build", "call", "check",
  "choose", "close", "compare", "consider", "create", "delete", "describe",
  "do", "download", "enter", "explain", "find", "follow", "get", "give",
  "go", "help", "identify", "imagine", "include", "keep", "leave", "let",
  "listen", "look", "make", "move", "open", "please", "provide", "read",
  "remember", "remove", "replace", "run", "save", "say", "select", "send",
  "show", "start", "stop", "submit", "tell", "try", "turn", "use", "wait",
  "write"
]);

const CONNECTIVES = new Map([
  ["and", "addition_or_coordination"],
  ["but", "contrast"],
  ["or", "alternative"],
  ["nor", "alternative_or_addition"],
  ["so", "result_or_coordination"],
  ["yet", "contrast"],
  ["for", "reason_or_coordination"],
  ["because", "cause_or_reason"],
  ["although", "concession"],
  ["though", "concession"],
  ["even though", "concession"],
  ["if", "condition"],
  ["unless", "condition"],
  ["when", "time_or_condition"],
  ["while", "time_or_contrast"],
  ["before", "time"],
  ["after", "time"],
  ["since", "time_or_reason"],
  ["as", "time_or_reason"],
  ["whereas", "contrast"],
  ["therefore", "result_or_discourse"]
]);

const TOKEN_PATTERN = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*(?:-[\p{L}\p{N}]+)*/gu;
const CLOSERS = new Set(['"', "'", "”", "’", ")", "]", "}"]);

function trimSpan(text, start, end) {
  while (start < end && /\s/u.test(text[start])) start++;
  while (end > start && /\s/u.test(text[end - 1])) end--;
  return { start, end, text: text.slice(start, end) };
}

function isAbbreviationPeriod(text, index) {
  const shortForm = text.slice(index - 1, index + 3).toLowerCase();
  if (shortForm === "e.g." || shortForm === "i.e.") return true;
  const before = text.slice(0, index);
  const match = before.match(/([A-Za-z]+(?:\.[A-Za-z]+)*)$/u);
  if (!match) return false;
  const token = match[1].toLowerCase();
  if (ABBREVIATIONS.has(token)) return true;
  if (/^[A-Za-z]$/u.test(match[1])) return true;
  return false;
}

function isTerminalPeriod(text, index) {
  const previous = text[index - 1] ?? "";
  const next = text[index + 1] ?? "";
  if (/\d/u.test(previous) && /\d/u.test(next)) return false;
  if (isAbbreviationPeriod(text, index)) return false;
  if (next === "." ) return false;
  return true;
}

function sentenceSpans(text) {
  const spans = [];
  let start = 0;
  let index = 0;

  while (index < text.length) {
    const char = text[index];
    const terminal = char === "!" || char === "?" || (char === "." && isTerminalPeriod(text, index));
    if (!terminal) {
      index++;
      continue;
    }

    let end = index + 1;
    while (end < text.length && (text[end] === "!" || text[end] === "?" || text[end] === "." || CLOSERS.has(text[end]))) end++;
    const span = trimSpan(text, start, end);
    if (span.start < span.end) spans.push(span);
    start = end;
    index = end;
  }

  const tail = trimSpan(text, start, text.length);
  if (tail.start < tail.end) spans.push(tail);
  return spans;
}

function tokenSpans(text, baseOffset) {
  const tokens = [];
  for (const match of text.matchAll(TOKEN_PATTERN)) {
    const start = baseOffset + match.index;
    const end = start + match[0].length;
    tokens.push({ text: match[0], start, end });
  }
  return tokens;
}

function firstWords(text, count = 5) {
  return [...text.matchAll(TOKEN_PATTERN)].slice(0, count).map(match => match[0].toLowerCase());
}

function classifyUtterance(text) {
  const trimmed = text.trim();
  const words = firstWords(trimmed);
  const lower = trimmed.toLowerCase();
  const last = trimmed.at(-1);

  if (last === "?") {
    if (/^(could|would|can|will)\s+you\b/u.test(lower) ||
        /^do\s+you\s+mind\b/u.test(lower) ||
        /^would\s+you\s+mind\b/u.test(lower)) {
      return { type: "request", confidence: "medium", evidence: ["question_mark", "polite_request_pattern"] };
    }
    return { type: "question", confidence: "high", evidence: ["terminal_question_mark"] };
  }

  if (/^(please\s+)?(do\s+not|don't|never)\b/u.test(lower)) {
    return { type: "command", confidence: "medium", evidence: ["negative_imperative_pattern"] };
  }

  if (/^please\s+\w+/u.test(lower) ||
      /^i\s+(need|want|would like)\s+you\s+to\b/u.test(lower)) {
    return { type: "request", confidence: "medium", evidence: ["polite_or_explicit_request_pattern"] };
  }

  if (words.length > 0 && IMPERATIVE_CUES.has(words[0])) {
    return { type: "command", confidence: "low", evidence: ["initial_imperative_lexicon_cue"] };
  }

  if (last === "." || last === "!") {
    return { type: "statement", confidence: "medium", evidence: ["declarative_terminal_punctuation"] };
  }

  return { type: "undetermined", confidence: "low", evidence: ["insufficient_structural_cues"] };
}

function connectiveMatches(text, baseOffset) {
  const matches = [];
  const pattern = /\b(even\s+though|because|although|whereas|unless|before|after|while|since|therefore|and|but|or|nor|so|yet|for|if|when|though|as)\b/giu;
  for (const match of text.matchAll(pattern)) {
    const key = match[0].toLowerCase().replace(/\s+/gu, " ");
    matches.push({
      connective: match[0],
      relationClass: CONNECTIVES.get(key),
      start: baseOffset + match.index,
      end: baseOffset + match.index + match[0].length
    });
  }
  return matches;
}

function clauseCandidates(text, sentenceStart) {
  const links = connectiveMatches(text, sentenceStart);
  if (links.length === 0) {
    const span = trimSpan(text, 0, text.length);
    return {
      clauses: span.text ? [{ text: span.text, start: sentenceStart + span.start, end: sentenceStart + span.end, status: "single_clause_candidate" }] : [],
      connectives: []
    };
  }

  const clauses = [];
  let localStart = 0;
  for (const link of links) {
    const localLinkStart = link.start - sentenceStart;
    const left = trimSpan(text, localStart, localLinkStart);
    if (left.text) clauses.push({
      text: left.text,
      start: sentenceStart + left.start,
      end: sentenceStart + left.end,
      status: "clause_candidate"
    });
    localStart = link.end - sentenceStart;
  }
  const right = trimSpan(text, localStart, text.length);
  if (right.text) clauses.push({
    text: right.text,
    start: sentenceStart + right.start,
    end: sentenceStart + right.end,
    status: "clause_candidate"
  });

  return {
    clauses,
    connectives: links.map(link => ({
      connective: link.connective,
      start: link.start,
      end: link.end,
      relationClass: link.relationClass,
      confidence: "provisional"
    }))
  };
}

/**
 * Analyze a validated NLCI-001 envelope using deterministic English heuristics.
 * The output is structural evidence, not a semantic interpretation.
 */
export function analyzeEnglishUtterance(inputRecord) {
  const input = validateEnglishInputRecord(inputRecord);
  const sentences = sentenceSpans(input.text).map((span, index) => {
    const classification = classifyUtterance(span.text);
    const clauses = clauseCandidates(span.text, span.start);
    return {
      index,
      text: span.text,
      start: span.start,
      end: span.end,
      utteranceType: classification.type,
      confidence: classification.confidence,
      evidence: classification.evidence,
      tokens: tokenSpans(span.text, span.start),
      clauseCandidates: clauses.clauses,
      connectives: clauses.connectives
    };
  });

  return Object.freeze({
    schemaVersion: 1,
    capability: "NLCI-002",
    sourceRecordId: input.recordId,
    sourceTextSha256: input.textSha256,
    offsetUnit: "utf16_code_units",
    analyzer: "deterministic-rule-baseline",
    sentences: Object.freeze(sentences.map(sentence => Object.freeze({
      ...sentence,
      evidence: Object.freeze(sentence.evidence),
      tokens: Object.freeze(sentence.tokens.map(token => Object.freeze(token))),
      clauseCandidates: Object.freeze(sentence.clauseCandidates.map(clause => Object.freeze(clause))),
      connectives: Object.freeze(sentence.connectives.map(connective => Object.freeze(connective)))
    })))
  });
}
