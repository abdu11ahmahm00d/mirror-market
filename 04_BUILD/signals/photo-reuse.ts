import {
  ConfidenceLevel,
  KnowledgeState,
  sha256Digest,
  type EvidenceReceipt,
  type Finding,
} from "../contracts/evidence";
import {
  aggregateAttention,
  dataKnowledge,
  distinctListingCount,
  toKnowledge,
} from "./signal-rule";

export const SIGNAL_NAME = "photo-reuse";
export const REUSE_LISTING_THRESHOLD = 2;
export const DECISION_RULE =
  "photo reuse at >= 2 distinct listings; contradiction dominates; absent data is unknown";

export interface PhotoObservation {
  readonly imageId: string;
  readonly listingIds: readonly string[];
}

export interface ListingSnapshot {
  readonly provenance: string;
  readonly listingId: string;
  readonly observations: readonly PhotoObservation[];
  readonly receipts: readonly EvidenceReceipt[];
  readonly accountAgeDays?: number;
  readonly listingText?: string;
}

function reuseDetected(snapshot: ListingSnapshot): boolean {
  return snapshot.observations.some(
    (observation) => distinctListingCount(observation) >= REUSE_LISTING_THRESHOLD
  );
}

function claimFor(knowledge: KnowledgeState, reused: boolean): string {
  if (knowledge === KnowledgeState.Contradictory)
    return "conflicting photo-reuse evidence across receipts";
  if (knowledge === KnowledgeState.Unknown)
    return "photo reuse unknown: no conclusive photo data";
  if (reused) return "photo reused across distinct listings";
  return "no photo reuse found across listings";
}

export async function evaluatePhotoReuse(snapshot: ListingSnapshot): Promise<Finding> {
  const reused: boolean = reuseDetected(snapshot);
  const states: readonly KnowledgeState[] = [
    ...snapshot.receipts.map((receipt) => receipt.knowledge),
    dataKnowledge(snapshot.observations.length > 0),
  ];
  const knowledge: KnowledgeState = toKnowledge(aggregateAttention(states));
  const claim: string = claimFor(knowledge, reused);
  const evidence: string = [
    SIGNAL_NAME,
    snapshot.provenance,
    snapshot.listingId,
    claim,
    ...snapshot.observations.map(
      (observation) => `${observation.imageId}:${distinctListingCount(observation)}`
    ),
    ...snapshot.receipts.map(
      (receipt) => `${receipt.source.name}:${receipt.digest}:${receipt.knowledge}`
    ),
  ].join("|");
  const digest: string = await sha256Digest(evidence);
  const corroborated: boolean = snapshot.receipts.length >= 2;
  return {
    claim,
    source: { name: SIGNAL_NAME, snapshot: snapshot.provenance },
    digest,
    confidence: {
      level: corroborated ? ConfidenceLevel.Corroborated : ConfidenceLevel.SingleSource,
      basis: `photo-reuse rule over ${snapshot.receipts.length} receipt(s)`,
    },
    knowledge,
  };
}
