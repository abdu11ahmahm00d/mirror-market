import { afterEach, describe, expect, it, vi } from "vitest";
import { KnowledgeState, sha256Digest } from "../../contracts/evidence";
import { StatusWireSchema } from "../../contracts/evidence-vocabulary";
import {
  ENDPOINTS,
  RETRIEVAL_RESPONSE_BYTE_LIMIT,
  isAllowedOutboundUrl,
  isSafeListingUrl,
} from "../config";
import { AnalyzeRequestSchema } from "../schemas";
import { createShellAdapters } from "../adapters";
import { analyze } from "../pipeline";
import {
  RETRIEVAL_ADAPTER_ID,
  buildRetrievalUnknown,
  retrieveListingText,
  type RetrievalFailure,
} from "../adapters/url-retrieval";

const LISTING_URL = "https://www.gumtree.com/p/camera/123456";
const DARAZ_URL =
  "https://www.daraz.com.bd/products/apple-iphone-15-pro-max-256gb-natural-titanium-i243128128-s1000412342.html";
const KEY = "test-key";

const { getExtractionTokenMock } = vi.hoisted(() => ({
  getExtractionTokenMock: vi.fn(),
}));

vi.mock("../credentials", () => ({
  getExtractionToken: () => getExtractionTokenMock(),
}));

function stubFetch(body: string, status = 200, headers: Readonly<Record<string, string>> = {}) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string): string | null => headers[name.toLowerCase()] ?? null },
    text: async () => body,
  }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("listing source URL validation", () => {
  it("admits public http and https listing sources", () => {
    expect(isSafeListingUrl(LISTING_URL)).toBe(true);
    expect(isSafeListingUrl("http://example.com/listing")).toBe(true);
    expect(isSafeListingUrl("https://[2606:4700:4700::1111]/listing")).toBe(true);
  });

  it("admits four-label alphabetic hostnames as DNS names", () => {
    expect(isSafeListingUrl(DARAZ_URL)).toBe(true);
    expect(isSafeListingUrl("https://a.b.c.example/listing")).toBe(true);
  });

  it("still blocks genuine IPv4 literals in every reserved range", () => {
    const blocked: readonly string[] = [
      "http://0.1.2.3/",
      "http://10.255.255.255/",
      "http://127.255.255.255/",
      "http://169.254.1.1/",
      "http://172.16.0.1/",
      "http://172.31.255.255/",
      "http://192.168.255.255/",
      "http://100.64.0.1/",
      "http://100.127.255.255/",
      "http://192.0.0.1/",
      "http://192.0.0.255/",
      "http://198.18.0.1/",
      "http://198.19.255.255/",
      "http://198.51.100.1/",
      "http://203.0.113.1/",
      "http://224.0.0.1/",
      "http://239.255.255.255/",
      "http://255.255.255.255/",
    ];
    for (const raw of blocked) {
      expect(isSafeListingUrl(raw)).toBe(false);
    }
  });

  it("rejects unsafe, private, credentialed and metadata targets", () => {
    const blocked: readonly string[] = [
      "javascript:confirm(1)",
      "file:///etc/passwd",
      "not-a-url",
      "https://user:pass@example.com/",
      "https://example.com:8443/",
      "http://localhost/",
      "http://app.local/",
      "http://service.internal/",
      "http://127.0.0.1/",
      "http://0.0.0.0/",
      "http://2130706433/",
      "http://10.0.0.1/",
      "http://172.16.0.1/",
      "http://192.168.1.1/",
      "http://100.64.0.1/",
      "http://169.254.169.254/latest/meta-data/",
      "http://metadata.google.internal/",
      "http://198.51.100.1/",
      "http://203.0.113.1/",
      "http://224.0.0.1/",
      "http://[::1]/",
      "http://[fc00::1]/",
      "http://[fe80::1]/",
      "http://[::ffff:127.0.0.1]/",
      `https://example.com/${"a".repeat(3000)}`,
    ];
    for (const raw of blocked) {
      expect(isSafeListingUrl(raw)).toBe(false);
    }
  });

  it("pins the Tavily endpoint to the fixed egress allowlist", () => {
    expect(new URL(ENDPOINTS.tavilyExtract).hostname).toBe("api.tavily.com");
    expect(isAllowedOutboundUrl(ENDPOINTS.tavilyExtract)).toBe(true);
    expect(isAllowedOutboundUrl("https://evil.example.com/extract")).toBe(false);
  });
});

