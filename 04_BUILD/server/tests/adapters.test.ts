import { afterEach, describe, expect, it, vi } from "vitest";
import { KnowledgeState, sha256Digest } from "../../contracts/evidence";
import {
  ENDPOINTS,
  isAllowedOutboundUrl,
} from "../config";
import { buildUnknown, type AdapterContext, type AdapterResult, type AnalysisAdapters } from "../adapters";
import { analyze } from "../pipeline";
import { createWaybackAdapter } from "../adapters/wayback";
import { createComparableAdapter } from "../adapters/comparables";
import { createEbayAdapter } from "../adapters/ebay";

const CDX_BODY = JSON.stringify([
  ["urlkey", "timestamp", "original", "mimetype", "statuscode", "digest", "length"],
  ["com,fakestoreapi)/", "20200929205819", "https://fakestoreapi.com/", "text/html", "200", "IKQVHLCINHUQJMQTXHX3QHX5QHGD5SAN", "2997"],
  ["com,fakestoreapi)/", "20201028002302", "https://fakestoreapi.com/", "text/html", "200", "ABCDEF234567ABCDEFGHIJKLMNOPQRST", "2500"],
]);

const FEED_BODY = JSON.stringify([
  { id: 1, title: "Fjallraven Backpack", price: 109.95 },
  { id: 2, title: "Casual Shirt", price: 22.3 },
  { id: 3, title: "Silver Watch", price: 15 },
]);

const CTX: AdapterContext = { rawText: "camera", normalizedText: "camera" };

function mockFetch(body: string, status = 200): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: status >= 200 && status < 300, status, text: async () => body }))
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("adapter host pin", () => {
  it("pins a reachable no-key marketplace host and keeps wayback allowed", () => {
    expect(new URL(ENDPOINTS.marketplaceSearch).hostname).toBe("fakestoreapi.com");
    expect(isAllowedOutboundUrl(ENDPOINTS.marketplaceSearch)).toBe(true);
    expect(isAllowedOutboundUrl(ENDPOINTS.waybackCdx)).toBe(true);
    expect(isAllowedOutboundUrl("https://api.mercadolibre.com/sites/MLA/search?q=camera")).toBe(false);
  });
});

