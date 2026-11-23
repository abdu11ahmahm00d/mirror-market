export type TruthKind = "OBSERVED" | "HIDDEN" | "REWRITTEN" | "UNKNOWN";

export interface TruthAnnotation {
  readonly kind: TruthKind;
  readonly field: string;
  readonly visible: string;
  readonly truth: string;
  readonly source: string;
  readonly digest: string;
}

export const TRUTH_GLYPH: Record<TruthKind, string> = {
  OBSERVED: "▓",
  HIDDEN: "▲",
  REWRITTEN: "◇",
  UNKNOWN: "△",
};

const LISTING_TRUTH: Readonly<Record<string, readonly TruthAnnotation[]>> = {
  "listing-1001": [
    {
      kind: "OBSERVED",
      field: "LISTING ID",
      visible: "listing-1001",
      truth: "matches labelled provenance",
      source: "listing/header",
      digest: "9c21c2bfa1f358809489c2a21ff74d41db2307f8c8017f5394045f3b4a869397",
    },
    {
      kind: "HIDDEN",
      field: "PHOTO REUSE",
      visible: "single owner, image used once",
      truth: "image a1b2 appears on listings 1001, 1002, 1003",
      source: "fixture-extractor",
      digest: "76e70c73a36e6c648978aa6bd4aa9a291c27694220bc014a4018807e351552e7",
    },
  ],
  "listing-1002": [
    {
      kind: "OBSERVED",
      field: "LISTING ID",
      visible: "listing-1002",
      truth: "matches labelled provenance",
      source: "listing/header",
      digest: "35bf0b5306f688b2e279c687576683aa2f726d5b4695ff0e9518cfd578831e5e",
    },
    {
      kind: "UNKNOWN",
      field: "PHOTO DATA",
      visible: "—",
      truth: "no photo identifiers extracted from listing",
      source: "fixture-extractor",
      digest: "707998097b2cf95df8ad149c461ab8b9b2c5e7539064a171d6d6a80106810daf",
    },
  ],
  "listing-1003": [
    {
      kind: "OBSERVED",
      field: "LISTING ID",
      visible: "listing-1003",
      truth: "matches labelled provenance",
      source: "listing/header",
      digest: "7f5fbd6da9ac19b35c11d2b0f39172817f4d740955f1fd901e39976486e2d106",
    },
    {
      kind: "REWRITTEN",
      field: "IMAGE PROVENANCE",
      visible: "image c9d8 is unique to listing 1003",
      truth: "image c9d8 appears on two distinct listings",
      source: "corpus-observer",
      digest: "de833ebcd0c3e99259de63bc39a8e2975820751b9564045869910360aca7e7ff",
    },
  ],
  "listing-1004": [
    {
      kind: "OBSERVED",
      field: "LISTING ID",
      visible: "listing-1004",
      truth: "matches labelled provenance",
      source: "listing/header",
      digest: "7177bb62878bb3631b2e314e2aa881d3504ebb8e91f91681da2736182518630a",
    },
    {
      kind: "OBSERVED",
      field: "PHOTO REUSE",
      visible: "image e7f6 appears only on listing 1004",
      truth: "corroborated by fixture receipt",
      source: "fixture-extractor",
      digest: "a30a5e0e5e752360e8c11d3e8dab050b1573293a03a62a2904b60a769854f114",
    },
  ],
  "listing-1005": [
    {
      kind: "OBSERVED",
      field: "LISTING ID",
      visible: "listing-1005",
      truth: "matches labelled provenance",
      source: "listing/header",
      digest: "93489f0b3557947370e94d98dc4485ee80d920fb069fca8be836ccfb0857d6f9",
    },
    {
      kind: "OBSERVED",
      field: "PHOTO REUSE",
      visible: "image b5a4 appears on listings 1005 and 1006",
      truth: "corroborated by archive-observer",
      source: "corpus-observer",
      digest: "67a8e4e2a7f9eee28ff7e6fd2dc7f89210e93299d26918282899bfb56c5fbec1",
    },
  ],
};

export function truthMapFor(listingId: string): readonly TruthAnnotation[] {
  return LISTING_TRUTH[listingId] ?? [];
}
