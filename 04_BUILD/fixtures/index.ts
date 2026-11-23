import type { ListingSnapshot } from "../signals/photo-reuse";
import { reusedPhotoMarketplace } from "./reused-photo-marketplace";
import { missingPhotoData } from "./missing-photo-data";
import { conflictingReuseReceipts } from "./conflicting-reuse-receipts";
import { singleListingUniquePhoto } from "./single-listing-unique-photo";
import { corroboratedReuseTwoSources } from "./corroborated-reuse-two-sources";

export const FIXTURES: readonly ListingSnapshot[] = [
  reusedPhotoMarketplace,
  missingPhotoData,
  conflictingReuseReceipts,
  singleListingUniquePhoto,
  corroboratedReuseTwoSources,
];
