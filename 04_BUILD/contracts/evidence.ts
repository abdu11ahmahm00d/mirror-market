export enum KnowledgeState {
  Known = "KNOWN",
  Unknown = "UNKNOWN",
  Contradictory = "CONTRADICTORY",
}

export enum ConfidenceLevel {
  Direct = "DIRECT",
  Corroborated = "CORROBORATED",
  SingleSource = "SINGLE_SOURCE",
}

export interface EvidenceSource {
  readonly name: string;
  readonly snapshot: string;
}

export interface ConfidenceRecord {
  readonly level: ConfidenceLevel;
  readonly basis: string;
}

export interface Finding {
  readonly claim: string;
  readonly source: EvidenceSource;
  readonly digest: string;
  readonly confidence: ConfidenceRecord;
  readonly knowledge: KnowledgeState;
}

export type EvidenceReceipt = Finding;

export type MutationOutcome =
  | { readonly status: "VERIFIED"; readonly source: string; readonly digest: string }
  | { readonly status: "UNVERIFIED"; readonly source: string };

export function canonicalize(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}

export async function sha256Digest(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(canonicalize(input));
  const bytes = new Uint8Array(encoded.byteLength);
  bytes.set(encoded);
  const hash = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash))
    .map((byte: number): string => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyMutationThenRevert(
  stableSource: string,
  probedSource: string,
  probeToken: string
): Promise<MutationOutcome> {
  const canonicalStable: string = canonicalize(stableSource);
  const mutationApplied: boolean = probeToken.length > 0 && probedSource.includes(probeToken);
  const revertedSource: string = canonicalize(probedSource.split(probeToken).join(""));
  const revertApplied: boolean = revertedSource === canonicalStable;
  if (mutationApplied && revertApplied) {
    return { status: "VERIFIED", source: canonicalStable, digest: await sha256Digest(canonicalStable) };
  }
  return { status: "UNVERIFIED", source: canonicalStable };
}