describe("wayback adapter", () => {
  it("returns archived snapshots with source URL, timestamp and digest", async () => {
    mockFetch(CDX_BODY);
    const result = await createWaybackAdapter()(CTX);
    expect(result.adapter).toBe("live:wayback-cdx");
    expect(result.trace.status).toBe("ok");
    expect(result.receipt.knowledge).toBe(KnowledgeState.Known);
    expect(result.receipt.claim).toContain("ARCHIVED — NOT CURRENT");
    expect(result.receipt.claim).toContain("20200929205819");
    expect(result.receipt.source.name).toMatch(/^https:\/\/web\.archive\.org\/web\/\d{14}\//);
    expect(result.receipt.source.snapshot).toContain("20200929205819");
    expect(result.receipt.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(result.receipt.digest).toBe(await sha256Digest(result.receipt.source.snapshot));
  });

  it("degrades to an UNKNOWN receipt when the feed fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    const result = await createWaybackAdapter()(CTX);
    expect(result.receipt.knowledge).toBe(KnowledgeState.Unknown);
    expect(result.receipt.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(result.trace.status).toBe("error");
  });

  it("degrades to UNKNOWN on an empty cdx table", async () => {
    mockFetch(JSON.stringify([["urlkey", "timestamp"]]));
    const result = await createWaybackAdapter()(CTX);
    expect(result.receipt.knowledge).toBe(KnowledgeState.Unknown);
    expect(result.trace.status).toBe("unknown");
  });
});

describe("comparable adapter", () => {
  it("labels each current ask and carries source URL and digest", async () => {
    mockFetch(FEED_BODY);
    const result = await createComparableAdapter()(CTX);
    expect(result.adapter).toBe("live:marketplace-ask");
    expect(result.trace.status).toBe("ok");
    expect(result.receipt.knowledge).toBe(KnowledgeState.Known);
    expect(result.receipt.claim).toContain("CURRENT ASK — NOT A SOLD PRICE");
    expect(result.receipt.claim).toContain("ask=109.95");
    expect(result.receipt.claim.match(/digest=[0-9a-f]{64}/g)).toHaveLength(3);
    expect(result.receipt.source.name).toBe("https://fakestoreapi.com/products?limit=3");
    expect(isAllowedOutboundUrl(result.receipt.source.name)).toBe(true);
    expect(result.receipt.digest).toBe(await sha256Digest(result.receipt.source.snapshot));
    expect(result.receipt).not.toHaveProperty("sold");
    expect(result.receipt).not.toHaveProperty("fmv");
  });

  it("degrades to UNKNOWN on malformed feed data", async () => {
    mockFetch("{not json");
    const result = await createComparableAdapter()(CTX);
    expect(result.receipt.knowledge).toBe(KnowledgeState.Unknown);
    expect(result.receipt.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(result.trace.status).toBe("error");
  });

  it("degrades to UNKNOWN on an empty feed", async () => {
    mockFetch("[]");
    const result = await createComparableAdapter()(CTX);
    expect(result.receipt.knowledge).toBe(KnowledgeState.Unknown);
    expect(result.trace.status).toBe("unknown");
  });
});

describe("ebay boundary", () => {
  it("is disabled by default and emits no outbound call", async () => {
    const fetchSpy = vi.fn(async () => Promise.reject(new Error("must not fetch")));
    vi.stubGlobal("fetch", fetchSpy);
    const adapter: (ctx: AdapterContext) => Promise<AdapterResult> = createEbayAdapter();
    const result = await adapter(CTX);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.adapter).toBe("live:ebay-browse");
    expect(result.receipt.knowledge).toBe(KnowledgeState.Unknown);
    expect(result.trace.status).toBe("unknown");
  });

  it("keeps an injected fetcher inert until credentials are enabled", async () => {
    const injected = vi.fn(async () => buildUnknown("injected", "ebay-not-enabled", Date.now()));
    const result = await createEbayAdapter(injected)(CTX);
    expect(injected).not.toHaveBeenCalled();
    expect(result.receipt.knowledge).toBe(KnowledgeState.Unknown);
  });
});

describe("ingest degradation", () => {
  it("returns UNKNOWN receipts when every adapter throws", async () => {
    const throwing = async (): Promise<AdapterResult> => Promise.reject(new Error("boom"));
    const adapters: AnalysisAdapters = {
      extract: throwing,
      wayback: throwing,
      comparable: throwing,
      ebay: throwing,
    };
    const response = await analyze({ rawText: "camera" }, adapters);
    expect(response.snapshot.receipts).toHaveLength(3);
    expect(response.snapshot.receipts.every((receipt) => receipt.knowledge === KnowledgeState.Unknown)).toBe(true);
    expect(response.trace).toHaveLength(3);
  });
});

describe("live adapters", () => {
  it("performs real calls and returns well-formed receipts", async () => {
    const wayback = await createWaybackAdapter()(CTX);
    const comparable = await createComparableAdapter()(CTX);
    for (const result of [wayback, comparable]) {
      expect(result.receipt.digest).toMatch(/^[0-9a-f]{64}$/);
      expect(result.receipt.source.snapshot.length).toBeGreaterThan(0);
    }
    if (wayback.receipt.knowledge === KnowledgeState.Known) {
      expect(wayback.receipt.source.name).toMatch(/^https:\/\/web\.archive\.org\/web\//);
    }
    if (comparable.receipt.knowledge === KnowledgeState.Known) {
      expect(comparable.receipt.claim).toContain("CURRENT ASK — NOT A SOLD PRICE");
    }
  }, 60000);
});
