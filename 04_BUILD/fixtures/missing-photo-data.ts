import { ConfidenceLevel, KnowledgeState, type EvidenceReceipt } from "../contracts/evidence";
import type { ListingSnapshot } from "../signals/photo-reuse";

const absenceReceipt: EvidenceReceipt = {
  claim: "no photo identifiers extracted from listing",
  source: { name: "fixture-extractor", snapshot: "missing-photo-data" },
  digest: "d2083792774d25cc4d8513f91cc5b201ec7d0afdfaa0ac907f9864ad965a216b",
  confidence: { level: ConfidenceLevel.SingleSource, basis: "no photo data in labelled snapshot" },
  knowledge: KnowledgeState.Unknown,
};

export const missingPhotoData: ListingSnapshot = {
  provenance: "labelled-fixture/missing-photo-data/listing-1002",
  listingId: "listing-1002",
  observations: [],
  receipts: [absenceReceipt],
  accountAgeDays: -1,
  listingText: "",
};
