import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBrainOsChatApplication } from "../brain-os/learning/chat-application.mjs";
import { createBraveWebSearchProvider, createSafeHttpPageFetcher, createWebResearchCapability } from "../brain-os/learning/web-research-capability.mjs";

const apiKey = process.env.BRAIN_OS_BRAVE_SEARCH_API_KEY;
if (!apiKey) {
  console.error("Set BRAIN_OS_BRAVE_SEARCH_API_KEY to run live web research. No search was attempted.");
  process.exitCode = 2;
} else {
  const query = process.env.BRAIN_OS_RESEARCH_QUERY ??
    "Ireland 2022 population census official CSO World Bank population estimate";
  const directory = await mkdtemp(join(tmpdir(), "brain-os-a13-"));
  const filePath = join(directory, "a13-web-research.sqlite");
  try {
    const webResearch = createWebResearchCapability({
      searchProvider: createBraveWebSearchProvider({ apiKey }),
      pageFetcher: createSafeHttpPageFetcher({ maxBytes: 40_000, maxRedirects: 3 }),
      maxResults: 5,
      maxPages: 3
    });
    const app = createBrainOsChatApplication({
      filePath,
      applicationId: "web-research",
      principalId: "a13-demo-user",
      partitionId: "a13-demo-private",
      nativeCapabilities: { "research-web": webResearch }
    });
    const execution = await app.research(query);
    console.log("[A1.3 ACTUAL BRAIN-OS LIVE WEB RESEARCH RUN]");
    console.log(JSON.stringify({
      request: execution.request,
      result: execution.result,
      trace: execution.trace,
      note: "Search and retrieved pages are untrusted candidates. This demo does not validate or promote facts."
    }, null, 2));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
