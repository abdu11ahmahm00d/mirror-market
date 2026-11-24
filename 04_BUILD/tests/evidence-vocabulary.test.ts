import { describe, expect, it } from "vitest";
import type { TraceStatus } from "../contracts/adapter-trace";
import { ConfidenceLevel, KnowledgeState } from "../contracts/evidence";
import {
  CONFIDENCE_LABEL,
  CONFIDENCE_VALUES,
  ConfidenceWireSchema,
  KNOWLEDGE_LABEL,
  KNOWLEDGE_VALUES,
  KnowledgeWireSchema,
  STATUS_LABEL,
  STATUS_VALUES,
  StatusWireSchema,
  decodeConfidence,
  decodeKnowledge,
  decodeStatus,
  encodeConfidence,
  encodeKnowledge,
  encodeStatus,
} from "../contracts/evidence-vocabulary";
import { AnalyzeResponseSchema } from "../server/schemas";

function payloadFor(knowledge: string, confidence: string, status: string): unknown {
  return {
    snapshot: { provenance: "unit", listingId: "listing", observations: [], receipts: [] },
    findings: [
      {
        claim: "claim",
        source: { name: "source", snapshot: "snapshot" },
        digest: "a".repeat(64),
        confidence: { level: confidence, basis: "basis" },
        knowledge,
      },
    ],
    trace: [{ adapter: "adapter", status, durationMs: 0 }],
  };
}

describe("canonical vocabulary values", () => {
  it("spells knowledge and confidence exactly as the byte-frozen enums", () => {
    expect([...KNOWLEDGE_VALUES]).toEqual(Object.values(KnowledgeState));
    expect([...CONFIDENCE_VALUES]).toEqual(Object.values(ConfidenceLevel));
  });

  it("spells status in the canonical uppercase set", () => {
    expect([...STATUS_VALUES]).toEqual(["OK", "UNKNOWN", "TIMEOUT", "ERROR", "RESERVED"]);
    const aligned: readonly TraceStatus[] = STATUS_VALUES;
    expect(aligned).toEqual(STATUS_VALUES);
  });

  it("owns one label per canonical value", () => {
    for (const value of KNOWLEDGE_VALUES) expect(KNOWLEDGE_LABEL[value].length).toBeGreaterThan(0);
    for (const value of CONFIDENCE_VALUES) expect(CONFIDENCE_LABEL[value].length).toBeGreaterThan(0);
    for (const value of STATUS_VALUES) expect(STATUS_LABEL[value].length).toBeGreaterThan(0);
  });
});

describe("wire round-trip", () => {
  it("round-trips every knowledge value with its label", () => {
    for (const value of KNOWLEDGE_VALUES) {
      const decoded = decodeKnowledge(encodeKnowledge(value));
      expect(decoded.value).toBe(value);
      expect(decoded.label).toBe(KNOWLEDGE_LABEL[value]);
      expect(decoded.recognized).toBe(true);
      expect(decoded.reason).toBeUndefined();
    }
  });

  it("round-trips every confidence value with its label", () => {
    for (const value of CONFIDENCE_VALUES) {
      const decoded = decodeConfidence(encodeConfidence(value));
      expect(decoded.value).toBe(value);
      expect(decoded.label).toBe(CONFIDENCE_LABEL[value]);
      expect(decoded.recognized).toBe(true);
      expect(decoded.reason).toBeUndefined();
    }
  });

  it("round-trips every status value from its lowercase wire token", () => {
    for (const value of STATUS_VALUES) {
      const token = encodeStatus(value);
      expect(token).toBe(value.toLowerCase());
      const decoded = decodeStatus(token);
      expect(decoded.value).toBe(value);
      expect(decoded.label).toBe(STATUS_LABEL[value]);
      expect(decoded.recognized).toBe(true);
      expect(decoded.reason).toBeUndefined();
    }
  });

  it("accepts the canonical uppercase status token as well as the wire token", () => {
    for (const value of STATUS_VALUES) {
      expect(decodeStatus(value).value).toBe(value);
      expect(decodeStatus(value).label).toBe(STATUS_LABEL[value]);
    }
  });
});

describe("unrecognised wire tokens", () => {
  it("decodes an unknown knowledge token to UNKNOWN with the token named", () => {
    const decoded = decodeKnowledge("MAYBE");
    expect(decoded.value).toBe("UNKNOWN");
    expect(decoded.label).toBe("UNKNOWN");
    expect(decoded.recognized).toBe(false);
    expect(decoded.reason).toContain("MAYBE");
    expect(decoded.reason).toContain("does not know");
    expect(decoded.value).not.toBe(KnowledgeState.Known);
  });

  it("decodes an unknown confidence token to UNKNOWN, never a confidence value", () => {
    const decoded = decodeConfidence("PROBABLE");
    expect(decoded.value).toBe("UNKNOWN");
    expect(decoded.label).toBe("UNKNOWN");
    expect(decoded.recognized).toBe(false);
    expect(decoded.reason).toContain("PROBABLE");
    expect(decoded.reason).toContain("does not know");
    expect(CONFIDENCE_VALUES).not.toContain(decoded.value);
  });

  it("decodes an unknown status token to UNKNOWN with the token named", () => {
    const decoded = decodeStatus("GLITCH");
    expect(decoded.value).toBe("UNKNOWN");
    expect(decoded.label).toBe("UNKNOWN");
    expect(decoded.recognized).toBe(false);
    expect(decoded.reason).toContain("GLITCH");
    expect(decoded.reason).toContain("does not know");
  });
});

describe("zod wire schemas", () => {
  it("accepts every encoded wire token", () => {
    for (const value of KNOWLEDGE_VALUES) {
      expect(KnowledgeWireSchema.parse(encodeKnowledge(value))).toBe(value);
    }
    for (const value of CONFIDENCE_VALUES) {
      expect(ConfidenceWireSchema.parse(encodeConfidence(value))).toBe(value);
    }
    for (const value of STATUS_VALUES) {
      expect(StatusWireSchema.parse(encodeStatus(value))).toBe(encodeStatus(value));
    }
  });

  it("rejects unrecognised tokens", () => {
    expect(KnowledgeWireSchema.safeParse("MAYBE").success).toBe(false);
    expect(ConfidenceWireSchema.safeParse("PROBABLE").success).toBe(false);
    expect(StatusWireSchema.safeParse("GLITCH").success).toBe(false);
  });

  it("agrees with the server response schema for every canonical wire token", () => {
    for (const knowledge of KNOWLEDGE_VALUES) {
      for (const confidence of CONFIDENCE_VALUES) {
        for (const status of STATUS_VALUES) {
          const payload = payloadFor(
            encodeKnowledge(knowledge),
            encodeConfidence(confidence),
            encodeStatus(status)
          );
          expect(AnalyzeResponseSchema.safeParse(payload).success).toBe(true);
        }
      }
    }
  });
});
