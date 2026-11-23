interface NodeGlobals {
  readonly process?: { readonly env?: Readonly<Record<string, string | undefined>> };
}

const nodeGlobals = globalThis as unknown as NodeGlobals;

export const serverEnv: Readonly<Record<string, string | undefined>> = nodeGlobals.process?.env ?? {};

export const PORT: number = (() => {
  const raw = serverEnv.PORT;
  const parsed = raw === undefined ? NaN : Number(raw);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 65535 ? parsed : 3000;
})();

export const RAW_TEXT_BYTE_LIMIT = 65536;
export const BODY_BYTE_LIMIT = "256kb";
export const ADAPTER_TIMEOUT_MS = 8000;
export const EXTRACTION_TIMEOUT_MS = 20000;
export const TOTAL_TIMEOUT_MS = 30000;

export const OUTBOUND_HOSTS: ReadonlySet<string> = new Set([
  "huggingface.co",
  "router.huggingface.co",
  "web.archive.org",
  "fakestoreapi.com",
  "text.pollinations.ai",
]);

export const EBAY_ADAPTER_ENABLED = false;

export function allowedOutboundHosts(): ReadonlySet<string> {
  if (!EBAY_ADAPTER_ENABLED) return OUTBOUND_HOSTS;
  return new Set([...OUTBOUND_HOSTS, "api.ebay.com"]);
}

export const ENDPOINTS = Object.freeze({
  hfInference: "https://router.huggingface.co/hf-inference",
  hfWhoami: "https://huggingface.co/api/whoami-v2",
  waybackCdx: "https://web.archive.org/cdx/search/cdx",
  marketplaceSearch: "https://fakestoreapi.com/products",
  pollinationsText: "https://text.pollinations.ai/",
});

export class EgressPolicyError extends Error {
  constructor() {
    super("outbound target is not permitted");
    this.name = "EgressPolicyError";
  }
}

export function isAllowedOutboundUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return false;
    if (url.port !== "") return false;
    if (url.username !== "" || url.password !== "") return false;
    return allowedOutboundHosts().has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function assertAllowedOutboundUrl(raw: string): void {
  if (!isAllowedOutboundUrl(raw)) throw new EgressPolicyError();
}