describe("Tavily retrieval adapter", () => {
  it("returns extracted text and sends only the URL and bounded options", async () => {
    const fetchMock = stubFetch(
      JSON.stringify({
        results: [{ url: LISTING_URL, raw_content: "seller account age is 5 days" }],
        failed_results: [],
      })
    );
    const outcome = await retrieveListingText(LISTING_URL, KEY);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) throw new Error("expected retrieved text");
    expect(outcome.text).toBe("seller account age is 5 days");
    expect(outcome.finalUrl).toBe(LISTING_URL);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(ENDPOINTS.tavilyExtract);
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("manual");
    const headers = init.headers as Readonly<Record<string, string>>;
    expect(headers.authorization).toBe(`Bearer ${KEY}`);
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.urls).toEqual([LISTING_URL]);
    expect(body.extract_depth).toBe("basic");
    expect(body.format).toBe("text");
    expect(body.timeout).toBeGreaterThanOrEqual(1);
    expect(String(init.body)).not.toContain(KEY);
  });

  it("files a blocked receipt on a non-2xx response without leaking the key", async () => {
    stubFetch("", 403);
    const outcome = await retrieveListingText(LISTING_URL, KEY);
    expect(outcome).toMatchObject({ ok: false, reason: "retrieval-blocked", status: "error" });
    expect(JSON.stringify(outcome)).toContain("HTTP 403");
    expect(JSON.stringify(outcome)).not.toContain(KEY);
  });

  it("checks failed_results even on an HTTP 200 response", async () => {
    stubFetch(
      JSON.stringify({
        results: [{ url: LISTING_URL, raw_content: "some text" }],
        failed_results: [{ url: LISTING_URL, error: "blocked by source" }],
      })
    );
    const outcome = await retrieveListingText(LISTING_URL, KEY);
    expect(outcome).toMatchObject({ ok: false, reason: "retrieval-blocked" });
  });

  it("files an empty receipt on HTTP 200 with no results", async () => {
    stubFetch(JSON.stringify({ results: [], failed_results: [] }));
    const outcome = await retrieveListingText(LISTING_URL, KEY);
    expect(outcome).toMatchObject({ ok: false, reason: "retrieval-empty", status: "unknown" });
  });

  it("files an empty receipt when raw_content is blank", async () => {
    stubFetch(JSON.stringify({ results: [{ url: LISTING_URL, raw_content: "   " }] }));
    const outcome = await retrieveListingText(LISTING_URL, KEY);
    expect(outcome).toMatchObject({ ok: false, reason: "retrieval-empty", status: "unknown" });
  });

  it("rejects an oversize response before parsing", async () => {
    stubFetch("x".repeat(RETRIEVAL_RESPONSE_BYTE_LIMIT + 1));
    const outcome = await retrieveListingText(LISTING_URL, KEY);
    expect(outcome).toMatchObject({ ok: false, reason: "retrieval-unavailable" });
  });

  it("maps an aborted transport to a timeout receipt", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new DOMException("aborted", "TimeoutError")))
    );
    const outcome = await retrieveListingText(LISTING_URL, KEY);
    expect(outcome).toMatchObject({ ok: false, reason: "retrieval-unavailable", status: "timeout" });
  });

  it("caps and revalidates redirects before any second hop", async () => {
    const fetchMock = stubFetch("", 302, { location: "https://evil.example.com/extract" });
    const outcome = await retrieveListingText(LISTING_URL, KEY);
    expect(outcome).toMatchObject({ ok: false, reason: "retrieval-unavailable" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a result whose final URL is unsafe", async () => {
    stubFetch(JSON.stringify({ results: [{ url: "http://127.0.0.1/", raw_content: "text" }] }));
    const outcome = await retrieveListingText(LISTING_URL, KEY);
    expect(outcome).toMatchObject({ ok: false, reason: "retrieval-blocked" });
  });

  it("does not call out with a missing key", async () => {
    const fetchMock = stubFetch("");
    const outcome = await retrieveListingText(LISTING_URL, undefined);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({ ok: false, reason: "retrieval-unavailable" });
  });
});

