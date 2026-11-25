import { afterEach, describe, expect, it, vi } from "vitest";
import { KnowledgeState, sha256Digest } from "../../contracts/evidence";
import { ENDPOINTS, isAllowedOutboundUrl } from "../config";
import type { AdapterContext } from "../adapters";
import { createWaybackAdapter } from "../adapters/wayback";

const EXAMPLE_URL = "https://www.example.com";
const DARAZ_URL =
  "https://www.daraz.com.bd/products/apple-iphone-15-pro-max-256gb-natural-titanium-i243128128-s1000412342.html";
const TIMESTAMP = "20261125031122";
const ORIGINAL = "https://example.com/";
const CTX: AdapterContext = { rawText: "camera", normalizedText: "camera" };

function availabilityBody(original: string = ORIGINAL): string {
  return JSON.stringify({
    url: EXAMPLE_URL,
    archived_snapshots: {
      closest: {
        status: "200",
        available: true,
        url: `http://web.archive.org/web/${TIMESTAMP}/${original}`,
        timestamp: TIMESTAMP,
      },
    },
  });
}

function stubFetch(body: string, status = 200) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
  }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("wayback availability endpoint", () => {
  it("is an allowed outbound target distinct from CDX", () => {
    expect(new URL(ENDPOINTS.waybackAvailable).hostname).toBe("archive.org");
    expect(ENDPOINTS.waybackAvailable).toContain("/wayback/available");
    expect(isAllowedOutboundUrl(ENDPOINTS.waybackAvailable)).toBe(true);
    expect(ENDPOINTS.waybackCdx).toContain("/cdx/search/cdx");
  });

  it("returns a KNOWN archived receipt within the adapter budget", async () => {
    const fetchMock = stubFetch(availabilityBody());
    const startedAt = Date.now();
    const result = await createWaybackAdapter(EXAMPLE_URL)(CTX);
    const elapsed = Date.now() - startedAt;

    expect(elapsed).toBeLessThan(8000);
    expect(result.adapter).toBe("live:wayback-cdx");
    expect(result.trace.status).toBe("ok");
    expect(result.receipt.knowledge).toBe(KnowledgeState.Known);
    expect(result.receipt.claim).toContain("ARCHIVED — NOT CURRENT");
    expect(result.receipt.claim).toContain(TIMESTAMP);
    expect(result.receipt.source.name).toBe(
      `https://web.archive.org/web/${TIMESTAMP}/${ORIGINAL}`
    );
    expect(result.receipt.source.snapshot).toContain(TIMESTAMP);
    expect(result.receipt.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(result.receipt.digest).toBe(await sha256Digest(result.receipt.source.snapshot));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("https://archive.org/wayback/available?url=");
    expect(url).not.toContain("/cdx/");
    expect(new URL(url).searchParams.get("url")).toBe(new URL(EXAMPLE_URL).toString());
  });

  it("uses a closest.original field when the payload carries one", async () => {
    stubFetch(
      JSON.stringify({
        url: DARAZ_URL,
        archived_snapshots: {
          closest: {
            status: "200",
            available: true,
            timestamp: TIMESTAMP,
            original: DARAZ_URL,
            url: `https://web.archive.org/web/${TIMESTAMP}/${DARAZ_URL}`,
          },
        },
      })
    );
    const result = await createWaybackAdapter(DARAZ_URL)(CTX);
    expect(result.receipt.knowledge).toBe(KnowledgeState.Known);
    expect(result.receipt.source.name).toBe(`https://web.archive.org/web/${TIMESTAMP}/${DARAZ_URL}`);
    expect(result.receipt.claim).toContain("ARCHIVED — NOT CURRENT");
  });

  it("returns an honest UNKNOWN when no snapshot is archived", async () => {
    stubFetch(JSON.stringify({ url: EXAMPLE_URL, archived_snapshots: {} }));
    const result = await createWaybackAdapter(EXAMPLE_URL)(CTX);
    expect(result.receipt.knowledge).toBe(KnowledgeState.Unknown);
    expect(result.trace.status).toBe("unknown");
    expect(result.receipt.source.name).toBe("live:wayback-cdx");
    expect(result.receipt.digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it("returns UNKNOWN when the closest snapshot is unavailable", async () => {
    const body = JSON.stringify({
      url: EXAMPLE_URL,
      archived_snapshots: {
        closest: { status: "200", available: false, timestamp: TIMESTAMP, url: ORIGINAL },
      },
    });
    stubFetch(body);
    const result = await createWaybackAdapter(EXAMPLE_URL)(CTX);
    expect(result.receipt.knowledge).toBe(KnowledgeState.Unknown);
    expect(result.trace.status).toBe("unknown");
  });

  it("returns UNKNOWN when the closest snapshot has a non-200 status", async () => {
    const body = JSON.stringify({
      url: EXAMPLE_URL,
      archived_snapshots: {
        closest: {
          status: "404",
          available: true,
          timestamp: TIMESTAMP,
          url: `http://web.archive.org/web/${TIMESTAMP}/${ORIGINAL}`,
        },
      },
    });
    stubFetch(body);
    const result = await createWaybackAdapter(EXAMPLE_URL)(CTX);
    expect(result.receipt.knowledge).toBe(KnowledgeState.Unknown);
    expect(result.trace.status).toBe("unknown");
  });

  it("returns UNKNOWN on a non-2xx availability response", async () => {
    stubFetch("", 503);
    const result = await createWaybackAdapter(EXAMPLE_URL)(CTX);
    expect(result.receipt.knowledge).toBe(KnowledgeState.Unknown);
    expect(result.trace.status).toBe("error");
  });

  it("returns UNKNOWN on a malformed availability payload", async () => {
    stubFetch("not json");
    const result = await createWaybackAdapter(EXAMPLE_URL)(CTX);
    expect(result.receipt.knowledge).toBe(KnowledgeState.Unknown);
    expect(result.trace.status).toBe("error");
  });

  it("returns UNKNOWN on an oversize availability response", async () => {
    stubFetch(JSON.stringify({ blob: "x".repeat(262144 + 1) }));
    const result = await createWaybackAdapter(EXAMPLE_URL)(CTX);
    expect(result.receipt.knowledge).toBe(KnowledgeState.Unknown);
    expect(result.trace.status).toBe("error");
  });

  it("returns UNKNOWN when the availability request aborts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new DOMException("aborted", "TimeoutError")))
    );
    const result = await createWaybackAdapter(EXAMPLE_URL)(CTX);
    expect(result.receipt.knowledge).toBe(KnowledgeState.Unknown);
    expect(result.trace.status).toBe("error");
  });
});

describe("live wayback availability lookup", () => {
  it("resolves a real archived snapshot without hitting the 8s budget", async () => {
    const startedAt = Date.now();
    const result = await createWaybackAdapter(EXAMPLE_URL)(CTX);
    const elapsed = Date.now() - startedAt;

    expect(elapsed).toBeLessThan(8000);
    expect(result.receipt.digest).toMatch(/^[0-9a-f]{64}$/);
    if (result.receipt.knowledge === KnowledgeState.Known) {
      expect(result.receipt.source.name).toMatch(/^https:\/\/web\.archive\.org\/web\/\d{14}\//);
      expect(result.receipt.claim).toContain("ARCHIVED — NOT CURRENT");
    }
  });
});
