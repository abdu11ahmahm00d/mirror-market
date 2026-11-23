# Hook trace - AFTER generation

- Hook: `.kiro/hooks/generate-signal.json`
- Spec: `.kiro/specs/photo-scope.signal.json`
- Invocation: `node .kiro/hooks/generate-signal.ts --spec .kiro/specs/photo-scope.signal.json`
- Base commit: `4ca9aac`
- Working tree: `M 04_BUILD/signals/registry.ts
 M README.md
?? .kiro/
?? 04_BUILD/signals/photo-scope.ts
?? 04_BUILD/tests/photo-scope.pbt.test.ts
?? 04_BUILD/ui/`

## Files created by the hook

- `04_BUILD/signals/photo-scope.ts` - sha256 `244da2ac9dc4991c93f7b9cf586c77efbcf3593ce735905f9f133d35bc7f82aa`
- `04_BUILD/tests/photo-scope.pbt.test.ts` - sha256 `a498a735935159552919653f6b338e3c512aaa24ee6852b2e41b2e7ba4534ce1`

```ts
import {
  ConfidenceLevel,
  KnowledgeState,
  sha256Digest,
  type Finding,
} from "../contracts/evidence";
import { dataKnowledge, type ListingSnapshot, type PhotoObservation } from "./photo-reuse";

export const SIGNAL_NAME = "photo-scope";
export const DECISION_RULE =
  "photo scope covers current listing when every observation lists it; contradiction dominates; absent data is unknown";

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
  if (knowledge === KnowledgeState.Contradictory) return "conflicting photo-scope evidence across receipts";
  if (knowledge === KnowledgeState.Unknown) return "photo scope unknown: no conclusive photo data";
  if (offScope > 0) return "photo observed on other listings but not this one";
  return "photo evidence covers this listing";
}

export async function evaluatePhotoScope(snapshot: ListingSnapshot): Promise<Finding> {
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
      basis: "photo-scope rule over " + snapshot.receipts.length + " receipt(s)",
    },
    knowledge,
  };
}
```

```ts
import { describe, it, expect } from "vitest";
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
  evaluatePhotoScope,
  SIGNAL_NAME,
} from "../signals/photo-scope";
import { FIXTURES } from "../fixtures";

const knowledgeArb = fc.constantFrom(
  KnowledgeState.Known,
  KnowledgeState.Unknown,
  KnowledgeState.Contradictory
);

const CLAIMS: readonly string[] = [
  "conflicting photo-scope evidence across receipts",
  "photo scope unknown: no conclusive photo data",
  "photo observed on other listings but not this one",
  "photo evidence covers this listing",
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

describe("photo-scope properties", () => {
  it("P12_photoScope_knowledgeEqualsAttentionMaxRank", () => {
    fc.assert(
      fc.asyncProperty(snapshotArb, async (snapshot) => {
        const states: readonly KnowledgeState[] = [
          ...snapshot.receipts.map((receipt) => receipt.knowledge),
          dataKnowledge(snapshot),
        ];
        const expected = toKnowledge(aggregateAttention(states));
        const finding = await evaluatePhotoScope(snapshot);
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
        const finding = await evaluatePhotoScope(snapshot);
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
        const finding = await evaluatePhotoScope(snapshot);
        return finding.knowledge === KnowledgeState.Unknown;
      })
    );
  });

  it("P15_photoScope_isReceiptBackedWellFormedAndDeterministic", () => {
    fc.assert(
      fc.asyncProperty(snapshotArb, async (snapshot) => {
        const first = await evaluatePhotoScope(snapshot);
        const second = await evaluatePhotoScope(snapshot);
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
        const finding = await evaluatePhotoScope(snapshot);
        return (
          finding.knowledge === KnowledgeState.Known &&
          finding.claim === "photo observed on other listings but not this one"
        );
      })
    );
  });
});

describe("photo-scope fixtures", () => {
  it("generated registry entry exposes the photo-scope signal", () => {
    expect(ALL_SIGNALS.map((signal) => signal.id)).toEqual(["photo-reuse", "photo-scope"]);
    expect(ALL_SIGNALS.find((signal) => signal.id === SIGNAL_NAME)?.evaluate).toBe(evaluatePhotoScope);
  });

  it("all five fixtures yield contract-conformant findings", async () => {
    expect(FIXTURES).toHaveLength(5);
    for (const snapshot of FIXTURES) {
      const finding = await evaluatePhotoScope(snapshot);
      expect(finding.source.name).toBe(SIGNAL_NAME);
      expect(finding.source.snapshot).toBe(snapshot.provenance);
      expect(finding.digest).toMatch(/^[0-9a-f]{64}$/);
      expect(Object.values(KnowledgeState)).toContain(finding.knowledge);
      expect(finding.confidence.basis.length).toBeGreaterThan(0);
    }
  });

  it("scope outcomes match the labelled fixtures", async () => {
    const covered = await evaluatePhotoScope(FIXTURES[0]);
    expect(covered.knowledge).toBe(KnowledgeState.Known);
    expect(covered.claim).toBe("photo evidence covers this listing");
    const missing = await evaluatePhotoScope(FIXTURES[1]);
    expect(missing.knowledge).toBe(KnowledgeState.Unknown);
    const conflicting = await evaluatePhotoScope(FIXTURES[2]);
    expect(conflicting.knowledge).toBe(KnowledgeState.Contradictory);
  });
});
```

