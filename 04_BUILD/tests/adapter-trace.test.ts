import { describe, expect, it } from "vitest";
import {
  ADAPTER_IDS,
  ADAPTER_ROSTER,
  adapterFor,
  explanationFor,
  normalizeStatus,
  offlineViews,
  providerFor,
  reasonText,
  statusExplanation,
  viewForRow,
} from "../contracts/adapter-trace";
import type { AnalysisAdapters } from "../server/adapters";
import { analyze } from "../server/pipeline";

describe("adapter trace roster", () => {
  it("owns one canonical identity per emitted trace row", () => {
    expect(ADAPTER_IDS).toEqual({
      extraction: "live:hf-extraction",
      extractionFallback: "live:pollinations-extraction",
      wayback: "live:wayback-cdx",
      comparable: "live:marketplace-ask",
      ebay: "live:ebay-browse",
    });
    expect(ADAPTER_ROSTER.map((spec) => spec.id)).toEqual(Object.values(ADAPTER_IDS));
    expect(new Set(ADAPTER_ROSTER.map((spec) => spec.id)).size).toBe(ADAPTER_ROSTER.length);
  });

  it("eliminates the live:extraction drift and recognises both extraction providers", () => {
    expect(ADAPTER_ROSTER.some((spec) => spec.id === "live:extraction")).toBe(false);
    expect(adapterFor("live:extraction")).toBeUndefined();
    expect(adapterFor(ADAPTER_IDS.extraction)?.provider).toBe("Hugging Face Inference");
    expect(adapterFor(ADAPTER_IDS.extractionFallback)?.provider).toBe("Pollinations no-key fallback");
  });

  it("reserves only the ebay boundary", () => {
    expect(ADAPTER_ROSTER.filter((spec) => spec.reserved).map((spec) => spec.id)).toEqual([ADAPTER_IDS.ebay]);
  });
});

describe("provider identity", () => {
  it("names the provider for every canonical identity", () => {
    for (const id of Object.values(ADAPTER_IDS)) {
      expect(providerFor(id)).not.toBe("unrecognised adapter identity");
    }
  });

  it("gives unrecognised identities a generic provider", () => {
    expect(providerFor("live:some-new-adapter")).toBe("unrecognised adapter identity");
  });
});

describe("status rules", () => {
  it("normalizes emitted statuses into one display vocabulary", () => {
    expect(normalizeStatus("ok")).toBe("OK");
    expect(normalizeStatus("UNKNOWN")).toBe("UNKNOWN");
    expect(normalizeStatus("timeout")).toBe("TIMEOUT");
    expect(normalizeStatus("error")).toBe("ERROR");
    expect(normalizeStatus("something else")).toBe("UNKNOWN");
  });

  it("owns one explanation per status", () => {
    expect(statusExplanation("OK")).toContain("returned bytes");
    expect(statusExplanation("UNKNOWN")).toContain("No verifiable data returned");
    expect(statusExplanation("TIMEOUT")).toContain("Time budget exceeded");
    expect(statusExplanation("ERROR")).toContain("Adapter failed");
    expect(statusExplanation("RESERVED")).toContain("credentials not injected");
  });

  it("uses the provider-specific ok line for recognised identities", () => {
    const spec = adapterFor(ADAPTER_IDS.extraction);
    expect(explanationFor(spec, "OK", true)).toBe(spec?.okLine);
    expect(explanationFor(adapterFor(ADAPTER_IDS.ebay), "OK", true)).toBe(statusExplanation("RESERVED"));
  });

  it("uses the offline line only when no live run happened", () => {
    const spec = adapterFor(ADAPTER_IDS.wayback);
    expect(explanationFor(spec, "UNKNOWN", false)).toContain("No live adapter run in offline mode");
    expect(explanationFor(spec, "UNKNOWN", true)).toBe(statusExplanation("UNKNOWN"));
  });

  it("owns the server reason text", () => {
    expect(reasonText("extraction-unavailable")).toBe("extraction adapter returned no verifiable data");
    expect(reasonText("ebay-not-enabled")).toBe("ebay adapter disabled; credentials not injected");
  });
});

describe("trace row seam", () => {
  it("renders a view for every received row, including an unrecognised identity", () => {
    const rows = [
      { adapter: ADAPTER_IDS.extraction, status: "ok", durationMs: 12 },
      { adapter: ADAPTER_IDS.extractionFallback, status: "error", durationMs: 8 },
      { adapter: "live:brand-new-provider", status: "ok", durationMs: 3 },
    ];
    const views = rows.map((row) => viewForRow(row, true));
    expect(views).toHaveLength(rows.length);
    expect(views[0]).toMatchObject({
      identity: ADAPTER_IDS.extraction,
      provider: "Hugging Face Inference",
      status: "OK",
      recognised: true,
    });
    expect(views[1]).toMatchObject({
      identity: ADAPTER_IDS.extractionFallback,
      provider: "Pollinations no-key fallback",
      status: "ERROR",
      recognised: true,
    });
    expect(views[2]).toMatchObject({
      identity: "live:brand-new-provider",
      provider: "unrecognised adapter identity",
      status: "OK",
      recognised: false,
    });
    expect(views[2].explanation).toContain("unrecognised adapter identity");
  });

  it("keeps a reserved identity reserved even when a row reports ok", () => {
    expect(viewForRow({ adapter: ADAPTER_IDS.ebay, status: "ok" }, true).status).toBe("RESERVED");
  });

  it("builds offline views from the canonical roster without a received trace", () => {
    const views = offlineViews();
    expect(views.map((view) => view.identity)).toEqual(ADAPTER_ROSTER.map((spec) => spec.id));
    expect(views.every((view) => view.recognised)).toBe(true);
  });
});

describe("server trace identities", () => {
  it("emits canonical identities in the total-timeout fallback", async () => {
    const throwing: AnalysisAdapters = {
      extract: () => Promise.reject(new Error("boom")),
      wayback: () => Promise.reject(new Error("boom")),
      comparable: () => Promise.reject(new Error("boom")),
      ebay: () => Promise.reject(new Error("boom")),
    };
    const response = await analyze({ rawText: "camera" }, throwing);
    expect(response.trace.map((row) => row.adapter)).toEqual([
      ADAPTER_IDS.extraction,
      ADAPTER_IDS.wayback,
      ADAPTER_IDS.comparable,
    ]);
  });
});
