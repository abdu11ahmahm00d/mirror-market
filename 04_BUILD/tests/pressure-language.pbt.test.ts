import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  ConfidenceLevel,
  KnowledgeState,
  type EvidenceReceipt,
} from "../contracts/evidence";
import type { ListingSnapshot } from "../signals/photo-reuse";
import {
  evaluatePressureLanguage,
  matchedPhraseCount,
  PRESSURE_PHRASE_THRESHOLD,
  PRESSURE_PHRASES,
  SIGNAL_NAME,
} from "../signals/pressure-language";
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

const phrasesArb: fc.Arbitrary<readonly string[]> = fc.array(
  fc.constantFrom(...PRESSURE_PHRASES),
  { maxLength: 6 }
);

const usableTextArb: fc.Arbitrary<string> = phrasesArb.map((phrases) => phrases.join(" "));

const missingTextArb: fc.Arbitrary<string | undefined> = fc.constantFrom(
  undefined,
  "",
  "   ",
  "\n\t"
);

const snapshotArb: fc.Arbitrary<ListingSnapshot> = fc.record({
  provenance: fc.constant("pbt-labelled-snapshot"),
  listingId: fc.constant("pbt-listing"),
  observations: fc.constant([]),
  receipts: receiptsArb,
  listingText: usableTextArb,
});

function makeSnapshot(text: string | undefined, receipts: readonly EvidenceReceipt[]): ListingSnapshot {
  return {
    provenance: "pbt-labelled-snapshot",
    listingId: "pbt-listing",
    observations: [],
    receipts,
    listingText: text,
  };
}

describe("pressure-language properties", () => {
  it("P22_pressureLanguage_knowledgeEqualsAttentionMaxRank", () => {
    fc.assert(
      fc.asyncProperty(snapshotArb, async (snapshot) => {
        const states: readonly KnowledgeState[] = [
          ...snapshot.receipts.map((receipt) => receipt.knowledge),
          snapshot.listingText && snapshot.listingText.trim().length > 0
            ? KnowledgeState.Known
            : KnowledgeState.Unknown,
        ];
        const expected = toKnowledge(aggregateAttention(states));
        const finding = await evaluatePressureLanguage(snapshot);
        return finding.knowledge === expected;
      })
    );
  });

  it("P23_pressureLanguage_contradictoryReceiptDominatesKnownReceipts", () => {
    fc.assert(
      fc.asyncProperty(usableTextArb, fc.nat(5), async (text, count) => {
        const known = Array.from({ length: count }, (_, index) =>
          makeReceipt(index, KnowledgeState.Known, "1")
        );
        const finding = await evaluatePressureLanguage(
          makeSnapshot(text, [...known, makeReceipt(99, KnowledgeState.Contradictory, "2")])
        );
        return finding.knowledge === KnowledgeState.Contradictory;
      })
    );
  });

  it("P24_pressureLanguage_missingOrEmptyTextIsUnknown", () => {
    fc.assert(
      fc.asyncProperty(missingTextArb, boundedReceiptsArb, async (text, receipts) => {
        const finding = await evaluatePressureLanguage(makeSnapshot(text, receipts));
        return finding.knowledge === KnowledgeState.Unknown;
      })
    );
  });

  it("P25_pressureLanguage_isReceiptBackedWellFormedAndDeterministic", () => {
    fc.assert(
      fc.asyncProperty(snapshotArb, async (snapshot) => {
        const first = await evaluatePressureLanguage(snapshot);
        const second = await evaluatePressureLanguage(snapshot);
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

  it("P26_pressureLanguage_threeDistinctPhrasesIsTheHardThreshold", () => {
    fc.assert(
      fc.asyncProperty(phrasesArb, async (phrases) => {
        const snapshot = makeSnapshot(
          phrases.join(" "),
          [makeReceipt(1, KnowledgeState.Known, "1")]
        );
        const distinct = new Set(phrases).size;
        const count = matchedPhraseCount(snapshot);
        const finding = await evaluatePressureLanguage(snapshot);
        const flagged =
          finding.claim === "three or more listed pressure phrases detected in listing text";
        return count === distinct && flagged === (distinct >= PRESSURE_PHRASE_THRESHOLD);
      })
    );
  });
});

describe("pressure-language fixtures", () => {
  it("registry exposes the pressure-language signal", () => {
    expect(PRESSURE_PHRASE_THRESHOLD).toBe(3);
    const finding = FIXTURES.map((snapshot) => snapshot.listingText);
    expect(finding.every((text) => typeof text === "string")).toBe(true);
  });

  it("all five fixtures yield contract-conformant findings", async () => {
    expect(FIXTURES).toHaveLength(5);
    for (const snapshot of FIXTURES) {
      const finding = await evaluatePressureLanguage(snapshot);
      expect(finding.source.name).toBe(SIGNAL_NAME);
      expect(finding.source.snapshot).toBe(snapshot.provenance);
      expect(finding.digest).toMatch(/^[0-9a-f]{64}$/);
      expect(Object.values(KnowledgeState)).toContain(finding.knowledge);
      expect(finding.confidence.basis.length).toBeGreaterThan(0);
    }
  });

  it("pressure-language outcomes match the labelled fixtures", async () => {
    const flagged = await evaluatePressureLanguage(FIXTURES[0]);
    expect(flagged.knowledge).toBe(KnowledgeState.Known);
    expect(flagged.claim).toBe("three or more listed pressure phrases detected in listing text");
    const missing = await evaluatePressureLanguage(FIXTURES[1]);
    expect(missing.knowledge).toBe(KnowledgeState.Unknown);
    const conflicting = await evaluatePressureLanguage(FIXTURES[2]);
    expect(conflicting.knowledge).toBe(KnowledgeState.Contradictory);
    const quiet = await evaluatePressureLanguage(FIXTURES[3]);
    expect(quiet.claim).toBe("fewer than three listed pressure phrases detected in listing text");
    const corroborated = await evaluatePressureLanguage(FIXTURES[4]);
    expect(corroborated.knowledge).toBe(KnowledgeState.Known);
    expect(corroborated.claim).toBe("three or more listed pressure phrases detected in listing text");
    expect(corroborated.confidence.level).toBe(ConfidenceLevel.Corroborated);
  });
});
