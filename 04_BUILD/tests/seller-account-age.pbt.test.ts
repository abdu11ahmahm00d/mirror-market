import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  ConfidenceLevel,
  KnowledgeState,
  type EvidenceReceipt,
} from "../contracts/evidence";
import { ALL_SIGNALS, SIGNALS } from "../signals/registry";
import type { ListingSnapshot } from "../signals/photo-reuse";
import {
  ACCOUNT_AGE_MIN_DAYS,
  dataKnowledgeForAge,
  evaluateSellerAccountAge,
  SIGNAL_NAME,
} from "../signals/seller-account-age";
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

const hexDigitArb: fc.Arbitrary<string> = fc.integer({ min: 0, max: 15 }).map((n) =>
  n.toString(16)
);

const receiptsArb: fc.Arbitrary<readonly EvidenceReceipt[]> = fc.array(
  fc
    .tuple(fc.nat(999), knowledgeArb, hexDigitArb)
    .map(([index, state, digit]) => makeReceipt(index, state, digit || "0")),
  { maxLength: 6 }
);

const boundedReceiptsArb: fc.Arbitrary<readonly EvidenceReceipt[]> = fc.array(
  fc
    .tuple(fc.nat(999), fc.constantFrom(KnowledgeState.Known, KnowledgeState.Unknown), hexDigitArb)
    .map(([index, state, digit]) => makeReceipt(index, state, digit || "0")),
  { maxLength: 6 }
);

const ageArb: fc.Arbitrary<number | undefined> = fc.oneof(
  fc.constant(undefined),
  fc.constant(-1),
  fc.constant(Number.NaN),
  fc.integer({ min: 0, max: 1000 })
);

const invalidAgeArb: fc.Arbitrary<number | undefined> = fc.constantFrom(
  undefined,
  -1,
  Number.NaN,
  -30
);

const snapshotArb: fc.Arbitrary<ListingSnapshot> = fc.record({
  provenance: fc.constant("pbt-labelled-snapshot"),
  listingId: fc.constant("pbt-listing"),
  observations: fc.constant([]),
  receipts: receiptsArb,
  accountAgeDays: ageArb,
  listingText: fc.constant(""),
});

function makeSnapshot(age: number | undefined, receipts: readonly EvidenceReceipt[]): ListingSnapshot {
  return {
    provenance: "pbt-labelled-snapshot",
    listingId: "pbt-listing",
    observations: [],
    receipts,
    accountAgeDays: age,
  };
}

describe("seller-account-age properties", () => {
  it("P17_sellerAccountAge_knowledgeEqualsAttentionMaxRank", () => {
    fc.assert(
      fc.asyncProperty(snapshotArb, async (snapshot) => {
        const states: readonly KnowledgeState[] = [
          ...snapshot.receipts.map((receipt) => receipt.knowledge),
          dataKnowledgeForAge(snapshot),
        ];
        const expected = toKnowledge(aggregateAttention(states));
        const finding = await evaluateSellerAccountAge(snapshot);
        return finding.knowledge === expected;
      })
    );
  });

  it("P18_sellerAccountAge_contradictoryReceiptDominatesKnownReceipts", () => {
    fc.assert(
      fc.asyncProperty(ageArb, fc.nat(5), async (age, count) => {
        const known = Array.from({ length: count }, (_, index) =>
          makeReceipt(index, KnowledgeState.Known, "1")
        );
        const snapshot = makeSnapshot(age, [
          ...known,
          makeReceipt(99, KnowledgeState.Contradictory, "2"),
        ]);
        const finding = await evaluateSellerAccountAge(snapshot);
        return finding.knowledge === KnowledgeState.Contradictory;
      })
    );
  });

  it("P19_sellerAccountAge_missingOrInvalidAgeIsUnknown", () => {
    fc.assert(
      fc.asyncProperty(invalidAgeArb, boundedReceiptsArb, async (age, receipts) => {
        const finding = await evaluateSellerAccountAge(makeSnapshot(age, receipts));
        return finding.knowledge === KnowledgeState.Unknown;
      })
    );
  });

  it("P20_sellerAccountAge_isReceiptBackedWellFormedAndDeterministic", () => {
    fc.assert(
      fc.asyncProperty(snapshotArb, async (snapshot) => {
        const first = await evaluateSellerAccountAge(snapshot);
        const second = await evaluateSellerAccountAge(snapshot);
        return (
          first.source.name === SIGNAL_NAME &&
          first.source.snapshot === snapshot.provenance &&
          /^[0-9a-f]{64}$/.test(first.digest) &&
          first.digest === second.digest &&
          JSON.stringify(first) === JSON.stringify(second) &&
          !/safe|legit|score|trusted|clean|verified|fraud|scam|\d/i.test(first.claim)
        );
      })
    );
  });

  it("P21_sellerAccountAge_thresholdIsThirtyDays", () => {
    fc.assert(
      fc.asyncProperty(fc.boolean(), async (below) => {
        const age = below ? ACCOUNT_AGE_MIN_DAYS - 1 : ACCOUNT_AGE_MIN_DAYS;
        const finding = await evaluateSellerAccountAge(
          makeSnapshot(age, [makeReceipt(1, KnowledgeState.Known, "1")])
        );
        return below
          ? finding.claim === "seller account is younger than thirty days"
          : finding.claim === "seller account is at least thirty days";
      })
    );
  });
});

describe("seller-account-age registry and fixtures", () => {
  it("registry declares three pure signals and four total signals", () => {
    expect(SIGNALS).toHaveLength(3);
    expect(ALL_SIGNALS).toHaveLength(4);
    expect(new Set(ALL_SIGNALS.map((signal) => signal.id)).size).toBe(4);
    expect(SIGNALS.find((signal) => signal.id === SIGNAL_NAME)?.evaluate).toBe(
      evaluateSellerAccountAge
    );
  });

  it("all five fixtures yield contract-conformant findings", async () => {
    expect(FIXTURES).toHaveLength(5);
    for (const snapshot of FIXTURES) {
      const finding = await evaluateSellerAccountAge(snapshot);
      expect(finding.source.name).toBe(SIGNAL_NAME);
      expect(finding.source.snapshot).toBe(snapshot.provenance);
      expect(finding.digest).toMatch(/^[0-9a-f]{64}$/);
      expect(Object.values(KnowledgeState)).toContain(finding.knowledge);
      expect(finding.confidence.basis.length).toBeGreaterThan(0);
    }
  });

  it("account age outcomes match the labelled fixtures", async () => {
    const young = await evaluateSellerAccountAge(FIXTURES[0]);
    expect(young.knowledge).toBe(KnowledgeState.Known);
    expect(young.claim).toBe("seller account is younger than thirty days");
    const missing = await evaluateSellerAccountAge(FIXTURES[1]);
    expect(missing.knowledge).toBe(KnowledgeState.Unknown);
    const conflicting = await evaluateSellerAccountAge(FIXTURES[2]);
    expect(conflicting.knowledge).toBe(KnowledgeState.Contradictory);
    const established = await evaluateSellerAccountAge(FIXTURES[3]);
    expect(established.claim).toBe("seller account is at least thirty days");
    const corroborated = await evaluateSellerAccountAge(FIXTURES[4]);
    expect(corroborated.knowledge).toBe(KnowledgeState.Known);
    expect(corroborated.confidence.level).toBe(ConfidenceLevel.Corroborated);
  });
});
