import { ADAPTER_IDS } from "../../contracts/adapter-trace";
import {
  ConfidenceLevel,
  KnowledgeState,
  canonicalize,
  sha256Digest,
  type Finding,
} from "../../contracts/evidence";
import { ADAPTER_TIMEOUT_MS, ENDPOINTS, assertAllowedOutboundUrl } from "../config";
import { buildUnknown, type AdapterContext, type AdapterResult } from "../adapters";

const MAX_ROWS = 3;
const MAX_RESPONSE_BYTES = 262144;
const LABEL = "ARCHIVED — NOT CURRENT";

interface Snapshot {
  readonly timestamp: string;
  readonly original: string;
  readonly status: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseAvailable(raw: string): readonly Snapshot[] {
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed)) return [];
  const snapshots: unknown = parsed.archived_snapshots;
  if (!isRecord(snapshots)) return [];
  const closest: unknown = snapshots.closest;
  if (!isRecord(closest) || closest.available === false) return [];
  const timestamp: string = String(closest.timestamp ?? "");
  if (!/^\d{14}$/.test(timestamp)) return [];
  const status: string = String(closest.status ?? "");
  if (status !== "200") return [];
  const fromField: string = typeof closest.original === "string" ? closest.original : "";
  const fromUrl: string =
    /^https?:\/\/web\.archive\.org\/web\/\d{14}\/(.+)$/.exec(String(closest.url ?? ""))?.[1] ?? "";
  const original: string = fromField || fromUrl;
  if (!/^https?:\/\//.test(original)) return [];
  return [{ timestamp, original, status }];
}

function parseCdx(raw: string): readonly Snapshot[] {
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.length < 2 || !Array.isArray(parsed[0])) return [];
  const columns: readonly string[] = (parsed[0] as unknown[]).map((value: unknown): string => String(value));
  const timestampIndex = columns.indexOf("timestamp");
  const originalIndex = columns.indexOf("original");
  const statusIndex = columns.indexOf("statuscode");
  if ([timestampIndex, originalIndex, statusIndex].some((index: number): boolean => index < 0)) return [];
  const rows: Snapshot[] = [];
  for (const entry of parsed.slice(1)) {
    if (!Array.isArray(entry)) continue;
    const timestamp: string = String(entry[timestampIndex] ?? "");
    const original: string = String(entry[originalIndex] ?? "");
    const status: string = String(entry[statusIndex] ?? "");
    if (!/^\d{14}$/.test(timestamp)) continue;
    if (!/^https?:\/\//.test(original)) continue;
    if (status !== "200") continue;
    rows.push({ timestamp, original, status });
    if (rows.length >= MAX_ROWS) break;
  }
  return rows;
}

function snapshotUrl(snapshot: Snapshot): string {
  return `https://web.archive.org/web/${snapshot.timestamp}/${snapshot.original}`;
}

export function createWaybackAdapter(
  targetUrl: string = ENDPOINTS.marketplaceSearch
): (ctx: AdapterContext) => Promise<AdapterResult> {
  return async (_ctx: AdapterContext): Promise<AdapterResult> => {
    const startedAt: number = Date.now();
    try {
      const target = new URL(targetUrl);
      const request = new URL(ENDPOINTS.waybackAvailable);
      request.searchParams.set("url", target.toString());
      assertAllowedOutboundUrl(request.toString());

      const response = await fetch(request.toString(), {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(ADAPTER_TIMEOUT_MS - 1000),
      });
      if (!response.ok) throw new Error(`wayback availability returned ${response.status}`);
      const raw: string = await response.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_RESPONSE_BYTES) {
        throw new Error("wayback availability response exceeded cap");
      }
      const rows: readonly Snapshot[] = raw.trimStart().startsWith("[") ? parseCdx(raw) : parseAvailable(raw);
      if (rows.length === 0) {
        return buildUnknown(ADAPTER_IDS.wayback, "wayback-unavailable", startedAt, "unknown");
      }

      const snapshot = canonicalize(raw);
      const digest = await sha256Digest(snapshot);
      const details = rows
        .map((row: Snapshot): string => `${row.timestamp} ${snapshotUrl(row)} status=${row.status}`)
        .join(" | ");
      const receipt: Finding = {
        claim: `${LABEL}: ${rows.length} archived snapshot(s) of ${target.hostname}; ${details}`,
        source: { name: snapshotUrl(rows[0]), snapshot },
        digest,
        confidence: {
          level: ConfidenceLevel.SingleSource,
          basis: "Wayback availability archived snapshot; digest attests the fetched availability response",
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
