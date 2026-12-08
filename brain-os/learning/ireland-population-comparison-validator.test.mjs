import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBrainOsChatApplication } from "./chat-application.mjs";
import {
  createIrelandPopulationComparisonValidator,
  extractCso2022IrelandPopulation,
  fetchCsoIreland2022CensusPopulation,
  fetchWorldBankIreland2022MidyearPopulation
} from "./ireland-population-comparison-validator.mjs";

const CSO_VALUE = 5_149_139;
const WB_VALUE = 5_212_836;
const QUERY = "Compare Ireland's 2022 CSO census population with the World Bank midyear population estimate.";

function csoFixture(value = CSO_VALUE) {
  return {
    class: "dataset",
    id: ["TLIST(A1)", "C02779V03348", "C02199V02655", "STATISTIC"],
    size: [2, 2, 3, 1],
    dimension: {
      "TLIST(A1)": { category: { index: { "2021": 0, "2022": 1 }, label: { "2021": "2021", "2022": "2022" } } },
      C02779V03348: { category: { index: { "-": 0, "01": 1 }, label: { "-": "State", "01": "Carlow" } } },
      C02199V02655: { category: { index: { "-": 0, "1": 1, "2": 2 }, label: { "-": "Both sexes", "1": "Male", "2": "Female" } } },
      STATISTIC: { category: { index: { Population: 0 }, label: { Population: "Population" } } }
    },
    value: [5_000_000, 2_400_000, 2_600_000, 1_400_000, 650_000, 750_000, value, 2_500_000, 2_649_139, 1_200_000, 1_000_000, 1_300_000]
  };
}

function wbFixture(value = WB_VALUE) {
  return [{
    page: 1,
    pages: 1,
    lastupdated: "2026-01-01"
  }, [{
    countryiso3code: "IRL",
    date: "2022",
    value,
    country: { value: "Ireland" },
    indicator: { id: "SP.POP.TOTL", value: "Population, total" }
  }]];
}

function fakeFetch({ cso = csoFixture(), wb = wbFixture(), status = 200 } = {}) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url: String(url), options });
    if (options.redirect !== "error") throw new Error("redirects must be rejected");
    if (String(url).startsWith("https://ws.cso.ie/")) {
      return { ok: status === 200, status, json: async () => cso };
    }
    if (String(url).startsWith("https://api.worldbank.org/")) {
      return { ok: status === 200, status, json: async () => wb };
    }
    throw new Error("unexpected outbound URL");
  };
  return { fetchImpl, calls };
}

const candidate = (csoCensusCount = CSO_VALUE, worldBankMidyearEstimate = WB_VALUE) => ({
  provider: "a12-test-provider",
  model: "structured-comparison",
  requestId: "a12-test-request",
  text: JSON.stringify({
    claimType: "ireland-population-measure-comparison",
    year: 2022,
    csoCensusCount,
    worldBankMidyearEstimate
  })
});

test("CSO JSON-stat extraction selects the national 2022 population and rejects ambiguous dimensions", () => {
  assert.equal(extractCso2022IrelandPopulation(csoFixture()), CSO_VALUE);
  const ambiguous = csoFixture();
  ambiguous.dimension["C02779V03348"].category.index = { RegionA: 0, RegionB: 1 };
  ambiguous.dimension["C02779V03348"].category.label = { RegionA: "Region", RegionB: "Region" };
  assert.throws(() => extractCso2022IrelandPopulation(ambiguous), /cannot be safely resolved/);
});

test("CSO and World Bank live adapters construct fixed publisher URLs and preserve measure definitions", async () => {
  const { fetchImpl, calls } = fakeFetch();
  const cso = await fetchCsoIreland2022CensusPopulation({ fetchImpl });
  const wb = await fetchWorldBankIreland2022MidyearPopulation({ fetchImpl });
  assert.equal(cso.snapshot.value, CSO_VALUE);
  assert.equal(cso.snapshot.measure, "census-night population count");
  assert.equal(wb.snapshot.value, WB_VALUE);
  assert.equal(wb.snapshot.measure, "midyear population estimate");
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => call.options.redirect === "error"));
});

test("shared runtime promotes a two-source population comparison and reuses it after restart", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-a12-"));
  const filePath = join(directory, "population-comparison.sqlite");
  const { fetchImpl, calls } = fakeFetch();
  let providerCalls = 0;
  const provider = {
    providerId: "a12-test-provider",
    async generate() {
      providerCalls++;
      return { provider: "a12-test-provider", model: "fixture", text: "These two population values must be identical." };
    }
  };
  const validateCandidate = createIrelandPopulationComparisonValidator({ fetchImpl });
  try {
    const app = createBrainOsChatApplication({
      filePath, provider, validateCandidate, applicationId: "ireland-population-comparison",
      principalId: "a12-test-principal", partitionId: "a12-test-private"
    });
    const initial = await app.answer(QUERY);
    assert.equal(initial.request.applicationId, "ireland-population-comparison");
    assert.equal(initial.result.epistemicStatus, "hypothesis");
    const feedback = await app.recordFeedback({
      request: initial.request, result: initial.result,
      rating: "incorrect", comment: "They are different population measures."
    });
    const claim = {
      claimType: "ireland-population-measure-comparison",
      year: 2022,
      csoCensusCount: CSO_VALUE,
      worldBankMidyearEstimate: WB_VALUE
    };
    const learned = await app.learnFromFeedback({
      feedbackRef: feedback.knowledgeRef,
      candidateText: JSON.stringify(claim)
    });
    assert.equal(learned.status, "promoted");
    assert.equal(learned.evidenceRefs.length, 2);
    assert.match(learned.answer, /Census Night/i);
    assert.match(learned.answer, /midyear estimate/i);
    assert.match(learned.answer, /63,697/);

    const restarted = createBrainOsChatApplication({
      filePath, provider, validateCandidate, applicationId: "ireland-population-comparison",
      principalId: "a12-test-principal", partitionId: "a12-test-private"
    });
    const reused = await restarted.answer(QUERY);
    assert.equal(reused.result.source, "shared_memory");
    assert.equal(reused.result.output.answer, learned.answer);
    assert.equal(reused.result.epistemicStatus, "validated");
    assert.equal(providerCalls, 1);
    assert.equal(calls.length, 2);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("a mismatch in either source value remains a hypothesis and is never retained as validated", async () => {
  const { fetchImpl } = fakeFetch();
  const validate = createIrelandPopulationComparisonValidator({ fetchImpl });
  const result = await validate({ query: QUERY, candidate: candidate(CSO_VALUE + 1, WB_VALUE) });
  assert.equal(result.status, "hypothesis");
  assert.deepEqual(result.evidenceRefs, []);
});

test("CSO schema drift, HTTP failure and missing data fail closed", async () => {
  const malformed = fakeFetch({ cso: { class: "dataset", id: ["YEAR"], size: [1], value: [1], dimension: {} } });
  await assert.rejects(() => fetchCsoIreland2022CensusPopulation({ fetchImpl: malformed.fetchImpl }));
  const failed = fakeFetch({ status: 503 });
  await assert.rejects(() => fetchCsoIreland2022CensusPopulation({ fetchImpl: failed.fetchImpl }), /HTTP 503/);
});
