const nonEmpty = value => typeof value === "string" && value.trim().length > 0;

function parseFeatures(value) {
  if (!value || value === "_") return {};
  return Object.fromEntries(value.split("|").map(part => {
    const index = part.indexOf("=");
    return index < 0 ? [part, true] : [part.slice(0, index), part.slice(index + 1)];
  }));
}

/** Parse CoNLL-U while preserving sentence IDs and exact source line ranges. */
export function parseConllu(input, { sourceUrl = "source://unknown" } = {}) {
  if (typeof input !== "string") throw new TypeError("CoNLL-U input must be text");
  const lines = input.replace(/^\uFEFF/, "").split(/\r?\n/);
  const sentences = [];
  let comments = {};
  let tokens = [];
  let startLine = null;

  const flush = endLine => {
    if (tokens.length === 0) {
      comments = {};
      startLine = null;
      return;
    }
    const text = comments.text ?? tokens.map(token => token.surface).join(" ");
    if (!nonEmpty(text)) throw new Error("CoNLL-U sentence is missing # text");
    const sentId = comments.sent_id ?? String(sentences.length + 1);
    sentences.push({
      sentId,
      text: text.normalize("NFC"),
      source: comments.source ?? null,
      startLine,
      endLine,
      locator: sourceUrl + "#L" + startLine + "-L" + endLine + "&sent_id=" + encodeURIComponent(sentId),
      tokens
    });
    comments = {};
    tokens = [];
    startLine = null;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const lineNumber = index + 1;
    if (!line.trim()) {
      flush(lineNumber - 1);
      continue;
    }
    if (line.startsWith("#")) {
      const match = line.match(/^#\s*([^=]+?)\s*=\s*(.*)$/);
      if (match) comments[match[1].trim()] = match[2].trim();
      continue;
    }
    const columns = line.split("\t");
    if (columns.length !== 10) throw new Error("invalid CoNLL-U column count at line " + lineNumber);
    const [id, surface, lemma, upos, xpos, feats, head, deprel, deps, misc] = columns;
    // Multiword-token ranges and empty nodes are structural annotations, not lexical tokens.
    if (!/^\d+$/.test(id)) continue;
    if (!nonEmpty(surface) || !nonEmpty(lemma) || !nonEmpty(upos) ||
        !/^\d+$/.test(head) || !nonEmpty(deprel)) {
      throw new Error("invalid CoNLL-U token fields at line " + lineNumber);
    }
    if (startLine === null) startLine = lineNumber;
    const morphology = parseFeatures(feats);
    const claims = [
      { type: "lemma", value: lemma, confidence: 0.95 },
      { type: "lexical-category", value: upos, confidence: 0.95 }
    ];
    if (Object.keys(morphology).length > 0) {
      claims.push({ type: "morphology", value: morphology, confidence: 0.9 });
    }
    claims.push({
      type: "syntax",
      value: { head: Number(head), dependency: deprel, enhancedDependencies: deps, misc },
      confidence: 0.9
    });
    tokens.push({
      id, surface: surface.normalize("NFC"), lemma: lemma.normalize("NFC"),
      upos, xpos, morphology, head: Number(head), deprel, deps, misc, claims,
      sourceLine: lineNumber
    });
  }
  flush(lines.length);
  return sentences;
}
