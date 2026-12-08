import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBrainOsChatApplication } from "./chat-application.mjs";
import assert from "node:assert/strict";
import {
  createWorldBankIrelandPopulationValidator,
  fetchWorldBankIrelandPopulation
} from "./world-bank-ireland-population-validator.mjs";

const YEAR = 2022;
const VALUE = 5_212_836;
const QUERY = "What was Ireland's population in 2022 according to the World Bank?";
const candidate = value => ({
  provider: "feedback-candidate",
  model: "structured-world-bank-claim",
  requestId: "a11-test-request",
  text: JSON.stringify({
    claimType: "world-bank-ireland-population",
    countryCode: "IRL",
    indicatorCode: "SP.POP.TOTL",
    year: YEAR,
    value
  })
});

function fakeFetch(value = VALUE, overrides = {}) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url: String(url), options });
    return {
      ok: true,
      status: 200,
      async json() {
        return [{
          page: 1, pages: 1, per_page: 5, total: 1,
          lastupdated: "2026-07-14"
        }, [{
          country: { id: "IRL", value: "Ireland" },
          countryiso3code: "IRL",
          date: String(YEAR),
          value,
          unit: "",
          obs_status: "",
          indicator: { id: "SP.POP.TOTL", value: "Population, total" },
          ...overrides
        }]];
      }
    };
  };
  return { fetchImpl, calls };
}

test("A1.1 fetches the fixed World Bank Ireland population series over HTTPS", async () => {
  const { fetchImpl, calls } = fakeFetch();
  const result = await fetchWorldBankIrelandPopulation({
    year: YEAR, fetchImpl, now: () => "2026-12-08T00:00:00.000Z"
  });
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /^https:\/\/api\.worldbank\.org\/v2\/country\/IRL\/indicator\/SP\.POP\.TOTL\?/);
  assert.equal(new URL(calls[0].url).searchParams.get("date"), String(YEAR));
  assert.equal(new URL(calls[0].url).searchParams.get("format"), "json");
  assert.equal(calls[0].options.redirect, "error");
  assert.equal(result.publisher, "World Bank");
  assert.equal(result.dataset, "World Development Indicators");
  assert.equal(result.snapshot.value, VALUE);
  assert.equal(result.snapshot.unit, "persons");
  assert.match(result.checksum, /^[a-f0-9]{64}$/);
});

