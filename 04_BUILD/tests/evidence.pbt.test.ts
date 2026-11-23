import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  canonicalize,
  sha256Digest,
  verifyMutationThenRevert,
  KnowledgeState,
  ConfidenceLevel,
  type Finding,
} from "../contracts/evidence";

const PROBE = "\u0001MM-PROBE\u0001";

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

function aggregateAttention(receipts: readonly Finding[]): number {
  return receipts.reduce((highest, receipt) => Math.max(highest, attentionRank(receipt.knowledge)), 0);
}

function makeReceipt(
  claim: string,
  name: string,
  digest: string,
  knowledge: KnowledgeState,
  level: ConfidenceLevel
): Finding {
  return {
    claim,
    source: { name, snapshot: name },
    digest,
    confidence: { level, basis: name },
    knowledge,
  };
}

function baseReceipt(knowledge: KnowledgeState): Finding {
  return makeReceipt("listing claim", "source-A", "0".repeat(64), knowledge, ConfidenceLevel.Direct);
}

function addedReceipt(knowledge: KnowledgeState): Finding {
  return makeReceipt("listing claim", "source-B", "1".repeat(64), knowledge, ConfidenceLevel.SingleSource);
}

const naiveMoreEvidenceLowersRisk = fc.property(
  knowledgeArb,
  knowledgeArb,
  (base, added) => {
    const initial = [baseReceipt(base)];
    const extended = [baseReceipt(base), addedReceipt(added)];
    return aggregateAttention(extended) <= aggregateAttention(initial);
  }
);

describe("evidence contract properties", () => {
  it("P1_canonicalize_isIdempotent_andNormalizesWhitespace", () => {
    fc.assert(
      fc.property(fc.string(), (input) => {
        const once = canonicalize(input);
        const twice = canonicalize(once);
        return once === twice && !/^\s|\s$/.test(once) && !/\s{2,}/.test(once);
      })
    );
  });

  it("P2_sha256Digest_isCanonicalizationInvariant_andWellFormed", () => {
    fc.assert(
      fc.asyncProperty(fc.string(), fc.string(), async (left, right) => {
        const reformatted = `  ${left}\t\n  ${right}  `;
        const normalized = `${left} ${right}`;
        const first = await sha256Digest(reformatted);
        const second = await sha256Digest(normalized);
        return /^[0-9a-f]{64}$/.test(first) && first === second;
      })
    );
  });

  it("P3_sha256Digest_changesWithCanonicalContent", () => {
    fc.assert(
      fc.asyncProperty(fc.string(), fc.string(), async (left, right) => {
        fc.pre(canonicalize(left) !== canonicalize(right));
        const digests = await Promise.all([sha256Digest(left), sha256Digest(right)]);
        return digests[0] !== digests[1];
      })
    );
  });

  it("P4_verifyMutationThenRevert_verifiesWhenProbeIsAbsentAndReverts", () => {
    fc.assert(
      fc.asyncProperty(fc.string(), fc.integer({ min: 0, max: 32 }), async (stable, offset) => {
        fc.pre(!stable.includes(PROBE));
        const index = offset % (stable.length + 1);
        const probed = stable.slice(0, index) + PROBE + stable.slice(index);
        const outcome = await verifyMutationThenRevert(stable, probed, PROBE);
        const expectedDigest = await sha256Digest(stable);
        return outcome.status === "VERIFIED" && outcome.source === canonicalize(stable) && outcome.digest === expectedDigest;
      })
    );
  });

  it("P5_verifyMutationThenRevert_failsClosed_whenSourceCannotBeTrusted", () => {
    fc.assert(
      fc.asyncProperty(fc.string(), async (stable) => {
        fc.pre(!stable.includes(PROBE));
        const noMutation = await verifyMutationThenRevert(stable, stable, PROBE);
        const contaminatedStable = stable + PROBE;
        const badRevert = await verifyMutationThenRevert(contaminatedStable, contaminatedStable + PROBE, PROBE);
        return (
          noMutation.status === "UNVERIFIED" &&
          badRevert.status === "UNVERIFIED" &&
          !("digest" in noMutation) &&
          !("digest" in badRevert)
        );
      })
    );
  });

  it("P6_naiveMoreEvidenceLowersRisk_isFalsified", () => {
    const result = fc.check(naiveMoreEvidenceLowersRisk, { seed: 20261123, numRuns: 100 });
    expect(result.failed).toBe(true);
    expect(result.counterexample).toEqual([KnowledgeState.Known, KnowledgeState.Contradictory]);
    expect(result.seed).toBe(20261123);
  });

  it("P7_correctedRule_attentionIsMaxRankAndContradictionDominates", () => {
    fc.assert(
      fc.property(fc.array(knowledgeArb, { maxLength: 8 }), (states) => {
        const receipts = states.map((state, index) =>
          makeReceipt("listing claim", `source-${index}`, "0".repeat(64), state, ConfidenceLevel.SingleSource)
        );
        const expectedMax = states.reduce((highest, state) => Math.max(highest, attentionRank(state)), 0);
        const withContradiction = [...receipts, addedReceipt(KnowledgeState.Contradictory)];
        return aggregateAttention(receipts) === expectedMax && aggregateAttention(withContradiction) === 2;
      })
    );
  });
});