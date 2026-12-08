import { createHash } from "node:crypto";
import { createEvidenceValidationPolicy } from "./evidence-validation.mjs";

const CSO_ORIGIN = "https://ws.cso.ie";
const CSO_TABLE = "F1001";
const CSO_URL = "https://ws.cso.ie/public/api.restful/PxStat.Data.Cube_API.ReadDataset/F1001/JSON-stat/2.0/en";
const WB_ORIGIN = "https://api.worldbank.org";
const WB_URL = "https://api.worldbank.org/v2/country/IRL/indicator/SP.POP.TOTL?date=2022&format=json&per_page=5";
const MAX_TIMEOUT_MS = 15_000;

const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;

function categoryEntries(dimension) {
  const category = dimension?.category;
  const index = category?.index;
  const labels = category?.label ?? {};
  if (Array.isArray(index)) return index.map((code, i) => ({ code: String(code), index: i, label: labels[code] ?? String(code) }));
  if (index && typeof index === "object") return Object.entries(index).map(([code, position]) => ({ code, index: position, label: labels[code] ?? String(code) }));
  return [];
}

function selectDimensionCoordinate(id, dimension, size) {
  const entries = categoryEntries(dimension);
  if (!entries.length || entries.some(entry => !Number.isInteger(entry.index) || entry.index < 0 || entry.index >= size)) return null;
  const values = entries.map(entry => ({ ...entry, text: (entry.code + " " + entry.label).toLocaleLowerCase() }));
  if (/census.?year|year|time|period|tlist/i.test(id)) {
    return values.find(entry => /(^|\D)2022(\D|$)/.test(entry.text))?.index ?? null;
  }
  if (/geo|region|area|location/i.test(id) || values.some(entry => /^state$/i.test(entry.label.trim()))) {
    return values.find(entry => /(^|\W)(state|ireland|republic of ireland|ireland, state)(\W|$)/.test(entry.text))?.index ?? null;
  }
  if (values.some(entry => /^both sexes$/i.test(entry.label.trim()))) {
    return values.find(entry => /^both sexes$/i.test(entry.label.trim()))?.index ?? null;
  }
  if (/stat|measure|indicator/i.test(id) || values.some(entry => /population/i.test(entry.label))) {
    return values.find(entry => /population/.test(entry.text) && !/percentage|change|density/.test(entry.text))?.index ?? null;
  }
  if (size === 1) return 0;
  return null;
}

/**
 * Extract only the national 2022 census population from CSO F1001.
 * Every non-singleton dimension must be identified explicitly; ambiguity fails closed.
 */
export function extractCso2022IrelandPopulation(dataset) {
  if (!dataset || !Array.isArray(dataset.id) || !Array.isArray(dataset.size) ||
      !Array.isArray(dataset.value) || dataset.id.length !== dataset.size.length ||
      dataset.id.length === 0) {
    throw new Error("CSO JSON-stat dataset has an invalid shape");
  }
  const coordinates = [];
  for (let i = 0; i < dataset.id.length; i++) {
    const coordinate = selectDimensionCoordinate(dataset.id[i], dataset.dimension?.[dataset.id[i]], dataset.size[i]);
    if (coordinate === null) {
      throw new Error("CSO dimension cannot be safely resolved: " + dataset.id[i] + "; categories=" + JSON.stringify(categoryEntries(dataset.dimension?.[dataset.id[i]]).slice(0, 20)));
    }
    coordinates.push(coordinate);
  }
  let flatIndex = 0;
  for (let i = 0; i < coordinates.length; i++) {
    const stride = dataset.size.slice(i + 1).reduce((product, size) => product * size, 1);
    flatIndex += coordinates[i] * stride;
  }
  const value = dataset.value[flatIndex];
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error("CSO national census population value is missing or invalid");
  }
  return value;
}

function parseClaim(candidate) {
  if (!candidate || typeof candidate.text !== "string") return null;
  let claim;
  try { claim = JSON.parse(candidate.text); } catch { return null; }
  if (!claim || typeof claim !== "object" || Array.isArray(claim) ||
      claim.claimType !== "ireland-population-measure-comparison" ||
      claim.year !== 2022 ||
      !Number.isSafeInteger(claim.csoCensusCount) ||
      !Number.isSafeInteger(claim.worldBankMidyearEstimate) ||
      claim.csoCensusCount <= 0 || claim.worldBankMidyearEstimate <= 0) return null;
  return claim;
}