test("A1.1 independently verifies and validates the matching structured claim", async () => {
  const { fetchImpl, calls } = fakeFetch();
  const validate = createWorldBankIrelandPopulationValidator({ fetchImpl });
  const result = await validate({ query: QUERY, candidate: candidate(VALUE) });
  assert.equal(calls.length, 1);
  assert.equal(result.status, "validated");
  assert.ok(result.confidence >= 0.8);
  assert.equal(result.evidenceRefs.length, 1);
  assert.match(result.evidenceRefs[0], /^https:\/\/api\.worldbank\.org\//);
  assert.equal(result.review.verifiedEvidenceCount, 1);
  assert.equal(result.review.evaluatorStatus, "pass");
  assert.equal(result.canonicalAnswer, "According to the World Bank's Population, total indicator, Ireland's 2022 midyear population was 5,212,836 people.");
});

test("A1.1 keeps an incorrect population value as a hypothesis with no evidence refs", async () => {
  const { fetchImpl } = fakeFetch();
  const validate = createWorldBankIrelandPopulationValidator({ fetchImpl });
  const result = await validate({ query: QUERY, candidate: candidate(5_149_139) });
  assert.equal(result.status, "hypothesis");
  assert.deepEqual(result.evidenceRefs, []);
  assert.ok(result.review.rejectedEvidence.some(item => item.reason === "not_verified_or_not_supporting" || item.reason === "contradictory"));
});

test("A1.1 rejects a valid number for a query outside the Ireland population task", async () => {
  const { fetchImpl } = fakeFetch();
  const validate = createWorldBankIrelandPopulationValidator({ fetchImpl });
  const result = await validate({
    query: "What was the GDP of Ireland in 2022 according to the World Bank?",
    candidate: candidate(VALUE)
  });
  assert.equal(result.status, "hypothesis");
  assert.deepEqual(result.evidenceRefs, []);
  assert.ok(result.review.reasons.includes("independent_evaluation_not_passed"));
});

test("A1.1 does not call the network for malformed or unsupported claims", async () => {
  const { fetchImpl, calls } = fakeFetch();
  const validate = createWorldBankIrelandPopulationValidator({ fetchImpl });
  const result = await validate({
    query: QUERY,
    candidate: { provider: "candidate", model: "test", text: "Ireland has about five million people." }
  });
  assert.equal(calls.length, 0);
  assert.equal(result.status, "hypothesis");
  assert.deepEqual(result.evidenceRefs, []);
});

test("A1.1 rejects unsafe years and failed source responses", async () => {
  await assert.rejects(() => fetchWorldBankIrelandPopulation({ year: 1800 }), /year must be/);
  await assert.rejects(() => fetchWorldBankIrelandPopulation({
    year: YEAR,
    fetchImpl: async () => ({ ok: false, status: 503 })
  }), /HTTP 503/);
});

test("A1.1 completes feedback, real-source validation and SQLite restart through the shared chat runtime", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-a11-e2e-"));
  const filePath = join(directory, "population.sqlite");
  const { fetchImpl, calls } = fakeFetch();
  let providerCalls = 0;
  const provider = {
    providerId: "a11-test-provider",
    async generate() {
      providerCalls++;
      return {
        provider: "a11-test-provider",
        model: "initial-wrong-answer",
        text: "Ireland's 2022 census count was 5,149,139."
      };
    }
  };
  const validateCandidate = createWorldBankIrelandPopulationValidator({ fetchImpl });
  try {
    const firstApp = createBrainOsChatApplication({
      filePath, provider, validateCandidate,
      principalId: "a11-e2e-user", partitionId: "a11-e2e-private"
    });
    const initial = await firstApp.answer(QUERY);
    assert.equal(initial.result.epistemicStatus, "hypothesis");
    assert.equal(calls.length, 0);

    const feedback = await firstApp.recordFeedback({
      request: initial.request, result: initial.result,
      rating: "incomplete", comment: "Use the World Bank midyear estimate rather than the census count."
    });
    const claim = {
      claimType: "world-bank-ireland-population",
      countryCode: "IRL", indicatorCode: "SP.POP.TOTL",
      year: YEAR, value: VALUE
    };
    const learnedAnswer = "According to the World Bank's Population, total indicator, Ireland's 2022 midyear population was 5,212,836 people.";
    const learned = await firstApp.learnFromFeedback({
      feedbackRef: feedback.knowledgeRef,
      candidateText: JSON.stringify(claim),
      candidateAnswer: learnedAnswer
    });
    assert.equal(learned.status, "promoted");
    assert.equal(learned.evidenceRefs.length, 1);
    assert.equal(calls.length, 1);

    const restartedApp = createBrainOsChatApplication({
      filePath, provider, validateCandidate,
      principalId: "a11-e2e-user", partitionId: "a11-e2e-private"
    });
    const reused = await restartedApp.answer(QUERY);
    assert.equal(reused.result.source, "shared_memory");
    assert.equal(reused.result.output.answer, learnedAnswer);
    assert.equal(reused.result.epistemicStatus, "validated");
    assert.equal(calls.length, 1);
    assert.equal(providerCalls, 1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("A1.1 refuses promotion when the human-readable answer disagrees with the verified structured claim", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-a11-answer-integrity-"));
  const filePath = join(directory, "population.sqlite");
  const { fetchImpl } = fakeFetch();
  const provider = {
    providerId: "a11-integrity-test-provider",
    async generate() {
      return {
        provider: "a11-integrity-test-provider",
        model: "initial-candidate",
        text: "An unverified initial response."
      };
    }
  };
  const validateCandidate = createWorldBankIrelandPopulationValidator({ fetchImpl });
  try {
    const app = createBrainOsChatApplication({
      filePath, provider, validateCandidate,
      principalId: "a11-integrity-user", partitionId: "a11-integrity-private"
    });
    const initial = await app.answer(QUERY);
    const feedback = await app.recordFeedback({
      request: initial.request, result: initial.result,
      rating: "incomplete", comment: "Use the World Bank series."
    });
    const learned = await app.learnFromFeedback({
      feedbackRef: feedback.knowledgeRef,
      candidateText: candidate(VALUE).text,
      candidateAnswer: "Ireland's population was 9 billion."
    });
    assert.equal(learned.status, "hypothesis");
    assert.deepEqual(learned.evidenceRefs, []);
    assert.equal(learned.answer, "Ireland's population was 9 billion.");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
