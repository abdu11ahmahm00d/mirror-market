import { KnowledgeState, type EvidenceReceipt } from "../contracts/evidence";

const RANK_KNOWN = 0;
const RANK_UNKNOWN = 1;
const RANK_CONTRADICTORY = 2;

export interface ListingObservation {
  readonly listingIds: readonly string[];
}

export function attentionRank(state: KnowledgeState): number {
  if (state === KnowledgeState.Contradictory) return RANK_CONTRADICTORY;
  if (state === KnowledgeState.Unknown) return RANK_UNKNOWN;
  return RANK_KNOWN;
}

export function aggregateAttention(states: readonly KnowledgeState[]): number {
  return states.reduce((highest, state) => Math.max(highest, attentionRank(state)), 0);
}

export function toKnowledge(rank: number): KnowledgeState {
  if (rank >= RANK_CONTRADICTORY) return KnowledgeState.Contradictory;
  if (rank >= RANK_UNKNOWN) return KnowledgeState.Unknown;
  return KnowledgeState.Known;
}

export function distinctListingCount(observation: ListingObservation): number {
  return new Set(observation.listingIds).size;
}

export function dataKnowledge(hasData: boolean): KnowledgeState {
  return hasData ? KnowledgeState.Known : KnowledgeState.Unknown;
}

export function signalKnowledge(
  receipts: readonly EvidenceReceipt[],
  hasData: boolean
): KnowledgeState {
  const reported: readonly KnowledgeState[] = receipts
    .map((receipt) => receipt.knowledge)
    .filter((state) => state !== KnowledgeState.Unknown);
  return toKnowledge(
    Math.max(aggregateAttention(reported), attentionRank(dataKnowledge(hasData)))
  );
}
