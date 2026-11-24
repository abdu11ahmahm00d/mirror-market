import { z } from "zod";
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

const LABEL = "CURRENT ASK — NOT A SOLD PRICE";
const MAX_ITEMS = 3;
const MAX_RESPONSE_BYTES = 262144;

const ListingSchema = z.object({
  id: z.union([z.number(), z.string()]).optional(),
  title: z.string().min(1),
  price: z.union([z.number().finite().nonnegative(), z.string().regex(/^\d+(\.\d+)?$/)]),
});
const FeedSchema = z.array(ListingSchema);

function listingUrl(id: string | number | undefined, feedUrl: string): string {
  if (id === undefined || !/^\d+$/.test(String(id))) return feedUrl;
  return new URL(String(id), `${ENDPOINTS.marketplaceSearch.replace(/\/$/, "")}/`).toString();
}

export function createComparableAdapter(): (ctx: AdapterContext) => Promise<AdapterResult> {
  return async (_ctx: AdapterContext): Promise<AdapterResult> => {
    const startedAt: number = Date.now();
    try {
      const request = new URL(ENDPOINTS.marketplaceSearch);
      request.searchParams.set("limit", String(MAX_ITEMS));
      assertAllowedOutboundUrl(request.toString());

      const response = await fetch(request.toString(), { headers: { accept: "application/json" } });
      if (!response.ok) throw new Error(`marketplace feed returned ${response.status}`);
      const raw: string = await response.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_RESPONSE_BYTES) {
        throw new Error("marketplace feed response exceeded cap");
      }
      const parsed = FeedSchema.safeParse(JSON.parse(raw));
      if (!parsed.success || parsed.data.length === 0) {
        return buildUnknown(ADAPTER_IDS.comparable, "comparable-unavailable", startedAt, "unknown");
      }

      const snapshot = canonicalize(raw);
      const digest = await sha256Digest(snapshot);
      const asks: string[] = [];
      for (const item of parsed.data.slice(0, MAX_ITEMS)) {
        const source = listingUrl(item.id, request.toString());
        const askDigest = await sha256Digest(`${item.title}|${String(item.price)}|${source}`);
        const title = item.title.length > 80 ? `${item.title.slice(0, 77)}...` : item.title;
        asks.push(`${LABEL}: "${title}" ask=${String(item.price)} source=${source} digest=${askDigest}`);
      }
      const receipt: Finding = {
        claim: `${LABEL}: ${asks.length} live current ask(s); ${asks.join(" | ")}`,
        source: { name: request.toString(), snapshot },
        digest,
        confidence: {
          level: ConfidenceLevel.SingleSource,
          basis: "public no-key marketplace current ask; digest attests the fetched feed",
        },
        knowledge: KnowledgeState.Known,
      };
      return {
        adapter: ADAPTER_IDS.comparable,
        receipt,
        claims: {},
        trace: { adapter: ADAPTER_IDS.comparable, status: "ok", durationMs: Math.max(0, Date.now() - startedAt) },
      };
    } catch {
      return buildUnknown(ADAPTER_IDS.comparable, "comparable-unavailable", startedAt, "error");
    }
  };
}