describe("retrieval UNKNOWN receipt", () => {
  it("names the source URL, labels the reason and reuses the digest primitive", async () => {
    const failure: RetrievalFailure = {
      ok: false,
      reason: "retrieval-blocked",
      status: "error",
      detail: "HTTP 403",
    };
    const built = await buildRetrievalUnknown(LISTING_URL, failure, Date.now() - 12);
    expect(built.receipt.knowledge).toBe(KnowledgeState.Unknown);
    expect(built.receipt.source.name).toBe(LISTING_URL);
    expect(built.receipt.source.snapshot).toContain("listing source retrieval was blocked");
    expect(built.receipt.source.snapshot).toContain("HTTP 403");
    expect(built.receipt.digest).toBe(
      await sha256Digest(`${LISTING_URL}|${built.receipt.source.snapshot}`)
    );
    expect(built.trace.adapter).toBe(RETRIEVAL_ADAPTER_ID);
    expect(StatusWireSchema.safeParse(built.trace.status).success).toBe(true);
  });
});

describe("request schema", () => {
  it("accepts either primary and keeps strict validation", () => {
    expect(AnalyzeRequestSchema.safeParse({ rawText: "camera" }).success).toBe(true);
    expect(AnalyzeRequestSchema.safeParse({ sourceUrl: LISTING_URL }).success).toBe(true);
    expect(AnalyzeRequestSchema.safeParse({ sourceUrl: "javascript:confirm(1)" }).success).toBe(false);
    expect(AnalyzeRequestSchema.safeParse({ sourceUrl: "http://127.0.0.1/" }).success).toBe(false);
    expect(AnalyzeRequestSchema.safeParse({ rawText: "camera", sourceUrl: LISTING_URL }).success).toBe(
      false
    );
    expect(AnalyzeRequestSchema.safeParse({}).success).toBe(false);
    expect(AnalyzeRequestSchema.safeParse({ rawText: "camera", extra: true }).success).toBe(false);
  });
});

describe("pipeline intake", () => {
  it("feeds retrieved text through the unchanged extraction path", async () => {
    getExtractionTokenMock.mockReturnValue(undefined);
    stubFetch(JSON.stringify({ accountAgeDays: 5 }));
    const retrieve = vi.fn(async () => ({
      ok: true as const,
      text: "seller account age is 5 days",
      finalUrl: LISTING_URL,
    }));
    const response = await analyze({ sourceUrl: LISTING_URL }, createShellAdapters(), retrieve);
    expect(retrieve).toHaveBeenCalledWith(LISTING_URL);
    expect(response.snapshot.listingText).toBe("seller account age is 5 days");
    const extractionReceipt = response.snapshot.receipts.find((receipt) =>
      receipt.source.name.includes("live:pollinations:")
    );
    expect(extractionReceipt?.knowledge).toBe(KnowledgeState.Known);
    expect(response.snapshot.receipts.some((receipt) => receipt.source.name === LISTING_URL)).toBe(
      false
    );
    expect(response.trace).toHaveLength(3);
  });

  it("files the source URL and reason when retrieval is blocked", async () => {
    stubFetch("not json");
    const failure: RetrievalFailure = {
      ok: false,
      reason: "retrieval-empty",
      status: "unknown",
    };
    const response = await analyze(
      { sourceUrl: LISTING_URL },
      createShellAdapters(),
      async () => failure
    );
    const receipt = response.snapshot.receipts.find((entry) => entry.source.name === LISTING_URL);
    expect(receipt?.knowledge).toBe(KnowledgeState.Unknown);
    expect(receipt?.source.snapshot).toContain("listing source returned no extracted text");
    expect(response.trace.some((row) => row.adapter === RETRIEVAL_ADAPTER_ID && row.status === "unknown")).toBe(
      true
    );
  });

  it("keeps raw paste working without any retrieval call", async () => {
    getExtractionTokenMock.mockReturnValue(undefined);
    stubFetch(JSON.stringify({ accountAgeDays: 5 }));
    const retrieve = vi.fn(async (): Promise<RetrievalFailure> => ({
      ok: false,
      reason: "retrieval-unavailable",
      status: "error",
    }));
    const response = await analyze({ rawText: "seller account age is 5 days" }, createShellAdapters(), retrieve);
    expect(retrieve).not.toHaveBeenCalled();
    expect(response.snapshot.listingText).toBe("seller account age is 5 days");
    expect(response.trace).toHaveLength(3);
  });
});
