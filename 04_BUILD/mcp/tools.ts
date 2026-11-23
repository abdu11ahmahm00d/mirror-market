import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import {
  ConfidenceLevel,
  KnowledgeState,
  sha256Digest,
  type Finding,
} from "../contracts/evidence";
import { FIXTURES } from "../fixtures";
import { ALL_SIGNALS } from "../signals/registry";
import { evaluatePhotoReuse, type ListingSnapshot } from "../signals/photo-reuse";

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

export const TOOL_DEFINITIONS: Tool[] = [
  {
    name: "explain_evidence",
    description:
      "Return a labelled fixture's finding together with its source-backed receipt chain. Unknown is reported as unknown.",
    inputSchema: {
      type: "object",
      properties: {
        fixture: {
          type: "string",
          description: "Fixture listing id or provenance, for example listing-1001.",
        },
        signal: {
          type: "string",
          enum: ["photo-reuse", "photo-scope"],
          description: "Signal whose finding is explained. Defaults to photo-reuse.",
        },
      },
      required: ["fixture"],
    },
    annotations: { ...READ_ONLY },
  },
  {
    name: "compare_prices",
    description:
      "Read labelled comparable-sale and Price Past data for a fixture. Reports UNKNOWN when the fixture carries no labelled price data.",
    inputSchema: {
      type: "object",
      properties: {
        fixture: {
          type: "string",
          description: "Fixture listing id or provenance, for example listing-1002.",
        },
      },
      required: ["fixture"],
    },
    annotations: { ...READ_ONLY },
  },
  {
    name: "photo_reuse",
    description:
      "Read photo reuse counts from labelled fixtures. Without a fixture, reads all fixtures. Every result cites its source and digest.",
    inputSchema: {
      type: "object",
      properties: {
        fixture: {
          type: "string",
          description: "Optional fixture listing id or provenance. Omit to read all fixtures.",
        },
      },
    },
    annotations: { ...READ_ONLY },
  },
];

type ParsedArgs =
  | { readonly ok: true; readonly fixture?: string; readonly signal?: string }
  | { readonly ok: false; readonly message: string };

function parseArgs(args: unknown): ParsedArgs {
  if (args === undefined) return { ok: true };
  if (typeof args !== "object" || args === null || Array.isArray(args)) {
    return { ok: false, message: "arguments must be an object" };
  }
  const record = args as Record<string, unknown>;
  const parsed: { ok: true; fixture?: string; signal?: string } = { ok: true };
  if ("fixture" in record) {
    const value = record.fixture;
    if (typeof value !== "string" || value.trim().length === 0) {
      return { ok: false, message: "fixture must be a non-empty string" };
    }
    parsed.fixture = value.trim();
  }
  if ("signal" in record) {
    const value = record.signal;
    if (typeof value !== "string" || value.trim().length === 0) {
      return { ok: false, message: "signal must be a non-empty string" };
    }
    parsed.signal = value.trim();
  }
  return parsed;
}

function fixtureIds(): string[] {
  return FIXTURES.map((snapshot) => snapshot.listingId);
}

function resolveFixture(id: string): ListingSnapshot | undefined {
  return FIXTURES.find(
    (snapshot) =>
      snapshot.listingId === id ||
      snapshot.provenance === id ||
      snapshot.provenance.endsWith("/" + id)
  );
}

function textResult(payload: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] };
}

function errorResult(message: string): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify({ error: message }) }],
    isError: true,
  };
}

function unknownFixture(id: string): CallToolResult {
  return errorResult(`unknown fixture '${id}'; available: ${fixtureIds().join(", ")}`);
}

async function explainEvidence(args: unknown): Promise<CallToolResult> {
  const parsed = parseArgs(args);
  if (!parsed.ok) return errorResult(parsed.message);
  if (parsed.fixture === undefined) return errorResult("fixture is required");
  const snapshot = resolveFixture(parsed.fixture);
  if (snapshot === undefined) return unknownFixture(parsed.fixture);
  const requested = parsed.signal ?? "photo-reuse";
  const signal = ALL_SIGNALS.find((definition) => definition.id === requested);
  if (signal === undefined) {
    return errorResult(
      `unknown signal '${requested}'; available: ${ALL_SIGNALS.map((definition) => definition.id).join(", ")}`
    );
  }
  const finding: Finding = await signal.evaluate(snapshot);
  return textResult({
    tool: "explain_evidence",
    fixture: snapshot.provenance,
    signal: signal.id,
    finding,
    receipts: snapshot.receipts,
  });
}

async function comparePrices(args: unknown): Promise<CallToolResult> {
  const parsed = parseArgs(args);
  if (!parsed.ok) return errorResult(parsed.message);
  if (parsed.fixture === undefined) return errorResult("fixture is required");
  const snapshot = resolveFixture(parsed.fixture);
  if (snapshot === undefined) return unknownFixture(parsed.fixture);
  const claim =
    "no labelled comparable-sale prices or archived Price Past history for this listing";
  const finding: Finding = {
    claim,
    source: { name: "compare-prices", snapshot: snapshot.provenance },
    digest: await sha256Digest(
      ["compare-prices", snapshot.provenance, snapshot.listingId, claim].join("|")
    ),
    confidence: {
      level: ConfidenceLevel.SingleSource,
      basis: "absence of labelled price data in the synthetic fixture set",
    },
    knowledge: KnowledgeState.Unknown,
  };
  return textResult({
    tool: "compare_prices",
    fixture: snapshot.provenance,
    finding,
  });
}

async function photoReuse(args: unknown): Promise<CallToolResult> {
  const parsed = parseArgs(args);
  if (!parsed.ok) return errorResult(parsed.message);
  let snapshots: readonly ListingSnapshot[];
  if (parsed.fixture === undefined) {
    snapshots = FIXTURES;
  } else {
    const snapshot = resolveFixture(parsed.fixture);
    if (snapshot === undefined) return unknownFixture(parsed.fixture);
    snapshots = [snapshot];
  }
  const results = await Promise.all(
    snapshots.map(async (snapshot) => {
      const finding: Finding = await evaluatePhotoReuse(snapshot);
      const reuseCount = snapshot.observations.reduce(
        (highest, observation) => Math.max(highest, new Set(observation.listingIds).size),
        0
      );
      return {
        fixture: snapshot.provenance,
        listingId: snapshot.listingId,
        reuseCount,
        finding,
      };
    })
  );
  return textResult({ tool: "photo_reuse", results });
}

export async function dispatchTool(name: string, args: unknown): Promise<CallToolResult> {
  switch (name) {
    case "explain_evidence":
      return explainEvidence(args);
    case "compare_prices":
      return comparePrices(args);
    case "photo_reuse":
      return photoReuse(args);
    default:
      return errorResult(`unknown tool '${name}'`);
  }
}
