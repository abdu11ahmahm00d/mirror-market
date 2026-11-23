import { ConfidenceLevel, KnowledgeState, type EvidenceReceipt } from "../contracts/evidence";
import type { ListingSnapshot } from "../signals/photo-reuse";

const corpusReceipt: EvidenceReceipt = {
  claim: "image b5a4 appears on listings 1005 and 1006",
  source: { name: "corpus-observer", snapshot: "corroborated-reuse-two-sources" },
  digest: "49fa040e87fef49c104cc183777e0e99b6c33c6ea52282ec7709417a6b93c39d",
  confidence: { level: ConfidenceLevel.Direct, basis: "extracted from labelled snapshot" },
  knowledge: KnowledgeState.Known,
};

const archiveReceipt: EvidenceReceipt = {
  claim: "image b5a4 found in archived listing set",
  source: { name: "archive-observer", snapshot: "corroborated-reuse-two-sources" },
  digest: "30da741eb852fc9630da741eb852fc9630da741eb852fc9630da741eb852fc96",
  confidence: { level: ConfidenceLevel.Direct, basis: "extracted from labelled archive" },
  knowledge: KnowledgeState.Known,
};

export const corroboratedReuseTwoSources: ListingSnapshot = {
  provenance: "labelled-fixture/corroborated-reuse-two-sources/listing-1005",
  listingId: "listing-1005",
  observations: [
    {
      imageId: "img-b5a4",
      listingIds: ["listing-1005", "listing-1006"],
    },
  ],
  receipts: [corpusReceipt, archiveReceipt],
  accountAgeDays: 8,
  listingText: "Must sell. Cash only. Final offer.",
};
