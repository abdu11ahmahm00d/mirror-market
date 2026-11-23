import {
  ConfidenceLevel,
  KnowledgeState,
  sha256Digest,
  type Finding,
} from "../contracts/evidence";
import type { ListingSnapshot } from "./photo-reuse";

export const SIGNAL_NAME = "seller-account-age";
export const ACCOUNT_AGE_MIN_DAYS = 30;
export const DECISION_RULE =
  "account age below 30 days flags; 30 days or more does not; contradiction dominates; missing or invalid age is unknown";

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

function ageIsUsable(snapshot: ListingSnapshot): boolean {
  const age = snapshot.accountAgeDays;
  return typeof age === "number" && Number.isFinite(age) && Number.isInteger(age) && age >= 0;
}

export function dataKnowledgeForAge(snapshot: ListingSnapshot): KnowledgeState {
  if (!ageIsUsable(snapshot)) return KnowledgeState.Unknown;
  return KnowledgeState.Known;
}

function claimFor(knowledge: KnowledgeState, young: boolean): string {
  if (knowledge === KnowledgeState.Contradictory)
    return "conflicting seller account age evidence across receipts";
  if (knowledge === KnowledgeState.Unknown)
    return "seller account age unknown: no usable account age data";
  if (young) return "seller account is younger than thirty days";
  return "seller account is at least thirty days";
}

export async function evaluateSellerAccountAge(snapshot: ListingSnapshot): Promise<Finding> {
  const usable: boolean = ageIsUsable(snapshot);
  const young: boolean = usable && (snapshot.accountAgeDays as number) < ACCOUNT_AGE_MIN_DAYS;
  const states: readonly KnowledgeState[] = [
    ...snapshot.receipts.map((receipt) => receipt.knowledge),
    dataKnowledgeForAge(snapshot),
  ];
  const knowledge: KnowledgeState = toKnowledge(aggregateAttention(states));
  const claim: string = claimFor(knowledge, young);
  const evidence: string = [
    SIGNAL_NAME,
    snapshot.provenance,
    snapshot.listingId,
    claim,
    `accountAgeDays:${usable ? snapshot.accountAgeDays : "absent"}`,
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
      basis: `seller-account-age rule over ${snapshot.receipts.length} receipt(s)`,
    },
    knowledge,
  };
}
