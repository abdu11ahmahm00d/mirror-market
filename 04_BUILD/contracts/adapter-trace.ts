export type TraceStatus = "OK" | "UNKNOWN" | "TIMEOUT" | "ERROR" | "RESERVED";

export type UnknownReason =
  | "extraction-not-wired"
  | "extraction-credential-missing"
  | "extraction-unavailable"
  | "wayback-not-wired"
  | "comparable-not-wired"
  | "wayback-unavailable"
  | "comparable-unavailable"
  | "ebay-not-enabled";

export interface AdapterSpec {
  readonly id: string;
  readonly provider: string;
  readonly okLine: string;
  readonly reserved: boolean;
}

export const ADAPTER_IDS = Object.freeze({
  extraction: "live:hf-extraction",
  extractionFallback: "live:pollinations-extraction",
  wayback: "live:wayback-cdx",
  comparable: "live:marketplace-ask",
  ebay: "live:ebay-browse",
});

export const ADAPTER_ROSTER: readonly AdapterSpec[] = [
  {
    id: ADAPTER_IDS.extraction,
    provider: "Hugging Face Inference",
    okLine: "Source-checked claims returned by the extraction adapter and gated before filing.",
    reserved: false,
  },
  {
    id: ADAPTER_IDS.extractionFallback,
    provider: "Pollinations no-key fallback",
    okLine: "No-key fallback claims returned by the extraction adapter and gated before filing.",
    reserved: false,
  },
  {
    id: ADAPTER_IDS.wayback,
    provider: "Internet Archive Wayback CDX",
    okLine: "Archived snapshot records returned; marked ARCHIVED, not current.",
    reserved: false,
  },
  {
    id: ADAPTER_IDS.comparable,
    provider: "Public marketplace feed",
    okLine: "Current asking prices returned; labelled ASK, not sold prices, with source and digest on each.",
    reserved: false,
  },
  {
    id: ADAPTER_IDS.ebay,
    provider: "eBay Browse (credentials not injected)",
    okLine: "Boundary present; credentials not injected.",
    reserved: true,
  },
];

const GENERIC_PROVIDER = "unrecognised adapter identity";
const GENERIC_OK_LINE =
  "An unrecognised adapter identity returned bytes; no provider-specific explanation is filed for it.";
const OFFLINE_LINE =
  "No live adapter run in offline mode; local fixture signals were tested. Nothing was inferred from this adapter.";

const STATUS_EXPLANATION: Readonly<Record<TraceStatus, string>> = {
  OK: "The adapter returned bytes; what returned is stated above.",
  UNKNOWN: "No verifiable data returned; nothing was inferred.",
  TIMEOUT: "Time budget exceeded; no bytes retained.",
  ERROR: "Adapter failed; affected finding filed as UNKNOWN if no bytes arrived.",
  RESERVED: "Boundary present; credentials not injected.",
};

const REASON_TEXT: Readonly<Record<UnknownReason, string>> = {
  "extraction-not-wired": "extraction adapter not yet wired",
  "extraction-credential-missing": "extraction credential unavailable",
  "extraction-unavailable": "extraction adapter returned no verifiable data",
  "wayback-not-wired": "wayback adapter not yet wired",
  "comparable-not-wired": "comparable adapter not yet wired",
  "wayback-unavailable": "wayback adapter returned no verifiable data",
  "comparable-unavailable": "marketplace feed returned no verifiable data",
  "ebay-not-enabled": "ebay adapter disabled; credentials not injected",
};

export interface TraceRowInput {
  readonly adapter: string;
  readonly status: string;
  readonly durationMs?: number;
}

export interface TraceRowView {
  readonly identity: string;
  readonly provider: string;
  readonly status: TraceStatus;
  readonly explanation: string;
  readonly durationMs?: number;
  readonly recognised: boolean;
}

export function normalizeStatus(raw: string): TraceStatus {
  const upper = raw.toUpperCase();
  if (upper === "OK") return "OK";
  if (upper === "TIMEOUT") return "TIMEOUT";
  if (upper === "ERROR") return "ERROR";
  if (upper === "RESERVED") return "RESERVED";
  return "UNKNOWN";
}

export function adapterFor(id: string): AdapterSpec | undefined {
  return ADAPTER_ROSTER.find((spec) => spec.id === id);
}

export function providerFor(id: string): string {
  return adapterFor(id)?.provider ?? GENERIC_PROVIDER;
}

export function statusExplanation(status: TraceStatus): string {
  return STATUS_EXPLANATION[status];
}

export function reasonText(reason: UnknownReason): string {
  return REASON_TEXT[reason];
}

export function explanationFor(
  spec: AdapterSpec | undefined,
  status: TraceStatus,
  online: boolean
): string {
  if (status === "RESERVED") return STATUS_EXPLANATION.RESERVED;
  if (status === "OK") return spec?.okLine ?? GENERIC_OK_LINE;
  if (!online) return OFFLINE_LINE;
  return STATUS_EXPLANATION[status];
}

export function viewForRow(row: TraceRowInput, online = true): TraceRowView {
  const spec = adapterFor(row.adapter);
  const status: TraceStatus = spec?.reserved === true ? "RESERVED" : normalizeStatus(row.status);
  return {
    identity: row.adapter,
    provider: spec?.provider ?? GENERIC_PROVIDER,
    status,
    explanation: explanationFor(spec, status, online),
    ...(row.durationMs === undefined ? {} : { durationMs: row.durationMs }),
    recognised: spec !== undefined,
  };
}

export function offlineViews(): readonly TraceRowView[] {
  return ADAPTER_ROSTER.map((spec) => {
    const status: TraceStatus = spec.reserved ? "RESERVED" : "UNKNOWN";
    return {
      identity: spec.id,
      provider: spec.provider,
      status,
      explanation: explanationFor(spec, status, false),
      recognised: true,
    };
  });
}
