import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  HF_MODEL,
  claimsFor,
  normalizeAccountAgeDays,
  normalizePressurePhrases,
  parseModelClaims,
  userPromptFor,
} from "../adapters/extraction";
import {
  ConfidenceLevel,
  KnowledgeState,
  sha256Digest,
} from "../../contracts/evidence";
import type { ClaimCandidates } from "../adapters";
import { evaluatePhotoReuse, type ListingSnapshot } from "../../signals/photo-reuse";
import { evaluateSellerAccountAge } from "../../signals/seller-account-age";
import { evaluatePressureLanguage } from "../../signals/pressure-language";

const PROVENANCE = `live:hf:${HF_MODEL}@2026-11-23T00:00:00.000Z`;

async function snapshotFromClaims(
  claims: ClaimCandidates,
  normalizedText: string
): Promise<ListingSnapshot> {
  const receipt = {
    claim: "live:hf extraction produced source-checked claims",
    source: { name: PROVENANCE, snapshot: normalizedText },
    digest: await sha256Digest(`${PROVENANCE}|${normalizedText}`),
    confidence: { level: ConfidenceLevel.SingleSource, basis: "unit claim mapping" },
    knowledge: KnowledgeState.Known,
  };
  return {
    provenance: PROVENANCE,
    listingId: "unit-listing",
    observations: [],
    receipts: [receipt],
    ...(claims.accountAgeDays === undefined ? {} : { accountAgeDays: claims.accountAgeDays }),
    listingText: normalizedText,
  };
}

describe("extraction normalization properties", () => {
  it("P1_sourced_account_age_is_preserved", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 36500 }), (age) => {
        const text = `seller account age is ${age} days old`;
        return normalizeAccountAgeDays(age, text) === age;
      })
    );
  });

  it("P2_unsourced_account_age_is_discarded", () => {
    const text = "seller account age is unspecified in this listing";
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 99999 }), (age) => {
        return normalizeAccountAgeDays(age, text) === undefined;
      })
    );
  });

  it("P3_invalid_account_age_shapes_are_discarded", () => {
    const invalid: readonly unknown[] = [1.5, -1, "5", null, true, NaN, Infinity, 36501];
    for (const value of invalid) {
      expect(normalizeAccountAgeDays(value, "account age 5 days")).toBeUndefined();
    }
  });

  it("P4_pressure_phrases_are_sourced_unique_and_lowercased", () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ minLength: 1, maxLength: 12 }), { maxLength: 6 }),
        (raws) => {
          const text = `Listing: ${raws.join(" ")} act now`;
          const value = [...raws, "ACT NOW", "not in source", "", "act now"];
          const phrases = normalizePressurePhrases(value, text);
          const source = text.toLowerCase();
          return (
            phrases.every((phrase) => source.includes(phrase) && phrase === phrase.toLowerCase()) &&
            new Set(phrases).size === phrases.length &&
            phrases.includes("act now") &&
            !phrases.includes("not in source")
          );
        }
      )
    );
  });

  it("P5_claims_never_invent_a_number_absent_from_source", () => {
    fc.assert(
      fc.asyncProperty(fc.string(), fc.integer({ min: 0, max: 9999 }), async (text, age) => {
        const claims = claimsFor({ accountAgeDays: age, pressurePhrases: [] }, text);
        return claims.accountAgeDays === undefined || text.includes(String(claims.accountAgeDays));
      })
    );
  });
});

describe("extraction parsing", () => {
  it("parses clean and wrapped claim objects", () => {
    expect(parseModelClaims('{"accountAgeDays": 5, "pressurePhrases": ["act now"]}')).toEqual({
      accountAgeDays: 5,
      pressurePhrases: ["act now"],
    });
    expect(parseModelClaims('Here you go:\n```json\n{"accountAgeDays": null}\n```')).toEqual({
      accountAgeDays: null,
    });
  });

  it("discards malformed and wrong-typed output", () => {
    expect(parseModelClaims("not json")).toBeUndefined();
    expect(parseModelClaims('{"accountAgeDays": "5"}')).toBeUndefined();
    expect(parseModelClaims('{"accountAgeDays": -1}')).toBeUndefined();
    expect(parseModelClaims('{"accountAgeDays": 1.5}')).toBeUndefined();
    expect(parseModelClaims("x".repeat(9000))).toBeUndefined();
  });

  it("strips non-claim keys instead of trusting them", () => {
    const parsed = parseModelClaims('{"accountAgeDays": 5, "risk": "HIGH", "score": 9}');
    expect(parsed).toEqual({ accountAgeDays: 5 });
  });

  it("maps parsed output into source-checked claims only", () => {
    const text = "seller account age is 5 days. Act now, last chance.";
    expect(
      claimsFor({ accountAgeDays: 5, pressurePhrases: ["ACT NOW", "ghost"] }, text)
    ).toEqual({ accountAgeDays: 5, pressurePhrases: ["act now"] });
    expect(claimsFor({ accountAgeDays: 9, pressurePhrases: [] }, text)).toEqual({});
    expect(claimsFor({ accountAgeDays: null, pressurePhrases: [] }, text)).toEqual({});
  });

  it("prompt carries the listing and the claim shape", () => {
    const prompt = userPromptFor("camera for sale");
    expect(prompt).toContain("camera for sale");
    expect(prompt).toContain("accountAgeDays");
    expect(prompt).toContain("pressurePhrases");
  });
});

describe("claim to snapshot mapping", () => {
  it("sourced age yields a known engine finding with a digest", async () => {
    const text = "seller account age is 5 days. act now limited time last chance";
    const claims = claimsFor({ accountAgeDays: 5, pressurePhrases: [] }, text);
    const snapshot = await snapshotFromClaims(claims, text);
    expect(snapshot.accountAgeDays).toBe(5);
    const finding = await evaluateSellerAccountAge(snapshot);
    expect(finding.knowledge).toBe(KnowledgeState.Known);
    expect(finding.claim).toContain("younger than thirty days");
    expect(finding.digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it("missing facts yield UNKNOWN findings without invented values", async () => {
    const text = "vintage camera for sale";
    const claims = claimsFor({ accountAgeDays: 12, pressurePhrases: ["urgent"] }, text);
    const snapshot = await snapshotFromClaims(claims, text);
    expect(snapshot.accountAgeDays).toBeUndefined();
    const ageFinding = await evaluateSellerAccountAge(snapshot);
    expect(ageFinding.knowledge).toBe(KnowledgeState.Unknown);
    expect(ageFinding.claim).not.toMatch(/\d/);
    expect(ageFinding.digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it("single-listing photo data stays UNKNOWN regardless of receipts", async () => {
    const snapshot = await snapshotFromClaims({}, "camera for sale");
    const finding = await evaluatePhotoReuse(snapshot);
    expect(snapshot.observations).toEqual([]);
    expect(finding.knowledge).toBe(KnowledgeState.Unknown);
    expect(finding.claim).toContain("unknown");
  });

  it("pressure evidence follows the unchanged deterministic rule", async () => {
    const flagged = await snapshotFromClaims({}, "act now limited time last chance");
    expect((await evaluatePressureLanguage(flagged)).claim).toContain("three or more");
    const quiet = await snapshotFromClaims({}, "vintage camera for sale");
    expect((await evaluatePressureLanguage(quiet)).claim).toContain("fewer than three");
  });
});
