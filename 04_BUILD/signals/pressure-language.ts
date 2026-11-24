import {
  ConfidenceLevel,
  KnowledgeState,
  sha256Digest,
  type Finding,
} from "../contracts/evidence";
import type { ListingSnapshot } from "./photo-reuse";
import { aggregateAttention, dataKnowledge, toKnowledge } from "./signal-rule";

export const SIGNAL_NAME = "pressure-language";
export const PRESSURE_PHRASE_THRESHOLD = 3;
export const PRESSURE_PHRASES: readonly string[] = [
  "act now",
  "limited time",
  "last chance",
  "today only",
  "urgent",
  "must sell",
  "cash only",
  "final offer",
  "selling fast",
  "don't miss",
];
export const DECISION_RULE =
  "three or more distinct listed pressure phrases flags; fewer does not; contradiction dominates; missing or empty text is unknown";

function textIsUsable(snapshot: ListingSnapshot): boolean {
  return typeof snapshot.listingText === "string" && snapshot.listingText.trim().length > 0;
}

export function matchedPhraseCount(snapshot: ListingSnapshot): number {
  if (!textIsUsable(snapshot)) return 0;
  const text: string = (snapshot.listingText as string).toLowerCase();
  return PRESSURE_PHRASES.filter((phrase) => text.includes(phrase)).length;
}

function claimFor(knowledge: KnowledgeState, flagged: boolean): string {
  if (knowledge === KnowledgeState.Contradictory)
    return "conflicting pressure-language evidence across receipts";
  if (knowledge === KnowledgeState.Unknown)
    return "pressure language unknown: no usable listing text";
  if (flagged) return "three or more listed pressure phrases detected in listing text";
  return "fewer than three listed pressure phrases detected in listing text";
}

export async function evaluatePressureLanguage(snapshot: ListingSnapshot): Promise<Finding> {
  const count: number = matchedPhraseCount(snapshot);
  const flagged: boolean = textIsUsable(snapshot) && count >= PRESSURE_PHRASE_THRESHOLD;
  const states: readonly KnowledgeState[] = [
    ...snapshot.receipts.map((receipt) => receipt.knowledge),
    dataKnowledge(textIsUsable(snapshot)),
  ];
  const knowledge: KnowledgeState = toKnowledge(aggregateAttention(states));
  const claim: string = claimFor(knowledge, flagged);
  const evidence: string = [
    SIGNAL_NAME,
    snapshot.provenance,
    snapshot.listingId,
    claim,
    `phraseCount:${count}`,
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
      basis: `pressure-language rule over ${snapshot.receipts.length} receipt(s)`,
    },
    knowledge,
  };
}
