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
import {
  buildRetrievalUnknown,
  retrieveListingText,
  type RetrievalOutcome,
} from "./adapters/url-retrieval";
import { TOTAL_TIMEOUT_MS } from "./config";
import type { AnalyzeRequest, AnalyzeResponse, TraceRecord } from "./schemas";

export function normalizeText(raw: string): string {
  return raw.normalize("NFC").replace(/\s+/g, " ").trim();
}

export async function analyze(
  input: AnalyzeRequest,
  adapters: AnalysisAdapters = createShellAdapters(),
  retrieve: (sourceUrl: string) => Promise<RetrievalOutcome> = retrieveListingText
): Promise<AnalyzeResponse> {
  let rawText: string = input.rawText ?? "";
  let sourceLabel: string | undefined = input.sourceLabel;
  let retrievalReceipt: Finding | undefined;
  let retrievalTrace: TraceRecord | undefined;
  if (input.sourceUrl !== undefined) {
    const startedAt: number = Date.now();
    const outcome = await retrieve(input.sourceUrl);
    sourceLabel = input.sourceUrl;
    if (outcome.ok) {
      rawText = outcome.text;
    } else {
      rawText = "";
      const unknown = await buildRetrievalUnknown(input.sourceUrl, outcome, startedAt);
      retrievalReceipt = unknown.receipt;
      retrievalTrace = unknown.trace;
    }
  }
  const normalized: string = normalizeText(rawText);
  const ctx: AdapterContext = {
    rawText,
    normalizedText: normalized,
    ...(sourceLabel === undefined ? {} : { sourceLabel }),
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

  const receipts: readonly Finding[] = [
    ...results.map((result) => result.receipt),
    ...(retrievalReceipt === undefined ? [] : [retrievalReceipt]),
  ];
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
  const trace: readonly TraceRecord[] = [
    ...results.map((result) => result.trace),
    ...(retrievalTrace === undefined ? [] : [retrievalTrace]),
  ];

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
