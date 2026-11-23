import {
  ConfidenceLevel,
  KnowledgeState,
  sha256Digest,
  type Finding,
} from "../contracts/evidence";
import { dataKnowledge, type ListingSnapshot, type PhotoObservation } from "./photo-reuse";

export const SIGNAL_NAME = "photo-scope";
export const DECISION_RULE =
  "photo scope covers current listing when every observation lists it; contradiction dominates; absent data is unknown";

const RANK_KNOWN = 0;
const RANK_UNKNOWN = 1;
const RANK_CONTRADICTORY = 2;

function attentionRank(state: KnowledgeState): number {
  if (state === KnowledgeState.Contradictory) return RANK_CONTRADICTORY;
  if (state === KnowledgeState.Unknown) return RANK_UNKNOWN;
  return RANK_KNOWN;
}

function aggregateAttention(states: readonly KnowledgeState[]): number {
  return states.reduce((highest, state) => Math.max(highest, attentionRank(state)), 0);
}

function toKnowledge(rank: number): KnowledgeState {
  if (rank >= RANK_CONTRADICTORY) return KnowledgeState.Contradictory;
  if (rank >= RANK_UNKNOWN) return KnowledgeState.Unknown;
  return KnowledgeState.Known;
}

function distinctListingCount(observation: PhotoObservation): number {
  return new Set(observation.listingIds).size;
}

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
    dataKnowledge(snapshot),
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
