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
export const RETRIEVAL_RESPONSE_BYTE_LIMIT = 262144;
export const MAX_SOURCE_URL_LENGTH = 2048;
export const MAX_RETRIEVAL_REDIRECTS = 3;
export const TAVILY_API_KEY: string | undefined = serverEnv.TAVILY_API_KEY;

export const OUTBOUND_HOSTS: ReadonlySet<string> = new Set([
  "huggingface.co",
  "router.huggingface.co",
  "archive.org",
  "web.archive.org",
  "fakestoreapi.com",
  "text.pollinations.ai",
  "api.tavily.com",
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
  waybackAvailable: "https://archive.org/wayback/available",
  marketplaceSearch: "https://fakestoreapi.com/products",
  pollinationsText: "https://text.pollinations.ai/",
  tavilyExtract: "https://api.tavily.com/extract",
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

const BLOCKED_METADATA_HOSTS: ReadonlySet<string> = new Set([
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
]);

function isBlockedIpv4(host: string): boolean {
  const parts = host.split(".");
  if (parts.length !== 4) return false;
  const octets = parts.map((part: string): number => Number(part));
  if (octets.some((value: number): boolean => !Number.isInteger(value) || value < 0 || value > 255)) {
    return false;
  }
  const [a, b, c] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  return a >= 224;
}

function isBlockedIpv6(host: string): boolean {
  if (!host.includes(":")) return false;
  const lower = host.toLowerCase();
  if (lower.startsWith("::") || lower.includes(".")) return true;
  return !/^[23][0-9a-f]+(:[0-9a-f]*)*$/.test(lower);
}

export function isSafeListingUrl(raw: string): boolean {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_SOURCE_URL_LENGTH) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.username !== "" || url.password !== "") return false;
  if (url.port !== "") return false;
  const host = url.hostname.toLowerCase().replace(/^\[/, "").replace(/\]$/, "");
  if (host.length === 0) return false;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return false;
  }
  if (BLOCKED_METADATA_HOSTS.has(host)) return false;
  return !isBlockedIpv4(host) && !isBlockedIpv6(host);
}
