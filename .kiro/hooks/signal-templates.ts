export interface ClaimSet {
  readonly contradictory: string;
  readonly unknown: string;
  readonly offScope: string;
  readonly covered: string;
}

export interface ReadmeSpec {
  readonly heading: string;
  readonly feature: string;
  readonly how: string;
  readonly why: string;
}

export interface SignalSpec {
  readonly id: string;
  readonly signalName: string;
  readonly module: string;
  readonly function: string;
  readonly constantAlias: string;
  readonly decisionRule: string;
  readonly claims: ClaimSet;
  readonly readme: ReadmeSpec;
}

export function analyzerSource(spec: SignalSpec): string {
  return `import {
  ConfidenceLevel,
  KnowledgeState,
  sha256Digest,
  type Finding,
} from "../contracts/evidence";
import { dataKnowledge, type ListingSnapshot, type PhotoObservation } from "./photo-reuse";

export const SIGNAL_NAME = "${spec.signalName}";
export const DECISION_RULE =
  "${spec.decisionRule}";

const RANK_KNOWN = 0;
const RANK_UNKNOWN = 1;
const RANK_CONTRADICTORY = 2;

function attentionRank(state: KnowledgeState): number {
  if (state === KnowledgeState.Contradictory) return RANK_CONTRADICTORY;
  if (state === KnowledgeState.Unknown) return RANK_UNKNOWN;
  return RANK_KNOWN;
}

function aggregateAttention(states: readonly KnowledgeState[]): number {
  return states.reduce((highest, state) => Math.max(highest, attentionRank(state)), 0);
}

function toKnowledge(rank: number): KnowledgeState {
  if (rank >= RANK_CONTRADICTORY) return KnowledgeState.Contradictory;
  if (rank >= RANK_UNKNOWN) return KnowledgeState.Unknown;
  return KnowledgeState.Known;
}

function distinctListingCount(observation: PhotoObservation): number {
  return new Set(observation.listingIds).size;
}

function offScopeCount(snapshot: ListingSnapshot): number {
  return snapshot.observations.filter(
    (observation) => !observation.listingIds.includes(snapshot.listingId)
  ).length;
}

function claimFor(knowledge: KnowledgeState, offScope: number): string {
  if (knowledge === KnowledgeState.Contradictory) return "${spec.claims.contradictory}";
  if (knowledge === KnowledgeState.Unknown) return "${spec.claims.unknown}";
  if (offScope > 0) return "${spec.claims.offScope}";
  return "${spec.claims.covered}";
}

export async function ${spec.function}(snapshot: ListingSnapshot): Promise<Finding> {
  const offScope: number = offScopeCount(snapshot);
  const states: readonly KnowledgeState[] = [
    ...snapshot.receipts.map((receipt) => receipt.knowledge),
    dataKnowledge(snapshot),
  ];
  const knowledge: KnowledgeState = toKnowledge(aggregateAttention(states));
  const claim: string = claimFor(knowledge, offScope);
  const evidence: string = [
    SIGNAL_NAME,
    snapshot.provenance,
    snapshot.listingId,
    claim,
    ...snapshot.observations.map(
      (observation) =>
        observation.imageId +
        ":" +
        distinctListingCount(observation) +
        ":" +
        observation.listingIds.includes(snapshot.listingId)
    ),
    ...snapshot.receipts.map(
      (receipt) => receipt.source.name + ":" + receipt.digest + ":" + receipt.knowledge
    ),
  ].join("|");
  const digest: string = await sha256Digest(evidence);
  const corroborated: boolean = snapshot.receipts.length >= 2;
  return {
    claim,
    source: { name: SIGNAL_NAME, snapshot: snapshot.provenance },
    digest,
    confidence: {
      level: corroborated ? ConfidenceLevel.Corroborated : ConfidenceLevel.SingleSource,
      basis: "${spec.id} rule over " + snapshot.receipts.length + " receipt(s)",
    },
    knowledge,
  };
}
`;
}

