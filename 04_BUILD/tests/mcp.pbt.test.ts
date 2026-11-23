import { describe, it, expect } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { KnowledgeState } from "../contracts/evidence";
import { createMcpServer } from "../mcp/server";
import { dispatchTool, TOOL_DEFINITIONS } from "../mcp/tools";

const TOOL_NAMES = ["explain_evidence", "compare_prices", "photo_reuse"];

function payload(result: CallToolResult): Record<string, unknown> {
  const content = result.content[0];
  if (content === undefined || content.type !== "text") {
    throw new Error("expected a text content block");
  }
  return JSON.parse(content.text) as Record<string, unknown>;
}

function asObject(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("expected an object");
  }
  return value as Record<string, unknown>;
}

async function linkedClient(): Promise<Client> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "mirror-market-test-client", version: "1.0.0" });
  const server = createMcpServer();
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  return client;
}

async function callViaClient(
  client: Client,
  name: string,
  args: Record<string, string>
): Promise<CallToolResult> {
  return client.callTool({ name, arguments: args }) as Promise<CallToolResult>;
}

describe("mcp tool definitions", () => {
  it("registers the three named tools", () => {
    expect(TOOL_DEFINITIONS.map((definition) => definition.name)).toEqual(TOOL_NAMES);
  });

  it("declares every tool read-only and non-open-world", () => {
    for (const definition of TOOL_DEFINITIONS) {
      expect(definition.annotations?.readOnlyHint).toBe(true);
      expect(definition.annotations?.destructiveHint).toBe(false);
      expect(definition.annotations?.idempotentHint).toBe(true);
      expect(definition.annotations?.openWorldHint).toBe(false);
      expect(definition.inputSchema.type).toBe("object");
    }
  });
});

describe("mcp tool outputs", () => {
  it("explain_evidence returns the finding and its receipt chain", async () => {
    const result = await dispatchTool("explain_evidence", { fixture: "listing-1001" });
    expect(result.isError).not.toBe(true);
    const body = payload(result);
    expect(body.tool).toBe("explain_evidence");
    expect(body.fixture).toBe("labelled-fixture/reused-photo-marketplace/listing-1001");
    const finding = asObject(body.finding);
    expect(finding.source).toEqual({
      name: "photo-reuse",
      snapshot: "labelled-fixture/reused-photo-marketplace/listing-1001",
    });
    expect(finding.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(finding.knowledge).toBe(KnowledgeState.Known);
    const receipts = body.receipts as unknown[];
    expect(receipts.length).toBeGreaterThan(0);
    for (const entry of receipts) {
      const receipt = asObject(entry);
      expect(asObject(receipt.source).name).toEqual(expect.any(String));
      expect(receipt.digest).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("explain_evidence reads the generated photo-scope signal", async () => {
    const result = await dispatchTool("explain_evidence", {
      fixture: "listing-1001",
      signal: "photo-scope",
    });
    const finding = asObject(payload(result).finding);
    expect(asObject(finding.source).name).toBe("photo-scope");
    expect(finding.digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it("explain_evidence keeps unknown first-class", async () => {
    const result = await dispatchTool("explain_evidence", { fixture: "listing-1002" });
    const finding = asObject(payload(result).finding);
    expect(finding.knowledge).toBe(KnowledgeState.Unknown);
    expect(String(finding.claim)).toContain("unknown");
  });

  it("compare_prices reports absent labelled data as unknown with source and digest", async () => {
    const result = await dispatchTool("compare_prices", { fixture: "listing-1002" });
    expect(result.isError).not.toBe(true);
    const body = payload(result);
    expect(body.tool).toBe("compare_prices");
    const finding = asObject(body.finding);
    expect(finding.source).toEqual({
      name: "compare-prices",
      snapshot: "labelled-fixture/missing-photo-data/listing-1002",
    });
    expect(finding.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(finding.knowledge).toBe(KnowledgeState.Unknown);
  });

  it("photo_reuse reads reuse counts across all fixtures", async () => {
    const result = await dispatchTool("photo_reuse", {});
    expect(result.isError).not.toBe(true);
    const results = payload(result).results as unknown[];
    expect(results).toHaveLength(5);
    for (const entry of results) {
      const item = asObject(entry);
      const finding = asObject(item.finding);
      expect(asObject(finding.source).name).toBe("photo-reuse");
      expect(finding.digest).toMatch(/^[0-9a-f]{64}$/);
      expect(typeof item.reuseCount).toBe("number");
    }
    expect(asObject(results[0]).reuseCount).toBe(3);
  });

  it("rejects an unknown fixture and an unknown signal", async () => {
    const missingFixture = await dispatchTool("compare_prices", { fixture: "listing-9999" });
    expect(missingFixture.isError).toBe(true);
    expect(String(payload(missingFixture).error)).toContain("unknown fixture");

    const missingSignal = await dispatchTool("explain_evidence", {
      fixture: "listing-1001",
      signal: "not-a-signal",
    });
    expect(missingSignal.isError).toBe(true);
    expect(String(payload(missingSignal).error)).toContain("unknown signal");
  });
});

describe("mcp in-session binding", () => {
  it("lists the three tools through the MCP protocol", async () => {
    const client = await linkedClient();
    try {
      const listed = await client.listTools();
      expect(listed.tools.map((tool) => tool.name)).toEqual(TOOL_NAMES);
    } finally {
      await client.close();
    }
  });

  it("calls each tool live through the MCP protocol", async () => {
    const client = await linkedClient();
    try {
      const calls: ReadonlyArray<readonly [string, Record<string, string>]> = [
        ["explain_evidence", { fixture: "listing-1001" }],
        ["compare_prices", { fixture: "listing-1003" }],
        ["photo_reuse", { fixture: "listing-1005" }],
      ];
      for (const [name, args] of calls) {
        const result = await callViaClient(client, name, args);
        expect(result.isError).not.toBe(true);
        expect(asObject(payload(result)).tool).toBe(name);
      }
    } finally {
      await client.close();
    }
  });

  it("binds a real stdio server process and answers a live call", async () => {
    const transport = new StdioClientTransport({
      command: "node",
      args: [
        "--experimental-transform-types",
        "--import",
        "./04_BUILD/mcp/register.js",
        "./04_BUILD/mcp/index.ts",
      ],
      stderr: "pipe",
    });
    const client = new Client({ name: "mirror-market-stdio-client", version: "1.0.0" });
    try {
      await client.connect(transport);
      const listed = await client.listTools();
      expect(listed.tools.map((tool) => tool.name)).toEqual(TOOL_NAMES);
      const result = await callViaClient(client, "photo_reuse", { fixture: "listing-1001" });
      expect(result.isError).not.toBe(true);
      expect(asObject(payload(result)).tool).toBe("photo_reuse");
    } finally {
      await client.close();
    }
  }, 20000);
});
