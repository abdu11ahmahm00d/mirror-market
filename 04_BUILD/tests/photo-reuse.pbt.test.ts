import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  ConfidenceLevel,
  KnowledgeState,
  type EvidenceReceipt,
} from "../contracts/evidence";
import { SIGNALS } from "../signals/registry";
import {
  dataKnowledge,
  evaluatePhotoReuse,
  REUSE_LISTING_THRESHOLD,
  SIGNAL_NAME,
  type ListingSnapshot,
  type PhotoObservation,
} from "../signals/photo-reuse";
import { FIXTURES } from "../fixtures";

const knowledgeArb = fc.constantFrom(
  KnowledgeState.Known,
  KnowledgeState.Unknown,
  KnowledgeState.Contradictory
);

function attentionRank(knowledge: KnowledgeState): number {
  if (knowledge === KnowledgeState.Contradictory) return 2;
  if (knowledge === KnowledgeState.Unknown) return 1;
  return 0;
}

function aggregateAttention(states: readonly KnowledgeState[]): number {
  return states.reduce((highest, state) => Math.max(highest, attentionRank(state)), 0);
}

function toKnowledge(rank: number): KnowledgeState {
  if (rank >= 2) return KnowledgeState.Contradictory;
  if (rank >= 1) return KnowledgeState.Unknown;
  return KnowledgeState.Known;
}

function makeReceipt(index: number, state: KnowledgeState, digit: string): EvidenceReceipt {
  return {
    claim: "listing claim",
    source: { name: `source-${index}`, snapshot: `snapshot-${index}` },
    digest: digit.repeat(64),
    confidence: { level: ConfidenceLevel.SingleSource, basis: `source-${index}` },
    knowledge: state,
  };
}

const observationsArb: fc.Arbitrary<readonly PhotoObservation[]> = fc.array(
  fc.record({
    imageId: fc.string({ minLength: 1, maxLength: 8 }),
    listingIds: fc.array(fc.string({ minLength: 1, maxLength: 8 }), { maxLength: 5 }),
  }),
  { maxLength: 4 }
);

const hexDigitArb: fc.Arbitrary<string> = fc.integer({ min: 0, max: 15 }).map((n) =>
  n.toString(16)
);

const receiptsArb: fc.Arbitrary<readonly EvidenceReceipt[]> = fc.array(
  fc
    .tuple(fc.nat(999), knowledgeArb, hexDigitArb)
    .map(([index, state, digit]) => makeReceipt(index, state, digit || "0")),
  { maxLength: 6 }
);

const snapshotArb: fc.Arbitrary<ListingSnapshot> = fc.record({
  provenance: fc.constant("pbt-labelled-snapshot"),
  listingId: fc.constant("pbt-listing"),
  observations: observationsArb,
  receipts: receiptsArb,
});

