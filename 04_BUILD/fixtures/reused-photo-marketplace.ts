import { ConfidenceLevel, KnowledgeState, type EvidenceReceipt } from "../contracts/evidence";
import type { ListingSnapshot } from "../signals/photo-reuse";

const corpusReceipt: EvidenceReceipt = {
  claim: "image a1b2 appears on listings 1001, 1002, 1003",
  source: { name: "fixture-extractor", snapshot: "reused-photo-marketplace" },
  digest: "15c963721189d1ee14cd673814dd2468c916252ec50b1dd0db3a31ab5c60acca",
  confidence: { level: ConfidenceLevel.Direct, basis: "extracted from labelled snapshot" },
  knowledge: KnowledgeState.Known,
};

export const reusedPhotoMarketplace: ListingSnapshot = {
  provenance: "labelled-fixture/reused-photo-marketplace/listing-1001",
  listingId: "listing-1001",
  observations: [
    {
      imageId: "img-a1b2",
      listingIds: ["listing-1001", "listing-1002", "listing-1003"],
    },
  ],
  receipts: [corpusReceipt],
  accountAgeDays: 12,
  listingText: "Act now. Limited time only. Last chance. Today only.",
};
