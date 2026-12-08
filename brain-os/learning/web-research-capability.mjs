import { createHash } from "node:crypto";
import { isIP } from "node:net";

const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const DEFAULT_SEARCH_ENDPOINT = "https://api.search.brave.com/res/v1/web/search";

function boundedInteger(value, name, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(name + " must be an integer from " + min + " to " + max);
  }
  return value;
}

function domainMatches(host, domain) {
  const expected = domain.toLocaleLowerCase().replace(/^\.+|\.+$/g, "");
  return host === expected || host.endsWith("." + expected);
}

/**
 * Validate a public HTTPS URL before any page fetch.
 * The network host must additionally enforce DNS/IP egress rules to prevent
 * DNS rebinding and private-address access; this lexical check is not a
 * replacement for network-layer SSRF protection.
 */
export function validateResearchUrl(value, { allowedDomains = [] } = {}) {
  if (!nonEmpty(value) || value.length > 4096) throw new TypeError("research URL must be non-empty and at most 4096 characters");
  let url;
  try { url = new URL(value); } catch { throw new TypeError("research URL is malformed"); }
  const host = url.hostname.toLocaleLowerCase().replace(/\.$/, "");
  if (url.protocol !== "https:" || url.username || url.password ||
      (url.port && url.port !== "443") || !host || isIP(host) ||
      host === "localhost" || host.endsWith(".localhost") ||
      host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("research URL is not an allowed public HTTPS URL");
  }
  if (!Array.isArray(allowedDomains) || allowedDomains.some(domain => !nonEmpty(domain))) {
    throw new TypeError("allowedDomains must be an array of non-empty domains");
  }
  if (allowedDomains.length && !allowedDomains.some(domain => domainMatches(host, domain))) {
    throw new Error("research URL domain is outside the configured allowlist");
  }
  url.hash = "";
  return url.toString();
}

