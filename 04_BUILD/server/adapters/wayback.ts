import { ADAPTER_IDS } from "../../contracts/adapter-trace";
import {
  ConfidenceLevel,
  KnowledgeState,
  canonicalize,
  sha256Digest,
  type Finding,
} from "../../contracts/evidence";
import { ENDPOINTS, assertAllowedOutboundUrl } from "../config";
import { buildUnknown, type AdapterContext, type AdapterResult } from "../adapters";

const MAX_ROWS = 3;
const MAX_RESPONSE_BYTES = 262144;

interface CdxRow {
  readonly timestamp: string;
  readonly original: string;
  readonly statuscode: string;
  readonly digest: string;
}

function parseCdx(raw: string): readonly CdxRow[] {
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.length < 2 || !Array.isArray(parsed[0])) return [];
  const columns: readonly string[] = (parsed[0] as unknown[]).map((value: unknown): string => String(value));
  const timestampIndex = columns.indexOf("timestamp");
  const originalIndex = columns.indexOf("original");
  const statusIndex = columns.indexOf("statuscode");
  const digestIndex = columns.indexOf("digest");
  if ([timestampIndex, originalIndex, statusIndex, digestIndex].some((index: number): boolean => index < 0)) {
    return [];
  }
  const rows: CdxRow[] = [];
  for (const entry of parsed.slice(1)) {
    if (!Array.isArray(entry)) continue;
    const timestamp: string = String(entry[timestampIndex] ?? "");
    const original: string = String(entry[originalIndex] ?? "");
    const statuscode: string = String(entry[statusIndex] ?? "");
    const digest: string = String(entry[digestIndex] ?? "");
    if (!/^\d{14}$/.test(timestamp)) continue;
    if (!/^https?:\/\//.test(original)) continue;
    if (statuscode !== "200") continue;
    if (!/^[A-Z2-7]{32}$/.test(digest)) continue;
    rows.push({ timestamp, original, statuscode, digest });
    if (rows.length >= MAX_ROWS) break;
  }
  return rows;
}

function snapshotUrl(row: CdxRow): string {
  return `https://web.archive.org/web/${row.timestamp}/${row.original}`;
}

export function createWaybackAdapter(): (ctx: AdapterContext) => Promise<AdapterResult> {
  return async (_ctx: AdapterContext): Promise<AdapterResult> => {
    const startedAt: number = Date.now();
    try {
      const target = new URL(ENDPOINTS.marketplaceSearch);
      const request = new URL(ENDPOINTS.waybackCdx);
      request.searchParams.set("url", target.hostname);
      request.searchParams.set("output", "json");
      request.searchParams.set("limit", String(MAX_ROWS));
      request.searchParams.set("filter", "statuscode:200");
      assertAllowedOutboundUrl(request.toString());

      const response = await fetch(request.toString(), { headers: { accept: "application/json" } });
      if (!response.ok) throw new Error(`wayback cdx returned ${response.status}`);
      const raw: string = await response.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_RESPONSE_BYTES) {
        throw new Error("wayback cdx response exceeded cap");
      }
      const rows = parseCdx(raw);
      if (rows.length === 0) return buildUnknown(ADAPTER_IDS.wayback, "wayback-unavailable", startedAt, "unknown");

      const snapshot = canonicalize(raw);
      const digest = await sha256Digest(snapshot);
      const details = rows
        .map((row: CdxRow): string => `${row.timestamp} ${snapshotUrl(row)} status=${row.statuscode}`)
        .join(" | ");
      const receipt: Finding = {
        claim: `ARCHIVED — NOT CURRENT: ${rows.length} archived snapshot(s) of ${target.hostname}; ${details}`,
        source: { name: snapshotUrl(rows[0]), snapshot },
        digest,
        confidence: {
          level: ConfidenceLevel.SingleSource,
          basis: "Wayback CDX archived snapshot; digest attests the fetched CDX response",
        },
        knowledge: KnowledgeState.Known,
      };
      return {
        adapter: ADAPTER_IDS.wayback,
        receipt,
        claims: {},
        trace: { adapter: ADAPTER_IDS.wayback, status: "ok", durationMs: Math.max(0, Date.now() - startedAt) },
      };
    } catch {
      return buildUnknown(ADAPTER_IDS.wayback, "wayback-unavailable", startedAt, "error");
    }
  };
}