## Tracked-file diff produced by the hook

```diff
diff --git a/04_BUILD/signals/registry.ts b/04_BUILD/signals/registry.ts
index 37e21a9..260a0a9 100644
--- a/04_BUILD/signals/registry.ts
+++ b/04_BUILD/signals/registry.ts
@@ -1,7 +1,11 @@
 import type { Finding } from "../contracts/evidence";
 import { evaluatePhotoReuse, SIGNAL_NAME, type ListingSnapshot } from "./photo-reuse";
+import {
+  evaluatePhotoScope,
+  SIGNAL_NAME as PHOTO_SCOPE_SIGNAL_NAME,
+} from "./photo-scope";
 
-export type SignalId = typeof SIGNAL_NAME;
+export type SignalId = typeof SIGNAL_NAME | typeof PHOTO_SCOPE_SIGNAL_NAME;
 
 export interface SignalDefinition {
   readonly id: SignalId;
@@ -11,3 +15,9 @@ export interface SignalDefinition {
 export const SIGNALS: readonly SignalDefinition[] = [
   { id: "photo-reuse", evaluate: evaluatePhotoReuse },
 ];
+
+const GENERATED_SIGNALS: readonly SignalDefinition[] = [
+  { id: PHOTO_SCOPE_SIGNAL_NAME, evaluate: evaluatePhotoScope },
+];
+
+export const ALL_SIGNALS: readonly SignalDefinition[] = [...SIGNALS, ...GENERATED_SIGNALS];
diff --git a/README.md b/README.md
index ee17cdd..cd60127 100644
--- a/README.md
+++ b/README.md
@@ -31,3 +31,9 @@ Severity ghosts, trust scores, graveyards, one-engine-two-apps novelty, "risk wi
 6. Sub-3-minute video, Kiro feature table, writeup with prior-art citations
 
 See `01_DECISION/BUILD_DECISION_ADDENDUM.md` and `01_DECISION/INJECTION_CANDIDATES.md` for the full rationale.
+
+## Hook-generated signal row
+
+| Feature | How | Why It Mattered |
+| --- | --- | --- |
+| Photo scope (hook-generated fourth signal) | `.kiro/hooks/generate-signal.json` fires on `.kiro/specs/photo-scope.signal.json` and emits analyzer + PBT test + registry entry | Proves the Kiro hook fires with a reviewer-checkable before/after artifact diff, not just a configured hook |
```

