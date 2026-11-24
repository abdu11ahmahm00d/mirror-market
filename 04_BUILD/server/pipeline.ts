import { ADAPTER_IDS } from "../contracts/adapter-trace";
import type { Finding } from "../contracts/evidence";
import type { ListingSnapshot } from "../signals/photo-reuse";
import { ALL_SIGNALS } from "../signals/registry";
import {
  buildUnknown,
  createShellAdapters,
  withTimeout,
  type AdapterContext,
  type AdapterResult,
  type AnalysisAdapters,
} from "./adapters";
import { TOTAL_TIMEOUT_MS } from "./config";
import type { AnalyzeRequest, AnalyzeResponse, TraceRecord } from "./schemas";

export function normalizeText(raw: string): string {
  return raw.normalize("NFC").replace(/\s+/g, " ").trim();
}

export async function analyze(
  input: AnalyzeRequest,
  adapters: AnalysisAdapters = createShellAdapters()
): Promise<AnalyzeResponse> {
  const normalized: string = normalizeText(input.rawText);
  const ctx: AdapterContext = {
    rawText: input.rawText,
    normalizedText: normalized,
    ...(input.sourceLabel === undefined ? {} : { sourceLabel: input.sourceLabel }),
  };

  let results: readonly AdapterResult[];
  try {
    results = await withTimeout(
      Promise.all([adapters.extract(ctx), adapters.wayback(ctx), adapters.comparable(ctx)]),
      TOTAL_TIMEOUT_MS,
      "ingest"
    );
  } catch {
    const now: number = Date.now();
    results = await Promise.all([
      buildUnknown(ADAPTER_IDS.extraction, "extraction-not-wired", now, "timeout"),
      buildUnknown(ADAPTER_IDS.wayback, "wayback-not-wired", now, "timeout"),
      buildUnknown(ADAPTER_IDS.comparable, "comparable-not-wired", now, "timeout"),
    ]);
  }

  const receipts: readonly Finding[] = results.map((result) => result.receipt);
  const accountAgeDays: number | undefined = results.reduce<number | undefined>(
    (found, result) => found ?? result.claims.accountAgeDays,
    undefined
  );
  const snapshot: ListingSnapshot = {
    provenance: `live:shell@${new Date().toISOString()}`,
    listingId: globalThis.crypto.randomUUID(),
    observations: [],
    receipts,
    accountAgeDays,
    listingText: normalized,
  };
  const findings = await Promise.all(ALL_SIGNALS.map((signal) => signal.evaluate(snapshot)));
  const trace: readonly TraceRecord[] = results.map((result) => result.trace);

  return {
    snapshot: {
      ...snapshot,
      observations: snapshot.observations.map((observation) => ({
        imageId: observation.imageId,
        listingIds: [...observation.listingIds],
      })),
      receipts: [...snapshot.receipts],
    },
    findings: [...findings],
    trace: [...trace],
  };
}
