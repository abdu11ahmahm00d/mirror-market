import { ConfidenceLevel, KnowledgeState, type EvidenceReceipt } from "../contracts/evidence";
import type { ListingSnapshot } from "../signals/photo-reuse";

const reuseReceipt: EvidenceReceipt = {
  claim: "image c9d8 appears on two distinct listings",
  source: { name: "corpus-observer", snapshot: "conflicting-reuse-receipts" },
  digest: "3ef72f0718119cee1d7f5e88e4792fdb8c62e1610da9da98733daf00f4fb13ba",
  confidence: { level: ConfidenceLevel.Direct, basis: "extracted from labelled snapshot" },
  knowledge: KnowledgeState.Known,
};

const uniqueReceipt: EvidenceReceipt = {
  claim: "image c9d8 is unique to listing 1003",
  source: { name: "seller-assertion", snapshot: "conflicting-reuse-receipts" },
  digest: "1321a786fb9b6f08886b9d293fc6343bf14f2178846f148c146fa90f4603795c",
  confidence: { level: ConfidenceLevel.SingleSource, basis: "unverified seller claim" },
  knowledge: KnowledgeState.Contradictory,
};

export const conflictingReuseReceipts: ListingSnapshot = {
  provenance: "labelled-fixture/conflicting-reuse-receipts/listing-1003",
  listingId: "listing-1003",
  observations: [
    {
      imageId: "img-c9d8",
      listingIds: ["listing-1003", "listing-1004"],
    },
  ],
  receipts: [reuseReceipt, uniqueReceipt],
  accountAgeDays: 400,
  listingText: "Urgent.",
};
