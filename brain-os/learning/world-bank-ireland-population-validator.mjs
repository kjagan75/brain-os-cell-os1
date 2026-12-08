import { createHash } from "node:crypto";
import { createEvidenceValidationPolicy } from "./evidence-validation.mjs";

const API_ORIGIN = "https://api.worldbank.org";
const COUNTRY_CODE = "IRL";
const INDICATOR_CODE = "SP.POP.TOTL";
const MAX_TIMEOUT_MS = 15_000;

const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const stableJson = value => JSON.stringify(value, (_key, item) =>
  item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
    : item
);
const digest = value => createHash("sha256").update(stableJson(value)).digest("hex");

function parsePopulationClaim(candidate) {
  if (!candidate || typeof candidate.text !== "string") return null;
  let claim;
  try { claim = JSON.parse(candidate.text); }
  catch { return null; }
  if (!claim || typeof claim !== "object" || Array.isArray(claim)) return null;
  if (claim.claimType !== "world-bank-ireland-population" ||
      claim.countryCode !== COUNTRY_CODE ||
      claim.indicatorCode !== INDICATOR_CODE ||
      !Number.isInteger(claim.year) || claim.year < 1960 ||
      claim.year > new Date().getUTCFullYear() ||
      !Number.isFinite(claim.value) || claim.value < 0) return null;
  return claim;
}

function buildIndicatorUrl(year) {
  const url = new URL(`/v2/country/${COUNTRY_CODE}/indicator/${INDICATOR_CODE}`, API_ORIGIN);
  url.searchParams.set("date", String(year));
  url.searchParams.set("format", "json");
  url.searchParams.set("per_page", "5");
  return url;
}

/**
 * Fetch one fixed World Bank series/observation. Callers cannot provide a URL,
 * host, country or indicator, preventing this adapter from becoming an SSRF
 * proxy or a general arbitrary-URL fetcher.
 */
export async function fetchWorldBankIrelandPopulation({
  year,
  fetchImpl = globalThis.fetch,
  timeoutMs = 8_000,
  now = () => new Date().toISOString()
} = {}) {
  if (!Number.isInteger(year) || year < 1960 || year > new Date().getUTCFullYear()) {
    throw new RangeError("year must be a supported four-digit year");
  }
  if (typeof fetchImpl !== "function") throw new TypeError("fetch implementation is required");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > MAX_TIMEOUT_MS) {
    throw new RangeError("timeoutMs must be between 100 and 15000");
  }

  const url = buildIndicatorUrl(year);
  const response = await fetchImpl(url, {
    method: "GET",
    headers: { accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!response?.ok) throw new Error(`World Bank API returned HTTP ${response?.status ?? "unknown"}`);
  const payload = await response.json();
  if (!Array.isArray(payload) || !Array.isArray(payload[1])) {
    throw new Error("World Bank API returned an unexpected response shape");
  }
  const row = payload[1].find(item =>
    item?.date === String(year) &&
    item?.countryiso3code === COUNTRY_CODE &&
    item?.indicator?.id === INDICATOR_CODE &&
    Number.isFinite(item?.value)
  );
  if (!row) throw new Error(`World Bank has no population observation for Ireland in ${year}`);

  const snapshot = {
    countryCode: COUNTRY_CODE,
    countryName: row.country?.value ?? "Ireland",
    indicatorCode: INDICATOR_CODE,
    indicatorName: row.indicator?.value ?? "Population, total",
    year,
    value: row.value,
    unit: "persons",
    observationStatus: row.obs_status ?? "",
    sourceLastUpdated: payload[0]?.lastupdated ?? null
  };
  return {
    publisher: "World Bank",
    dataset: "World Development Indicators",
    sourceType: "external_reference",
    sourceUrl: url.toString(),
    sourceRef: url.toString(),
    retrievedAt: now(),
    snapshot,
    checksum: digest(snapshot)
  };
}

/**
 * A deliberately narrow A1.1 application validator:
 * Ireland's annual total population, World Bank indicator SP.POP.TOTL.
 *
 * The resolver retrieves a fresh primary dataset observation. The verifier
 * checks the exact fixed HTTPS origin/path, query, returned country/indicator/
 * year, numeric claim and integrity digest. A deterministic evaluator also
 * requires the user's question to name Ireland, population, the World Bank
 * and the same year. This does not claim general natural-language fact checking.
 */
export function createWorldBankIrelandPopulationValidator({
  fetchImpl = globalThis.fetch,
  timeoutMs = 8_000,
  now = () => new Date().toISOString()
} = {}) {
  const resolveEvidence = async ({ candidate }) => {
    const claim = parsePopulationClaim(candidate);
    if (!claim) return [];
    return [await fetchWorldBankIrelandPopulation({
      year: claim.year, fetchImpl, timeoutMs, now
    })];
  };

  const verifyEvidence = async (item, candidate, { query }) => {
    const claim = parsePopulationClaim(candidate);
    if (!claim || !nonEmpty(query) || item?.publisher !== "World Bank" ||
        item?.dataset !== "World Development Indicators" ||
        item?.sourceType !== "external_reference" ||
        !nonEmpty(item?.sourceUrl) || item.sourceRef !== item.sourceUrl ||
        !item.snapshot || item.checksum !== digest(item.snapshot)) {
      return { verified: false, supports: false, confidence: 0 };
    }

    let sourceUrl;
    try { sourceUrl = new URL(item.sourceUrl); }
    catch { return { verified: false, supports: false, confidence: 0 }; }

    const expectedUrl = buildIndicatorUrl(claim.year).toString();
    const snapshot = item.snapshot;
    const verified = sourceUrl.origin === API_ORIGIN &&
      sourceUrl.toString() === expectedUrl &&
      snapshot.countryCode === COUNTRY_CODE &&
      snapshot.indicatorCode === INDICATOR_CODE &&
      snapshot.year === claim.year &&
      snapshot.unit === "persons" &&
      Number.isFinite(snapshot.value);
    const supports = verified && snapshot.value === claim.value;
    return { verified, supports, contradicts: verified && !supports, confidence: verified ? 0.99 : 0 };
  };

  const evaluateCandidate = async ({ query, candidate, evidence }) => {
    const claim = parsePopulationClaim(candidate);
    if (!claim) return { status: "fail", confidence: 0, reason: "candidate_schema_invalid" };
    const queryMatches = /\bIreland\b/i.test(query) &&
      /\bpopulation\b/i.test(query) &&
      /\bWorld Bank\b/i.test(query) &&
      new RegExp(`\\b${claim.year}\\b`).test(query);
    const evidenceMatches = evidence.some(item =>
      item.sourceType === "external_reference" && item.confidence >= 0.8
    );
    return queryMatches && evidenceMatches
      ? { status: "pass", confidence: 0.99 }
      : { status: "fail", confidence: 0, reason: "query_or_evidence_does_not_match_application_contract" };
  };

  const validate = createEvidenceValidationPolicy({
    resolveEvidence,
    verifyEvidence,
    evaluateCandidate,
    minIndependentSources: 1,
    maxEvidenceItems: 1
  });

  return async input => {
    const result = await validate(input);
    const claim = parsePopulationClaim(input?.candidate);
    if (result.status !== "validated" || !claim) return result;
    return {
      ...result,
      canonicalAnswer: "According to the World Bank's Population, total indicator, Ireland's " +
        claim.year + " midyear population was " + claim.value.toLocaleString("en-IE") + " people."
    };
  };
}
