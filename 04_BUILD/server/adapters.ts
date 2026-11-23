import { ConfidenceLevel, KnowledgeState, sha256Digest, type Finding } from "../contracts/evidence";
import { ADAPTER_TIMEOUT_MS } from "./config";
import { hasExtractionCredential } from "./credentials";
import type { TraceRecord } from "./schemas";

export type UnknownReason =
  | "extraction-not-wired"
  | "extraction-credential-missing"
  | "wayback-not-wired"
  | "comparable-not-wired";

const REASON_TEXT: Readonly<Record<UnknownReason, string>> = {
  "extraction-not-wired": "extraction adapter not yet wired",
  "extraction-credential-missing": "extraction credential unavailable",
  "wayback-not-wired": "wayback adapter not yet wired",
  "comparable-not-wired": "comparable adapter not yet wired",
};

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
  const text: string = REASON_TEXT[reason];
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
  fallback: UnknownReason
): Promise<AdapterResult> {
  const startedAt: number = Date.now();
  try {
    return await withTimeout(work(ctx), ADAPTER_TIMEOUT_MS, adapter);
  } catch (error) {
    const status = error instanceof TimeoutError ? "timeout" : "error";
    return buildUnknown(adapter, fallback, startedAt, status);
  }
}

export function createShellAdapters(): AnalysisAdapters {
  return {
    extract: (ctx) =>
      runAdapter(
        "live:hf-extraction",
        () =>
          buildUnknown(
            "live:hf-extraction",
            hasExtractionCredential() ? "extraction-not-wired" : "extraction-credential-missing",
            Date.now()
          ),
        ctx,
        "extraction-not-wired"
      ),
    wayback: (ctx) =>
      runAdapter(
        "live:wayback-cdx",
        () => buildUnknown("live:wayback-cdx", "wayback-not-wired", Date.now()),
        ctx,
        "wayback-not-wired"
      ),
    comparable: (ctx) =>
      runAdapter(
        "live:marketplace-ask",
        () => buildUnknown("live:marketplace-ask", "comparable-not-wired", Date.now()),
        ctx,
        "comparable-not-wired"
      ),
  };
}
