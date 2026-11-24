import { ADAPTER_IDS, reasonText, type UnknownReason } from "../contracts/adapter-trace";
import { ConfidenceLevel, KnowledgeState, sha256Digest, type Finding } from "../contracts/evidence";
import { ADAPTER_TIMEOUT_MS, EXTRACTION_TIMEOUT_MS } from "./config";
import type { TraceRecord } from "./schemas";
import { createWaybackAdapter } from "./adapters/wayback";
import { createComparableAdapter } from "./adapters/comparables";
import { createEbayAdapter } from "./adapters/ebay";
import { extractClaims } from "./adapters/extraction";

export type { UnknownReason };

export interface ClaimCandidates {
  readonly accountAgeDays?: number;
  readonly pressurePhrases?: readonly string[];
}

export interface AdapterContext {
  readonly rawText: string;
  readonly normalizedText: string;
  readonly sourceLabel?: string;
}

export interface AdapterResult {
  readonly adapter: string;
  readonly receipt: Finding;
  readonly trace: TraceRecord;
  readonly claims: ClaimCandidates;
}

export interface AnalysisAdapters {
  readonly extract: (ctx: AdapterContext) => Promise<AdapterResult>;
  readonly wayback: (ctx: AdapterContext) => Promise<AdapterResult>;
  readonly comparable: (ctx: AdapterContext) => Promise<AdapterResult>;
  readonly ebay: (ctx: AdapterContext) => Promise<AdapterResult>;
}

export class TimeoutError extends Error {
  constructor(label: string) {
    super(`${label} timeout`);
    this.name = "TimeoutError";
  }
}

export async function withTimeout<T>(work: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(label)), ms);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export async function buildUnknown(
  adapter: string,
  reason: UnknownReason,
  startedAt: number,
  status: "unknown" | "timeout" | "error" = "unknown"
): Promise<AdapterResult> {
  const text: string = reasonText(reason);
  const receipt: Finding = {
    claim: `unknown: ${adapter} evidence unavailable`,
    source: { name: adapter, snapshot: text },
    digest: await sha256Digest(`${adapter}|${text}`),
    confidence: {
      level: ConfidenceLevel.SingleSource,
      basis: "adapter produced no verifiable data",
    },
    knowledge: KnowledgeState.Unknown,
  };
  return {
    adapter,
    receipt,
    claims: {},
    trace: { adapter, status, durationMs: Math.max(0, Date.now() - startedAt) },
  };
}

async function runAdapter(
  adapter: string,
  work: (ctx: AdapterContext) => Promise<AdapterResult>,
  ctx: AdapterContext,
  fallback: UnknownReason,
  timeoutMs: number = ADAPTER_TIMEOUT_MS
): Promise<AdapterResult> {
  const startedAt: number = Date.now();
  try {
    return await withTimeout(work(ctx), timeoutMs, adapter);
  } catch (error) {
    const status = error instanceof TimeoutError ? "timeout" : "error";
    return buildUnknown(adapter, fallback, startedAt, status);
  }
}

export function createShellAdapters(): AnalysisAdapters {
  return {
    extract: (ctx) =>
      runAdapter(ADAPTER_IDS.extraction, extractClaims, ctx, "extraction-unavailable", EXTRACTION_TIMEOUT_MS),
    wayback: (ctx) =>
      runAdapter(ADAPTER_IDS.wayback, createWaybackAdapter(), ctx, "wayback-unavailable"),
    comparable: (ctx) =>
      runAdapter(ADAPTER_IDS.comparable, createComparableAdapter(), ctx, "comparable-unavailable"),
    ebay: (ctx) => runAdapter(ADAPTER_IDS.ebay, createEbayAdapter(), ctx, "ebay-not-enabled"),
  };
}
