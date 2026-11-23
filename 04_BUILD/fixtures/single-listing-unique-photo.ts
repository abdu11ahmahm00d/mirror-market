import { ConfidenceLevel, KnowledgeState, type EvidenceReceipt } from "../contracts/evidence";
import type { ListingSnapshot } from "../signals/photo-reuse";

const singleListingReceipt: EvidenceReceipt = {
  claim: "image e7f6 appears only on listing 1004",
  source: { name: "fixture-extractor", snapshot: "single-listing-unique-photo" },
  digest: "c587277b4a98628a1383bab87960887941556bafd7c0ceebb2ea774e0f4ac154",
  confidence: { level: ConfidenceLevel.Direct, basis: "extracted from labelled snapshot" },
  knowledge: KnowledgeState.Known,
};

export const singleListingUniquePhoto: ListingSnapshot = {
  provenance: "labelled-fixture/single-listing-unique-photo/listing-1004",
  listingId: "listing-1004",
  observations: [
    {
      imageId: "img-e7f6",
      listingIds: ["listing-1004"],
    },
  ],
  receipts: [singleListingReceipt],
  accountAgeDays: 365,
  listingText: "Well used item, described at length.",
};
