import { sha256Digest } from "../contracts/evidence";

const FILING_DATE = "2026-11-23";

export interface CaseDigestEntry {
  readonly sourceName: string;
  readonly digest: string;
}

export function digestOf(source: string): Promise<string> {
  return sha256Digest(source);
}

export async function caseDigest(
  provenance: string,
  listingId: string,
  entries: readonly CaseDigestEntry[]
): Promise<string> {
  return digestOf(
    [provenance, listingId, ...entries.map((entry) => `${entry.sourceName}:${entry.digest}`)].join("|")
  );
}

export function shortDigest(digest: string): string {
  if (digest.trim().length === 0) return "— (no source bytes)";
  return `${digest.slice(0, 4)}…${digest.slice(-2)}`;
}

export function filingStamp(variant: "local" | "analysis" = "local"): string {
  return variant === "analysis" ? `ANALYSIS LOCAL · ${FILING_DATE}` : `FILED LOCAL ${FILING_DATE}`;
}
