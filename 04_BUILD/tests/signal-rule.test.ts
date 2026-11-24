import { describe, it, expect } from "vitest";
import { KnowledgeState, type Finding } from "../contracts/evidence";
import { FIXTURES } from "../fixtures";
import {
  evaluatePhotoReuse,
  type ListingSnapshot,
} from "../signals/photo-reuse";
import { evaluatePhotoScope } from "../signals/photo-scope";
import { evaluatePressureLanguage } from "../signals/pressure-language";
import {
  aggregateAttention,
  attentionRank,
  dataKnowledge,
  distinctListingCount,
  toKnowledge,
} from "../signals/signal-rule";
import { evaluateSellerAccountAge } from "../signals/seller-account-age";
import {
  analyzerSource,
  testSource,
  type SignalSpec,
} from "../../.kiro/hooks/signal-templates";

const SPEC: SignalSpec = {
  id: "generated-signal",
  signalName: "generated-signal",
  module: "generated-signal",
  function: "evaluateGeneratedSignal",
  constantAlias: "GENERATED_SIGNAL_SIGNAL_NAME",
  decisionRule: "generated decision rule",
  claims: {
    contradictory: "conflicting generated evidence",
    unknown: "generated evidence unknown",
    offScope: "generated evidence off scope",
    covered: "generated evidence covers this listing",
  },
  readme: {
    heading: "## Generated signal row",
    feature: "Generated signal",
    how: "generated how",
    why: "generated why",
  },
};

const RULE_SYMBOLS: readonly string[] = [
  "RANK_KNOWN",
  "RANK_UNKNOWN",
  "RANK_CONTRADICTORY",
  "function attentionRank",
  "function aggregateAttention",
  "function toKnowledge",
  "function distinctListingCount",
  "function dataKnowledge",
];

describe("signal rule module", () => {
  it("ranks contradiction above unknown above known", () => {
    expect(attentionRank(KnowledgeState.Contradictory)).toBeGreaterThan(
      attentionRank(KnowledgeState.Unknown)
    );
    expect(attentionRank(KnowledgeState.Unknown)).toBeGreaterThan(
      attentionRank(KnowledgeState.Known)
    );
  });

  it("aggregates attention by dominance with known as the empty fallback", () => {
    expect(aggregateAttention([])).toBe(0);
    expect(aggregateAttention([KnowledgeState.Known, KnowledgeState.Unknown])).toBe(
      attentionRank(KnowledgeState.Unknown)
    );
    expect(
      aggregateAttention([
        KnowledgeState.Known,
        KnowledgeState.Contradictory,
        KnowledgeState.Unknown,
      ])
    ).toBe(attentionRank(KnowledgeState.Contradictory));
  });

  it("maps ranks back to the tri-state knowledge values", () => {
    expect(toKnowledge(0)).toBe(KnowledgeState.Known);
    expect(toKnowledge(1)).toBe(KnowledgeState.Unknown);
    expect(toKnowledge(2)).toBe(KnowledgeState.Contradictory);
  });

  it("maps absent data to unknown and present data to known", () => {
    expect(dataKnowledge(false)).toBe(KnowledgeState.Unknown);
    expect(dataKnowledge(true)).toBe(KnowledgeState.Known);
  });

  it("counts distinct listing ids", () => {
    expect(distinctListingCount({ listingIds: [] })).toBe(0);
    expect(distinctListingCount({ listingIds: ["a", "b", "a"] })).toBe(2);
  });
});

describe("generated signal templates", () => {
  const analyzer: string = analyzerSource(SPEC);
  const test: string = testSource(SPEC);

  it("generated analyzer imports the shared rule and declares no local rule", () => {
    expect(analyzer).toContain('from "./signal-rule"');
    expect(analyzer).toContain("dataKnowledge(snapshot.observations.length > 0)");
    for (const symbol of RULE_SYMBOLS) expect(analyzer).not.toContain(symbol);
  });

  it("generated PBT imports analyzer and registry only and asserts Findings", () => {
    expect(test).toContain('from "../signals/registry"');
    expect(test).toContain(`from "../signals/${SPEC.module}"`);
    expect(test).not.toContain("signal-rule");
    expect(test).toContain("finding.knowledge === KnowledgeState.Known");
    for (const symbol of RULE_SYMBOLS) expect(test).not.toContain(symbol);
  });

  it("generated PBT still covers properties, registry exposure and fixtures", () => {
    expect(test).toContain(`describe("${SPEC.id} properties"`);
    expect(test).toContain(`describe("${SPEC.id} fixtures"`);
    expect(test).toContain("ALL_SIGNALS.map((signal) => signal.id)");
    expect(test).toContain("expect(FIXTURES).toHaveLength(5)");
  });
});

describe("byte-identical findings after rule extraction", () => {
  const analyzers: readonly ((snapshot: ListingSnapshot) => Promise<Finding>)[] = [
    evaluatePhotoReuse,
    evaluatePhotoScope,
    evaluateSellerAccountAge,
    evaluatePressureLanguage,
  ];

  it("repeated evaluation of every fixture yields identical bytes for every analyzer", async () => {
    for (const snapshot of FIXTURES) {
      for (const evaluate of analyzers) {
        const first: Finding = await evaluate(snapshot);
        const second: Finding = await evaluate(snapshot);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
      }
    }
  });
});