async function requestJson(url, fetchImpl, timeoutMs, publisher) {
  const response = await fetchImpl(url, {
    method: "GET",
    headers: { accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!response?.ok) throw new Error(publisher + " returned HTTP " + (response?.status ?? "unknown"));
  return response.json();
}

function checkTimeout(timeoutMs) {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > MAX_TIMEOUT_MS) {
    throw new RangeError("timeoutMs must be between 100 and 15000");
  }
}

export async function fetchCsoIreland2022CensusPopulation({
  fetchImpl = globalThis.fetch, timeoutMs = 8_000, now = () => new Date().toISOString()
} = {}) {
  checkTimeout(timeoutMs);
  if (typeof fetchImpl !== "function") throw new TypeError("fetch implementation is required");
  const url = new URL(CSO_URL);
  if (url.origin !== CSO_ORIGIN) throw new Error("CSO source origin is not allowed");
  const dataset = await requestJson(url, fetchImpl, timeoutMs, "CSO");
  const value = extractCso2022IrelandPopulation(dataset);
  const snapshot = {
    countryCode: "IRL",
    countryName: "Ireland",
    measure: "census-night population count",
    censusDate: "2022-04-03",
    year: 2022,
    value,
    unit: "persons",
    tableCode: CSO_TABLE
  };
  return {
    publisher: "Central Statistics Office Ireland",
    dataset: "F1001 — Population at Each Census",
    sourceType: "external_reference",
    sourceUrl: CSO_URL,
    sourceRef: CSO_URL,
    retrievedAt: now(),
    snapshot,
    checksum: digest(snapshot)
  };
}

export async function fetchWorldBankIreland2022MidyearPopulation({
  fetchImpl = globalThis.fetch, timeoutMs = 8_000, now = () => new Date().toISOString()
} = {}) {
  checkTimeout(timeoutMs);
  if (typeof fetchImpl !== "function") throw new TypeError("fetch implementation is required");
  const url = new URL(WB_URL);
  if (url.origin !== WB_ORIGIN) throw new Error("World Bank source origin is not allowed");
  const payload = await requestJson(url, fetchImpl, timeoutMs, "World Bank");
  if (!Array.isArray(payload) || !Array.isArray(payload[1])) throw new Error("World Bank response shape is invalid");
  const row = payload[1].find(item =>
    item?.date === "2022" && item?.countryiso3code === "IRL" &&
    item?.indicator?.id === "SP.POP.TOTL" && Number.isSafeInteger(item?.value)
  );
  if (!row) throw new Error("World Bank Ireland 2022 observation is unavailable");
  const snapshot = {
    countryCode: "IRL",
    countryName: row.country?.value ?? "Ireland",
    measure: "midyear population estimate",
    year: 2022,
    value: row.value,
    unit: "persons",
    indicatorCode: "SP.POP.TOTL",
    indicatorName: row.indicator?.value ?? "Population, total"
  };
  return {
    publisher: "World Bank",
    dataset: "World Development Indicators",
    sourceType: "external_reference",
    sourceUrl: WB_URL,
    sourceRef: WB_URL,
    retrievedAt: now(),
    snapshot,
    checksum: digest(snapshot)
  };
}

export function createIrelandPopulationComparisonValidator({
  fetchImpl = globalThis.fetch, timeoutMs = 8_000, now = () => new Date().toISOString()
} = {}) {
  const resolveEvidence = async ({ candidate }) => {
    const claim = parseClaim(candidate);
    if (!claim) return [];
    const [cso, worldBank] = await Promise.all([
      fetchCsoIreland2022CensusPopulation({ fetchImpl, timeoutMs, now }),
      fetchWorldBankIreland2022MidyearPopulation({ fetchImpl, timeoutMs, now })
    ]);
    return [cso, worldBank];
  };

  const verifyEvidence = async (item, candidate) => {
    const claim = parseClaim(candidate);
    if (!claim || item?.sourceType !== "external_reference" ||
        !item.snapshot || item.checksum !== digest(item.snapshot)) {
      return { verified: false, supports: false, confidence: 0 };
    }
    const cso = item.publisher === "Central Statistics Office Ireland" &&
      item.dataset === "F1001 — Population at Each Census" &&
      item.sourceRef === CSO_URL && item.sourceUrl === CSO_URL &&
      item.snapshot.measure === "census-night population count" &&
      item.snapshot.censusDate === "2022-04-03" &&
      item.snapshot.tableCode === CSO_TABLE &&
      item.snapshot.value === claim.csoCensusCount;
    const wb = item.publisher === "World Bank" &&
      item.dataset === "World Development Indicators" &&
      item.sourceRef === WB_URL && item.sourceUrl === WB_URL &&
      item.snapshot.measure === "midyear population estimate" &&
      item.snapshot.indicatorCode === "SP.POP.TOTL" &&
      item.snapshot.value === claim.worldBankMidyearEstimate;
    const verified = (cso || wb) && item.snapshot.countryCode === "IRL" &&
      item.snapshot.year === 2022 && item.snapshot.unit === "persons";
    return { verified, supports: verified, confidence: verified ? 0.99 : 0 };
  };

  const evaluateCandidate = async ({ query, candidate, evidence }) => {
    const claim = parseClaim(candidate);
    const validQuery = /Ireland/i.test(query) && /population/i.test(query) &&
      /census/i.test(query) && /World Bank/i.test(query) && /2022/.test(query);
    const hasCso = evidence.some(item => item.sourceRef === CSO_URL);
    const hasWb = evidence.some(item => item.sourceRef === WB_URL);
    const valuesValid = claim && claim.worldBankMidyearEstimate >= claim.csoCensusCount &&
      claim.worldBankMidyearEstimate - claim.csoCensusCount < 1_000_000;
    return validQuery && hasCso && hasWb && valuesValid
      ? { status: "pass", confidence: 0.99 }
      : { status: "fail", confidence: 0, reason: "comparison_contract_not_satisfied" };
  };

  const validate = createEvidenceValidationPolicy({
    resolveEvidence, verifyEvidence, evaluateCandidate,
    minIndependentSources: 2, maxEvidenceItems: 2
  });

  return async input => {
    const result = await validate(input);
    const claim = parseClaim(input?.candidate);
    if (result.status !== "validated" || !claim) return result;
    const difference = claim.worldBankMidyearEstimate - claim.csoCensusCount;
    return {
      ...result,
      canonicalAnswer:
        "The CSO recorded " + claim.csoCensusCount.toLocaleString("en-IE") +
        " people in Ireland on Census Night, 3 April 2022. The World Bank's 2022 midyear estimate was " +
        claim.worldBankMidyearEstimate.toLocaleString("en-IE") +
        ". The difference is " + difference.toLocaleString("en-IE") +
        " people because these are different population measures and reference dates; the figures should not be treated as contradictory."
    };
  };
}
