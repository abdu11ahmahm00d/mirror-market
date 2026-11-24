import { z } from "zod";
import { reasonText } from "../../contracts/adapter-trace";
import {
  ConfidenceLevel,
  KnowledgeState,
  sha256Digest,
  type Finding,
} from "../../contracts/evidence";
import {
  ADAPTER_TIMEOUT_MS,
  ENDPOINTS,
  MAX_RETRIEVAL_REDIRECTS,
  RAW_TEXT_BYTE_LIMIT,
  RETRIEVAL_RESPONSE_BYTE_LIMIT,
  TAVILY_API_KEY,
  assertAllowedOutboundUrl,
  isSafeListingUrl,
} from "../config";
import type { TraceRecord } from "../schemas";
import { withTimeout } from "../adapters";

export const RETRIEVAL_ADAPTER_ID = "live:url-retrieval";

export type RetrievalFailureKind =
  | "retrieval-blocked"
  | "retrieval-empty"
  | "retrieval-unavailable";

export interface RetrievalFailure {
  readonly ok: false;
  readonly reason: RetrievalFailureKind;
  readonly status: "unknown" | "error" | "timeout";
  readonly detail?: string;
}

export interface RetrievalSuccess {
  readonly ok: true;
  readonly text: string;
  readonly finalUrl: string;
}

export type RetrievalOutcome = RetrievalSuccess | RetrievalFailure;

const FAILURE_LABEL: Readonly<Record<RetrievalFailureKind, string>> = {
  "retrieval-blocked": "listing source retrieval was blocked",
  "retrieval-empty": "listing source returned no extracted text",
  "retrieval-unavailable": "listing source retrieval was unavailable",
};

const TAVILY_TIMEOUT_SECONDS = Math.max(1, Math.min(60, Math.ceil(ADAPTER_TIMEOUT_MS / 1000)));

const ExtractResponseSchema = z
  .object({
    results: z
      .array(z.object({ url: z.string(), raw_content: z.string().optional() }).passthrough())
      .optional(),
    failed_results: z
      .array(z.object({ url: z.string(), error: z.string().optional() }).passthrough())
      .optional(),
  })
  .passthrough();

function retrievalFailure(
  reason: RetrievalFailureKind,
  status: RetrievalFailure["status"],
  detail?: string
): RetrievalFailure {
  return detail === undefined ? { ok: false, reason, status } : { ok: false, reason, status, detail };
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

async function postToTavily(body: string, apiKey: string): Promise<Response> {
  assertAllowedOutboundUrl(ENDPOINTS.tavilyExtract);
  let target: string = ENDPOINTS.tavilyExtract;
  for (let hop = 0; hop <= MAX_RETRIEVAL_REDIRECTS; hop += 1) {
    const response = await fetch(target, {
      method: "POST",
      redirect: "manual",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body,
      signal: AbortSignal.timeout(ADAPTER_TIMEOUT_MS),
    });
    if (response.status >= 300 && response.status < 400) {
      if (hop === MAX_RETRIEVAL_REDIRECTS) throw new Error("redirect ceiling exceeded");
      const location = response.headers?.get?.("location");
      if (location === null || location === undefined) throw new Error("redirect without location");
      target = new URL(location, target).toString();
      assertAllowedOutboundUrl(target);
      if (target !== ENDPOINTS.tavilyExtract) throw new Error("redirect target not pinned");
    } else {
      return response;
    }
  }
  throw new Error("redirect ceiling exceeded");
}

async function retrieveOnce(sourceUrl: string, apiKey: string): Promise<RetrievalOutcome> {
  const body = JSON.stringify({
    urls: [sourceUrl],
    extract_depth: "basic",
    format: "text",
    timeout: TAVILY_TIMEOUT_SECONDS,
  });
  const response = await postToTavily(body, apiKey);
  if (!response.ok) {
    return retrievalFailure("retrieval-blocked", "error", `HTTP ${response.status}`);
  }
  const declared = response.headers?.get?.("content-length");
  if (declared !== null && declared !== undefined && Number(declared) > RETRIEVAL_RESPONSE_BYTE_LIMIT) {
    return retrievalFailure("retrieval-unavailable", "error", "response exceeded cap");
  }
  const raw = await response.text();
  if (byteLength(raw) > RETRIEVAL_RESPONSE_BYTE_LIMIT) {
    return retrievalFailure("retrieval-unavailable", "error", "response exceeded cap");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return retrievalFailure("retrieval-unavailable", "error", "malformed response");
  }
  const validated = ExtractResponseSchema.safeParse(parsed);
  if (!validated.success) {
    return retrievalFailure("retrieval-unavailable", "error", "unexpected response shape");
  }
  if ((validated.data.failed_results?.length ?? 0) > 0) {
    return retrievalFailure("retrieval-blocked", "error", "extraction service reported a failed result");
  }
  const first = validated.data.results?.[0];
  if (first === undefined) return retrievalFailure("retrieval-empty", "unknown");
  if (!isSafeListingUrl(first.url)) {
    return retrievalFailure("retrieval-blocked", "error", "redirected to an unsafe URL");
  }
  const content = (first.raw_content ?? "").trim();
  if (content.length === 0) return retrievalFailure("retrieval-empty", "unknown");
  const text =
    byteLength(content) > RAW_TEXT_BYTE_LIMIT ? content.slice(0, RAW_TEXT_BYTE_LIMIT) : content;
  return { ok: true, text, finalUrl: first.url };
}

export async function retrieveListingText(
  sourceUrl: string,
  apiKey: string | undefined = TAVILY_API_KEY
): Promise<RetrievalOutcome> {
  if (!isSafeListingUrl(sourceUrl)) {
    return retrievalFailure("retrieval-blocked", "error", "unsafe listing source URL");
  }
  if (apiKey === undefined || apiKey.length === 0) {
    return retrievalFailure("retrieval-unavailable", "error", "retrieval credential unavailable");
  }
  try {
    return await withTimeout(retrieveOnce(sourceUrl, apiKey), ADAPTER_TIMEOUT_MS, RETRIEVAL_ADAPTER_ID);
  } catch (error) {
    const status: RetrievalFailure["status"] =
      error instanceof Error && error.name === "TimeoutError" ? "timeout" : "error";
    return retrievalFailure("retrieval-unavailable", status);
  }
}

export async function buildRetrievalUnknown(
  sourceUrl: string,
  outcome: RetrievalFailure,
  startedAt: number
): Promise<{ readonly receipt: Finding; readonly trace: TraceRecord }> {
  const detail = outcome.detail === undefined ? "" : ` (${outcome.detail})`;
  const snapshot = `${FAILURE_LABEL[outcome.reason]}${detail} — ${reasonText("extraction-unavailable")}`;
  const receipt: Finding = {
    claim: "unknown: listing source could not be retrieved",
    source: { name: sourceUrl, snapshot },
    digest: await sha256Digest(`${sourceUrl}|${snapshot}`),
    confidence: {
      level: ConfidenceLevel.SingleSource,
      basis: "listing source retrieval produced no verifiable text",
    },
    knowledge: KnowledgeState.Unknown,
  };
  const trace: TraceRecord = {
    adapter: RETRIEVAL_ADAPTER_ID,
    status: outcome.status,
    durationMs: Math.max(0, Date.now() - startedAt),
  };
  return { receipt, trace };
}