## Diff stat

```text
04_BUILD/signals/registry.ts | 12 +++++++++++-
 README.md                    |  6 ++++++
 2 files changed, 17 insertions(+), 1 deletion(-)
```

## registry.ts after

```ts
import type { Finding } from "../contracts/evidence";
import { evaluatePhotoReuse, SIGNAL_NAME, type ListingSnapshot } from "./photo-reuse";
import {
  evaluatePhotoScope,
  SIGNAL_NAME as PHOTO_SCOPE_SIGNAL_NAME,
} from "./photo-scope";

export type SignalId = typeof SIGNAL_NAME | typeof PHOTO_SCOPE_SIGNAL_NAME;

export interface SignalDefinition {
  readonly id: SignalId;
  readonly evaluate: (snapshot: ListingSnapshot) => Promise<Finding>;
}

export const SIGNALS: readonly SignalDefinition[] = [
  { id: "photo-reuse", evaluate: evaluatePhotoReuse },
];

const GENERATED_SIGNALS: readonly SignalDefinition[] = [
  { id: PHOTO_SCOPE_SIGNAL_NAME, evaluate: evaluatePhotoScope },
];

export const ALL_SIGNALS: readonly SignalDefinition[] = [...SIGNALS, ...GENERATED_SIGNALS];
```

## README.md after

```md
# kiro - Mirror Market (BUILD)

Folder name note: Windows does not allow `:` in paths, so `kiro: Mirror Market` is stored as `kiro - Mirror Market`.

Deadline: **4 December 2026, 2:00 PM PST / 5:00 PM EST**.

## Status: BUILD — research frozen 2026-11-22, build started 2026-11-23

## Folder map

- `01_DECISION/` — the frozen decision, addendum, prior-art register, injection candidates, archive-price feasibility, pitch and score. Read these first.
- `02_REFERENCE/` — the original idea file, idea-bank index, both takeaway corpora, 2026 logistics/submissions and credit plan.
- `03_COMPETITORS/` — full documentation for the highest-signal 2025 winners and 2026 submissions (collisions and steals).
- `04_BUILD/` — empty. The actual project code and `.kiro/` artifacts go here.

## The one-paragraph brief

A buyer-side secondhand-listing x-ray. Paste a listing; show what the PAGE HIDES — photo provenance, seller account age, comparable-sale prices, archived retail price history (Wayback), pressure language, removed fields. Every finding is a receipt with a source, never a bare score. Unknown is first-class; green means "no known red flags found", never "legit". Output includes a downloadable "what to ask the seller" card. Kiro mechanism: one generator hook proven firing on camera, deterministic engine, PBT, read-only MCP tools, Kiro feature table in the writeup.

## Do NOT headline (all occupied in 2025/2026)

Severity ghosts, trust scores, graveyards, one-engine-two-apps novelty, "risk with reasons" as the differentiator, configured-but-unfiring hooks.

## Build order

1. Repo hygiene + `.kiro/` foundation (public first commit, `.kiro` never gitignored)
2. Evidence contract + correctness properties first
3. Three pure signals + analyzer rendering on five preloaded listings
4. The hook and steering; generate the fourth signal THROUGH the hook on camera
5. Ghost DOM (DOM -> truth map) + receipts rail + seller-handoff card + Price Past timeline
6. Sub-3-minute video, Kiro feature table, writeup with prior-art citations

See `01_DECISION/BUILD_DECISION_ADDENDUM.md` and `01_DECISION/INJECTION_CANDIDATES.md` for the full rationale.

## Hook-generated signal row

| Feature | How | Why It Mattered |
| --- | --- | --- |
| Photo scope (hook-generated fourth signal) | `.kiro/hooks/generate-signal.json` fires on `.kiro/specs/photo-scope.signal.json` and emits analyzer + PBT test + registry entry | Proves the Kiro hook fires with a reviewer-checkable before/after artifact diff, not just a configured hook |
```