describe("photo-reuse properties", () => {
  it("P8_photoReuse_knowledgeEqualsP7AttentionMaxRank", () => {
    fc.assert(
      fc.asyncProperty(snapshotArb, async (snapshot) => {
        const states: readonly KnowledgeState[] = [
          ...snapshot.receipts.map((receipt) => receipt.knowledge),
          dataKnowledge(snapshot),
        ];
        const expected = toKnowledge(aggregateAttention(states));
        const finding = await evaluatePhotoReuse(snapshot);
        return finding.knowledge === expected;
      })
    );
  });

  it("P9_photoReuse_contradictoryReceiptDominatesKnownReceipts", () => {
    fc.assert(
      fc.asyncProperty(observationsArb, fc.nat(5), async (observations, count) => {
        const known = Array.from({ length: count }, (_, index) =>
          makeReceipt(index, KnowledgeState.Known, "1")
        );
        const snapshot: ListingSnapshot = {
          provenance: "pbt-labelled-snapshot",
          listingId: "pbt-listing",
          observations,
          receipts: [...known, makeReceipt(99, KnowledgeState.Contradictory, "2")],
        };
        const finding = await evaluatePhotoReuse(snapshot);
        return finding.knowledge === KnowledgeState.Contradictory;
      })
    );
  });

  it("P10_photoReuse_absentPhotoDataIsUnknown", () => {
    const knownOrUnknown = fc.constantFrom(KnowledgeState.Known, KnowledgeState.Unknown);
    const boundedReceipts = fc.array(
      fc
        .tuple(fc.nat(999), knownOrUnknown, hexDigitArb)
        .map(([index, state, digit]) => makeReceipt(index, state, digit || "0")),
      { maxLength: 6 }
    );
    fc.assert(
      fc.asyncProperty(boundedReceipts, async (receipts) => {
        const snapshot: ListingSnapshot = {
          provenance: "pbt-labelled-snapshot",
          listingId: "pbt-listing",
          observations: [],
          receipts,
        };
        const finding = await evaluatePhotoReuse(snapshot);
        return finding.knowledge === KnowledgeState.Unknown;
      })
    );
  });

  it("P11_photoReuse_isReceiptBackedWellFormedAndDeterministic", () => {
    fc.assert(
      fc.asyncProperty(snapshotArb, async (snapshot) => {
        const first = await evaluatePhotoReuse(snapshot);
        const second = await evaluatePhotoReuse(snapshot);
        return (
          first.source.name === SIGNAL_NAME &&
          first.source.snapshot === snapshot.provenance &&
          /^[0-9a-f]{64}$/.test(first.digest) &&
          first.digest === second.digest &&
          JSON.stringify(first) === JSON.stringify(second) &&
          !/safe|legit|score/i.test(first.claim)
        );
      })
    );
  });
});

describe("photo-reuse fixtures", () => {
  it("registry exposes the typed photo-reuse signal", () => {
    expect(SIGNALS.map((signal) => signal.id)).toEqual(["photo-reuse", "seller-account-age", "pressure-language"]);
    expect(SIGNALS[0].evaluate).toBe(evaluatePhotoReuse);
  });

  it("all five fixtures yield contract-conformant findings", async () => {
    expect(FIXTURES).toHaveLength(5);
    for (const snapshot of FIXTURES) {
      const finding = await evaluatePhotoReuse(snapshot);
      expect(finding.source.name).toBe(SIGNAL_NAME);
      expect(finding.source.snapshot).toBe(snapshot.provenance);
      expect(finding.digest).toMatch(/^[0-9a-f]{64}$/);
      expect(Object.values(KnowledgeState)).toContain(finding.knowledge);
      expect(finding.confidence.basis.length).toBeGreaterThan(0);
    }
  });

  it("fixture outcomes cover reuse, unknown and contradiction", async () => {
    const outcomes = new Map<string, KnowledgeState>();
    for (const snapshot of FIXTURES) {
      const finding = await evaluatePhotoReuse(snapshot);
      outcomes.set(snapshot.provenance, finding.knowledge);
    }
    expect(outcomes.get("labelled-fixture/reused-photo-marketplace/listing-1001")).toBe(
      KnowledgeState.Known
    );
    expect(outcomes.get("labelled-fixture/missing-photo-data/listing-1002")).toBe(
      KnowledgeState.Unknown
    );
    expect(outcomes.get("labelled-fixture/conflicting-reuse-receipts/listing-1003")).toBe(
      KnowledgeState.Contradictory
    );
    expect(outcomes.get("labelled-fixture/single-listing-unique-photo/listing-1004")).toBe(
      KnowledgeState.Known
    );
    expect(outcomes.get("labelled-fixture/corroborated-reuse-two-sources/listing-1005")).toBe(
      KnowledgeState.Known
    );
  });

  it("reuse claim is threshold-backed and corroboration is reflected", async () => {
    expect(REUSE_LISTING_THRESHOLD).toBe(2);
    const reused = await evaluatePhotoReuse(FIXTURES[0]);
    expect(reused.claim).toContain("reused");
    const unique = await evaluatePhotoReuse(FIXTURES[3]);
    expect(unique.claim).toContain("no photo reuse found");
    const corroborated = await evaluatePhotoReuse(FIXTURES[4]);
    expect(corroborated.confidence.level).toBe(ConfidenceLevel.Corroborated);
    const conflicting = await evaluatePhotoReuse(FIXTURES[2]);
    expect(conflicting.claim).toContain("conflicting");
  });
});
