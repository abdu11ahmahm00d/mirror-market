export interface ArchivedSnapshot {
  readonly kind: "ARCHIVED";
  readonly date: string;
  readonly priceUsd: number;
  readonly source: string;
  readonly digest: string;
}

export interface MissingSnapshot {
  readonly kind: "UNKNOWN";
  readonly date: string;
}

export type TimelinePoint = ArchivedSnapshot | MissingSnapshot;

export interface PricePastFixture {
  readonly askUsd: number;
  readonly source: string;
  readonly provenance: string;
  readonly points: readonly TimelinePoint[];
  readonly findingDigest: string;
}

export const PRICE_PAST_FIXTURE: PricePastFixture = {
  askUsd: 1150,
  source: "wayback/cdx + listing/ask",
  provenance: "fixture:canon-retail-trail/synthetic",
  points: [
    {
      kind: "ARCHIVED",
      date: "2021-03",
      priceUsd: 649,
      source: "wayback/cdx",
      digest: "12b789259aeff1662c50e34ed5ea0fdc3f435ae310d7d8a4fca0aa42326daae3",
    },
    {
      kind: "ARCHIVED",
      date: "2022-01",
      priceUsd: 699,
      source: "wayback/cdx",
      digest: "81a97fc9ad1adca0d578466806a2bdeba046124980466f7497f2f67e18a29f71",
    },
    {
      kind: "ARCHIVED",
      date: "2023-06",
      priceUsd: 749,
      source: "wayback/cdx",
      digest: "1a6643c1c3b61fa8301e3ca0520b694998dc3f83b5b41d68ca928e2aa8a7f6d3",
    },
    {
      kind: "ARCHIVED",
      date: "2024-11",
      priceUsd: 799,
      source: "wayback/cdx",
      digest: "1f087372e86b97d31a8934d702e5456715d734a3eab8d3c707d7727338960bd1",
    },
    {
      kind: "UNKNOWN",
      date: "2025-08",
    },
  ],
  findingDigest: "96b400f70a872e268bf7cf6a960a20b6bb8f2d371ed6ee5449656acfdad039c9",
};

export function isArchived(point: TimelinePoint): point is ArchivedSnapshot {
  return point.kind === "ARCHIVED";
}
