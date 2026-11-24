import {
  ConfidenceLevel,
  KnowledgeState,
  sha256Digest,
  type Finding,
} from "../contracts/evidence";
import type { ListingSnapshot } from "./photo-reuse";
import {
  aggregateAttention,
  dataKnowledge,
  distinctListingCount,
  toKnowledge,
} from "./signal-rule";

export const SIGNAL_NAME = "photo-scope";
export const DECISION_RULE =
  "photo scope covers current listing when every observation lists it; contradiction dominates; absent data is unknown";

function offScopeCount(snapshot: ListingSnapshot): number {
  return snapshot.observations.filter(
    (observation) => !observation.listingIds.includes(snapshot.listingId)
  ).length;
}

function claimFor(knowledge: KnowledgeState, offScope: number): string {
  if (knowledge === KnowledgeState.Contradictory) return "conflicting photo-scope evidence across receipts";
  if (knowledge === KnowledgeState.Unknown) return "photo scope unknown: no conclusive photo data";
  if (offScope > 0) return "photo observed on other listings but not this one";
  return "photo evidence covers this listing";
}

export async function evaluatePhotoScope(snapshot: ListingSnapshot): Promise<Finding> {
  const offScope: number = offScopeCount(snapshot);
  const states: readonly KnowledgeState[] = [
    ...snapshot.receipts.map((receipt) => receipt.knowledge),
    dataKnowledge(snapshot.observations.length > 0),
  ];
  const knowledge: KnowledgeState = toKnowledge(aggregateAttention(states));
  const claim: string = claimFor(knowledge, offScope);
  const evidence: string = [
    SIGNAL_NAME,
    snapshot.provenance,
    snapshot.listingId,
    claim,
    ...snapshot.observations.map(
      (observation) =>
        observation.imageId +
        ":" +
        distinctListingCount(observation) +
        ":" +
        observation.listingIds.includes(snapshot.listingId)
    ),
    ...snapshot.receipts.map(
      (receipt) => receipt.source.name + ":" + receipt.digest + ":" + receipt.knowledge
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
      basis: "photo-scope rule over " + snapshot.receipts.length + " receipt(s)",
    },
    knowledge,
  };
}