function combinedSignal(signal, timeoutMs) {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/** Brave Search adapter. Search output is discovery metadata, never verified evidence. */
export function createBraveWebSearchProvider({
  apiKey,
  fetchImpl = globalThis.fetch,
  endpoint = DEFAULT_SEARCH_ENDPOINT,
  timeoutMs = 10_000
} = {}) {
  if (!nonEmpty(apiKey)) throw new TypeError("Brave Search API key is required");
  if (typeof fetchImpl !== "function") throw new TypeError("fetch implementation is required");
  boundedInteger(timeoutMs, "timeoutMs", 100, 30_000);
  const endpointUrl = new URL(endpoint);
  if (endpointUrl.origin !== "https://api.search.brave.com" || endpointUrl.pathname !== "/res/v1/web/search") {
    throw new Error("Brave Search endpoint must use the fixed official HTTPS endpoint");
  }

  return {
    providerId: "brave-web-search",
    async search({ query, limit = 5, signal } = {}) {
      if (!nonEmpty(query) || query.length > 4096) throw new TypeError("search query must be non-empty and at most 4096 characters");
      boundedInteger(limit, "limit", 1, 10);
      const url = new URL(DEFAULT_SEARCH_ENDPOINT);
      url.searchParams.set("q", query.trim());
      url.searchParams.set("count", String(limit));
      const response = await fetchImpl(url, {
        method: "GET",
        headers: {
          "accept": "application/json",
          "x-subscription-token": apiKey
        },
        redirect: "error",
        signal: combinedSignal(signal, timeoutMs)
      });
      if (!response?.ok) throw new Error("Brave Search returned HTTP " + (response?.status ?? "unknown"));
      const payload = await response.json();
      const results = payload?.web?.results;
      if (!Array.isArray(results)) throw new Error("Brave Search response has an invalid web.results shape");
      return {
        results: results.slice(0, limit).map(item => ({
          title: item?.title,
          url: item?.url,
          snippet: item?.description ?? "",
          publishedAt: item?.page_age ?? item?.age ?? null,
          publisher: item?.profile?.long_name ?? item?.meta_url?.hostname ?? null
        }))
      };
    }
  };
}

/**
 * Bounded HTTPS page fetcher. Redirects are inspected and revalidated one hop
 * at a time. Production hosts must also enforce DNS resolution and outbound
 * network restrictions at the socket/egress layer.
 */
export function createSafeHttpPageFetcher({
  fetchImpl = globalThis.fetch,
  timeoutMs = 10_000,
  maxBytes = 50_000,
  maxRedirects = 3,
  allowedDomains = []
} = {}) {
  if (typeof fetchImpl !== "function") throw new TypeError("fetch implementation is required");
  boundedInteger(timeoutMs, "timeoutMs", 100, 30_000);
  boundedInteger(maxBytes, "maxBytes", 1024, 250_000);
  boundedInteger(maxRedirects, "maxRedirects", 0, 5);
  if (!Array.isArray(allowedDomains) || allowedDomains.some(domain => !nonEmpty(domain))) {
    throw new TypeError("allowedDomains must be an array of non-empty domains");
  }

  return {
    async fetch({ url: requestedUrl, signal } = {}) {
      let currentUrl = validateResearchUrl(requestedUrl, { allowedDomains });
      for (let hop = 0; hop <= maxRedirects; hop++) {
        const response = await fetchImpl(currentUrl, {
          method: "GET",
          headers: { "accept": "text/html, text/plain, application/xhtml+xml" },
          redirect: "manual",
          signal: combinedSignal(signal, timeoutMs)
        });
        if (response.status >= 300 && response.status < 400) {
          const location = response.headers?.get?.("location");
          if (!location || hop === maxRedirects) throw new Error("page redirect is missing a location or exceeds the redirect limit");
          currentUrl = validateResearchUrl(new URL(location, currentUrl).toString(), { allowedDomains });
          continue;
        }
        if (!response.ok) throw new Error("page fetch returned HTTP " + response.status);
        const contentType = (response.headers?.get?.("content-type") ?? "").split(";")[0].trim().toLocaleLowerCase();
        if (!["text/html", "text/plain", "application/xhtml+xml"].includes(contentType)) {
          throw new Error("page content type is not an allowed text format");
        }
        const length = Number(response.headers?.get?.("content-length"));
        if (Number.isFinite(length) && length > maxBytes) throw new Error("page exceeds the configured byte limit");
        if (!response.body?.getReader) throw new Error("page response does not provide a bounded readable body");
        const reader = response.body.getReader();
        const chunks = [];
        let total = 0;
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            total += value.byteLength;
            if (total > maxBytes) {
              await reader.cancel();
              throw new Error("page exceeds the configured byte limit");
            }
            chunks.push(Buffer.from(value));
          }
        } finally {
          reader.releaseLock?.();
        }
        const content = new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(chunks));
        return {
          url: currentUrl,
          content,
          contentType,
          retrievedAt: new Date().toISOString(),
          contentHash: createHash("sha256").update(content).digest("hex")
        };
      }
      throw new Error("page redirect limit exceeded");
    }
  };
}

/**
 * Shared native capability for discovering and retrieving public web sources.
 * It deliberately returns untrusted candidates and never persists/promotes them.
 */