export function testSource(spec: SignalSpec): string {
  return `import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  ConfidenceLevel,
  KnowledgeState,
  type EvidenceReceipt,
} from "../contracts/evidence";
import { ALL_SIGNALS } from "../signals/registry";
import {
  dataKnowledge,
  type ListingSnapshot,
  type PhotoObservation,
} from "../signals/photo-reuse";
import {
  ${spec.function},
  SIGNAL_NAME,
} from "../signals/${spec.module}";
import { FIXTURES } from "../fixtures";

const knowledgeArb = fc.constantFrom(
  KnowledgeState.Known,
  KnowledgeState.Unknown,
  KnowledgeState.Contradictory
);

const CLAIMS: readonly string[] = [
  "${spec.claims.contradictory}",
  "${spec.claims.unknown}",
  "${spec.claims.offScope}",
  "${spec.claims.covered}",
];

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
    source: { name: "source-" + index, snapshot: "snapshot-" + index },
    digest: digit.repeat(64),
    confidence: { level: ConfidenceLevel.SingleSource, basis: "source-" + index },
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

const offScopeObservationsArb: fc.Arbitrary<readonly PhotoObservation[]> = fc.array(
  fc.record({
    imageId: fc.string({ minLength: 1, maxLength: 8 }),
    listingIds: fc.array(fc.string({ minLength: 1, maxLength: 8 }), { minLength: 1, maxLength: 3 }),
  }),
  { minLength: 1, maxLength: 4 }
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

describe("${spec.id} properties", () => {
  it("P12_photoScope_knowledgeEqualsAttentionMaxRank", () => {
    fc.assert(
      fc.asyncProperty(snapshotArb, async (snapshot) => {
        const states: readonly KnowledgeState[] = [
          ...snapshot.receipts.map((receipt) => receipt.knowledge),
          dataKnowledge(snapshot),
        ];
        const expected = toKnowledge(aggregateAttention(states));
        const finding = await ${spec.function}(snapshot);
        return finding.knowledge === expected;
      })
    );
  });

  it("P13_photoScope_contradictoryReceiptDominatesKnownReceipts", () => {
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
        const finding = await ${spec.function}(snapshot);
        return finding.knowledge === KnowledgeState.Contradictory;
      })
    );
  });

  it("P14_photoScope_absentObservationsIsUnknown", () => {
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
        const finding = await ${spec.function}(snapshot);
        return finding.knowledge === KnowledgeState.Unknown;
      })
    );
  });

  it("P15_photoScope_isReceiptBackedWellFormedAndDeterministic", () => {
    fc.assert(
      fc.asyncProperty(snapshotArb, async (snapshot) => {
        const first = await ${spec.function}(snapshot);
        const second = await ${spec.function}(snapshot);
        return (
          first.source.name === SIGNAL_NAME &&
          first.source.snapshot === snapshot.provenance &&
          /^[0-9a-f]{64}$/.test(first.digest) &&
          first.digest === second.digest &&
          JSON.stringify(first) === JSON.stringify(second) &&
          CLAIMS.includes(first.claim)
        );
      })
    );
  });

  it("P16_photoScope_offScopeClaimWhenCurrentListingAbsent", () => {
    fc.assert(
      fc.asyncProperty(offScopeObservationsArb, fc.nat(5), async (observations, count) => {
        const receipts = Array.from({ length: count }, (_, index) =>
          makeReceipt(index, KnowledgeState.Known, "1")
        );
        const snapshot: ListingSnapshot = {
          provenance: "pbt-labelled-snapshot",
          listingId: "pbt-listing",
          observations: observations.map((observation) => ({
            imageId: observation.imageId,
            listingIds: ["elsewhere-" + observation.imageId],
          })),
          receipts,
        };
        const finding = await ${spec.function}(snapshot);
        return (
          finding.knowledge === KnowledgeState.Known &&
          finding.claim === "${spec.claims.offScope}"
        );
      })
    );
  });
});

describe("${spec.id} fixtures", () => {
  it("generated registry entry exposes the ${spec.id} signal", () => {
    expect(ALL_SIGNALS.map((signal) => signal.id)).toEqual(["photo-reuse", "${spec.id}"]);
    expect(ALL_SIGNALS.find((signal) => signal.id === SIGNAL_NAME)?.evaluate).toBe(${spec.function});
  });

  it("all five fixtures yield contract-conformant findings", async () => {
    expect(FIXTURES).toHaveLength(5);
    for (const snapshot of FIXTURES) {
      const finding = await ${spec.function}(snapshot);
      expect(finding.source.name).toBe(SIGNAL_NAME);
      expect(finding.source.snapshot).toBe(snapshot.provenance);
      expect(finding.digest).toMatch(/^[0-9a-f]{64}$/);
      expect(Object.values(KnowledgeState)).toContain(finding.knowledge);
      expect(finding.confidence.basis.length).toBeGreaterThan(0);
    }
  });

  it("scope outcomes match the labelled fixtures", async () => {
    const covered = await ${spec.function}(FIXTURES[0]);
    expect(covered.knowledge).toBe(KnowledgeState.Known);
    expect(covered.claim).toBe("${spec.claims.covered}");
    const missing = await ${spec.function}(FIXTURES[1]);
    expect(missing.knowledge).toBe(KnowledgeState.Unknown);
    const conflicting = await ${spec.function}(FIXTURES[2]);
    expect(conflicting.knowledge).toBe(KnowledgeState.Contradictory);
  });
});
`;
}