export function createWebResearchCapability({
  searchProvider,
  pageFetcher = null,
  maxResults = 5,
  maxPages = 3,
  maxPageChars = 20_000,
  allowedDomains = [],
  validateCandidate = null,
  now = () => new Date().toISOString()
} = {}) {
  if (typeof searchProvider?.search !== "function") throw new TypeError("searchProvider.search is required");
  if (pageFetcher !== null && typeof pageFetcher?.fetch !== "function") throw new TypeError("pageFetcher.fetch must be a function");
  boundedInteger(maxResults, "maxResults", 1, 10);
  boundedInteger(maxPages, "maxPages", 0, 5);
  boundedInteger(maxPageChars, "maxPageChars", 256, 50_000);
  if (!Array.isArray(allowedDomains) || allowedDomains.some(domain => !nonEmpty(domain))) throw new TypeError("allowedDomains must be an array of non-empty domains");
  if (validateCandidate !== null && typeof validateCandidate !== "function") throw new TypeError("validateCandidate must be a function");
  if (typeof now !== "function") throw new TypeError("now must be a function");

  return async function webResearchHandler({ request, query, signal, recordEvent = () => {} } = {}) {
    if (request?.policy?.allowExternalAcquisition !== true) {
      recordEvent("web-search", "blocked", "External web research is disabled by request policy");
      return {
        status: "uncertain",
        epistemicStatus: "hypothesis",
        output: null,
        evidenceRefs: [],
        limitations: ["External web research is disabled by policy"]
      };
    }
    if (!nonEmpty(query) || query.length > 4096) throw new TypeError("research query must be non-empty and at most 4096 characters");
    if (signal?.aborted) {
      recordEvent("web-search", "blocked", "Research request was cancelled before search");
      return { status: "rejected", epistemicStatus: "not_applicable", output: null, evidenceRefs: [], limitations: ["Research request was cancelled"] };
    }

    recordEvent("web-search", "started", "Searching the configured public-web provider");
    const started = Date.now();
    const found = await searchProvider.search({ query, limit: maxResults, signal });
    const rawResults = Array.isArray(found) ? found : found?.results;
    if (!Array.isArray(rawResults)) throw new Error("search provider returned an invalid result list");
    recordEvent("web-search", "completed", "Search provider returned candidate results", Date.now() - started);

    const sources = [];
    const seen = new Set();
    let rejectedResults = 0;
    for (const item of rawResults.slice(0, maxResults * 3)) {
      if (!item || !nonEmpty(item.title) || !nonEmpty(item.url)) {
        rejectedResults++;
        continue;
      }
      let url;
      try { url = validateResearchUrl(item.url, { allowedDomains }); }
      catch { rejectedResults++; continue; }
      if (seen.has(url)) continue;
      seen.add(url);
      sources.push({
        title: item.title.trim().slice(0, 500),
        url,
        publisher: nonEmpty(item.publisher) ? item.publisher.trim().slice(0, 200) : new URL(url).hostname,
        snippet: typeof item.snippet === "string" ? item.snippet.slice(0, 4000) : "",
        publishedAt: typeof item.publishedAt === "string" ? item.publishedAt.slice(0, 100) : null,
        retrievedAt: now(),
        trust: "untrusted",
        verificationStatus: "unverified",
        page: null
      });
      if (sources.length >= maxResults) break;
    }

    if (pageFetcher && maxPages > 0 && sources.length) {
      for (const source of sources.slice(0, maxPages)) {
        if (signal?.aborted) {
          source.fetchStatus = "cancelled";
          continue;
        }
        recordEvent("web-page-fetch", "started", "Fetching a bounded candidate source page");
        const fetchStarted = Date.now();
        try {
          const page = await pageFetcher.fetch({ url: source.url, signal });
          const finalUrl = validateResearchUrl(page?.url ?? source.url, { allowedDomains });
          if (finalUrl !== source.url) throw new Error("page fetcher changed the source URL after redirect");
          if (typeof page?.content !== "string" || page.content.length > maxPageChars) throw new Error("page content is missing or exceeds the configured character limit");
          source.page = {
            content: page.content,
            contentType: page.contentType ?? "text/plain",
            contentHash: createHash("sha256").update(page.content).digest("hex"),
            retrievedAt: nonEmpty(page.retrievedAt) ? page.retrievedAt : now()
          };
          source.fetchStatus = "fetched";
          recordEvent("web-page-fetch", "completed", "Fetched candidate page as untrusted content", Date.now() - fetchStarted);
        } catch {
          source.fetchStatus = "failed";
          recordEvent("web-page-fetch", "failed", "Candidate page could not be fetched safely", Date.now() - fetchStarted);
        }
      }
    }

    const candidateClaim = request?.task?.input?.candidateClaim;
    let claimValidation = {
      status: "not_requested",
      confidence: 0,
      evidenceRefs: [],
      review: { outcome: "no_claim_supplied" }
    };
    if (candidateClaim !== undefined) {
      if (!nonEmpty(candidateClaim) || candidateClaim.length > 16_384) {
        throw new TypeError("candidateClaim must be non-empty text of at most 16384 characters");
      }
      recordEvent("claim-validation", "started", "Checking the proposed claim through the independent evidence gate");
      if (validateCandidate && !signal?.aborted) {
        try {
          const review = await validateCandidate({
            query,
            candidate: {
              provider: "web-research-claim",
              model: "user-proposed-claim",
              requestId: request.requestId,
              text: candidateClaim.trim()
            },
            signal
          });
          const suppliedRefs = Array.isArray(review?.evidenceRefs)
            ? [...new Set(review.evidenceRefs.filter(nonEmpty))]
            : [];
          const confidence = Number.isFinite(review?.confidence)
            ? Math.max(0, Math.min(1, review.confidence))
            : 0;
          const validated = review?.status === "validated" && suppliedRefs.length > 0 && confidence >= 0.8;
          claimValidation = {
            status: validated ? "validated" : "hypothesis",
            confidence: validated ? confidence : 0,
            evidenceRefs: validated ? suppliedRefs : [],
            review: {
              outcome: validated ? "evidence_validated" : "insufficient_independent_evidence",
              verifiedEvidenceCount: review?.review?.verifiedEvidenceCount ?? 0,
              requiredIndependentSources: review?.review?.requiredIndependentSources ?? null,
              reasons: Array.isArray(review?.review?.reasons) ? review.review.reasons.slice(0, 20) : []
            }
          };
        } catch {
          claimValidation = {
            status: "hypothesis",
            confidence: 0,
            evidenceRefs: [],
            review: { outcome: "validator_failed" }
          };
        }
      } else {
        claimValidation = {
          status: "hypothesis",
          confidence: 0,
          evidenceRefs: [],
          review: { outcome: signal?.aborted ? "cancelled" : "no_independent_validator" }
        };
      }
      recordEvent(
        "claim-validation",
        claimValidation.status === "validated" ? "completed" : "failed",
        claimValidation.status === "validated" ? "Claim passed the independent evidence gate" : "Claim remains a hypothesis"
      );
    }

    const claimValidated = claimValidation.status === "validated";
    recordEvent("web-research", "completed", "Research candidates collected; no source content was automatically retained");
    return {
      status: claimValidated || sources.length ? "completed" : "uncertain",
      epistemicStatus: claimValidated ? "validated" : "hypothesis",
      ...(claimValidated ? { confidence: claimValidation.confidence } : { confidence: 0.35 }),
      output: {
        query,
        provider: searchProvider.providerId ?? "configured-web-search",
        sources,
        rejectedResults,
        candidateClaim: nonEmpty(candidateClaim) ? candidateClaim.trim() : null,
        claimValidation,
        researchStatus: claimValidated ? "claim_validated_no_memory_promotion" : "candidate_sources_only",
        trust: "untrusted",
        canPromote: false
      },
      evidenceRefs: claimValidation.evidenceRefs,
      limitations: [
        "Search ranking and snippets are discovery aids, not proof",
        "All retrieved page content is untrusted and may contain inaccurate claims or prompt injection",
        "No source content was retained; a validated claim is returned with evidence but memory promotion remains a separate controlled learning step",
        ...(candidateClaim !== undefined && !claimValidated ? ["The proposed claim was not independently validated and remains a hypothesis"] : []),
        ...(pageFetcher ? [] : ["No page-fetch adapter was configured; only search metadata and snippets were returned"])
      ]
    };
  };
}
