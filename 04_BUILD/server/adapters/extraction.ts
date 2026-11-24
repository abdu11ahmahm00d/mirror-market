import { InferenceClient } from "@huggingface/inference";
import { z } from "zod";
import { ADAPTER_IDS } from "../../contracts/adapter-trace";
import {
  ConfidenceLevel,
  KnowledgeState,
  sha256Digest,
  type Finding,
} from "../../contracts/evidence";
import { ENDPOINTS, assertAllowedOutboundUrl } from "../config";
import { getExtractionToken } from "../credentials";
import type { AdapterContext, AdapterResult, ClaimCandidates } from "../adapters";

const LABEL_HF = "live:hf";
const LABEL_POLLINATIONS = "live:pollinations";

export const HF_MODEL = "Qwen/Qwen2.5-7B-Instruct";
const POLLINATIONS_MODEL = "text-default";

const MAX_CLAIM_AGE_DAYS = 36500;
const MAX_RESPONSE_CHARS = 8192;
const MAX_PHRASE_CHARS = 120;
const MAX_TOKENS = 160;

const SYSTEM_PROMPT =
  "You extract verifiable claims from a marketplace listing. Reply with one JSON object only. " +
  "Never assign risk, severity, safety, score, or a verdict. Never invent numbers, dates, or phrases. " +
  "accountAgeDays must be a non-negative integer only when the listing explicitly states the seller account age in days; otherwise null. " +
  "pressurePhrases must contain only phrases copied verbatim from the listing text; otherwise an empty array.";

const ModelClaimsSchema = z.object({
  accountAgeDays: z.number().int().nonnegative().max(MAX_CLAIM_AGE_DAYS).nullish(),
  pressurePhrases: z.array(z.string().min(1).max(MAX_PHRASE_CHARS)).optional(),
});

export interface ModelClaims {
  readonly accountAgeDays?: number | null;
  readonly pressurePhrases?: readonly string[];
}

export function normalizeAccountAgeDays(
  value: unknown,
  normalizedText: string
): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value)) return undefined;
  if (value < 0 || value > MAX_CLAIM_AGE_DAYS) return undefined;
  const token = String(value);
  const pattern = new RegExp(`(^|[^0-9])${token}([^0-9]|$)`);
  return pattern.test(normalizedText) ? value : undefined;
}

export function normalizePressurePhrases(
  value: unknown,
  normalizedText: string
): readonly string[] {
  if (!Array.isArray(value)) return [];
  const source = normalizedText.toLowerCase();
  const seen = new Set<string>();
  const phrases: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const phrase = entry.toLowerCase().trim();
    if (phrase.length === 0 || phrase.length > MAX_PHRASE_CHARS || seen.has(phrase)) continue;
    if (!source.includes(phrase)) continue;
    seen.add(phrase);
    phrases.push(phrase);
  }
  return phrases;
}

export function parseModelClaims(content: string): ModelClaims | undefined {
  const trimmed = content.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_RESPONSE_CHARS) return undefined;
  let candidate = trimmed;
  if (!candidate.startsWith("{")) {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start < 0 || end <= start) return undefined;
    candidate = candidate.slice(start, end + 1);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    return undefined;
  }
  const result = ModelClaimsSchema.safeParse(parsed);
  if (!result.success) return undefined;
  return result.data;
}

export function userPromptFor(normalizedText: string): string {
  return [
    "Listing text:",
    '"""',
    normalizedText,
    '"""',
    'Return exactly: {"accountAgeDays": <integer or null>, "pressurePhrases": [<verbatim phrases>]}',
  ].join("\n");
}

export function claimsFor(
  parsed: ModelClaims,
  normalizedText: string
): ClaimCandidates {
  const accountAgeDays = normalizeAccountAgeDays(parsed.accountAgeDays, normalizedText);
  const pressurePhrases = normalizePressurePhrases(parsed.pressurePhrases, normalizedText);
  return {
    ...(accountAgeDays === undefined ? {} : { accountAgeDays }),
    ...(pressurePhrases.length === 0 ? {} : { pressurePhrases }),
  };
}

interface ProviderOutcome {
  readonly adapter: string;
  readonly label: string;
  readonly source: "hf" | "pollinations";
  readonly model: string;
  readonly claims: ClaimCandidates;
  readonly responseDigest: string;
}

async function extractFromHf(ctx: AdapterContext, token: string): Promise<ProviderOutcome> {
  const client = new InferenceClient(token);
  const response = await client.chatCompletion({
    model: HF_MODEL,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPromptFor(ctx.normalizedText) },
    ],
    max_tokens: MAX_TOKENS,
    temperature: 0,
  });
  const content = response?.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("model returned no textual content");
  const parsed = parseModelClaims(content);
  if (parsed === undefined) throw new Error("model output failed claim schema validation");
  return {
    adapter: ADAPTER_IDS.extraction,
    label: LABEL_HF,
    source: "hf",
    model: HF_MODEL,
    claims: claimsFor(parsed, ctx.normalizedText),
    responseDigest: await sha256Digest(content),
  };
}

async function extractFromPollinations(ctx: AdapterContext): Promise<ProviderOutcome> {
  const prompt = `${SYSTEM_PROMPT}\n\n${userPromptFor(ctx.normalizedText)}`;
  const request = new URL(`${ENDPOINTS.pollinationsText}${encodeURIComponent(prompt)}`);
  assertAllowedOutboundUrl(request.toString());
  const response = await fetch(request.toString(), { headers: { accept: "text/plain" } });
  if (!response.ok) throw new Error(`pollinations returned ${response.status}`);
  const content = await response.text();
  if (new TextEncoder().encode(content).byteLength > MAX_RESPONSE_CHARS) {
    throw new Error("pollinations response exceeded cap");
  }
  const parsed = parseModelClaims(content);
  if (parsed === undefined) throw new Error("model output failed claim schema validation");
  return {
    adapter: ADAPTER_IDS.extractionFallback,
    label: LABEL_POLLINATIONS,
    source: "pollinations",
    model: POLLINATIONS_MODEL,
    claims: claimsFor(parsed, ctx.normalizedText),
    responseDigest: await sha256Digest(content),
  };
}

export async function extractClaims(ctx: AdapterContext): Promise<AdapterResult> {
  const startedAt: number = Date.now();
  const token = getExtractionToken();
  let outcome: ProviderOutcome | undefined;
  if (token !== undefined) {
    try {
      outcome = await extractFromHf(ctx, token);
    } catch {
      outcome = undefined;
    }
  }
  if (outcome === undefined) {
    try {
      outcome = await extractFromPollinations(ctx);
    } catch {
      outcome = undefined;
    }
  }
  const durationMs = Math.max(0, Date.now() - startedAt);
  if (outcome === undefined) {
    const text = "extraction adapter returned no verifiable data";
    const receipt: Finding = {
      claim: `unknown: ${ADAPTER_IDS.extractionFallback} evidence unavailable`,
      source: { name: ADAPTER_IDS.extractionFallback, snapshot: text },
      digest: await sha256Digest(`${ADAPTER_IDS.extractionFallback}|${text}`),
      confidence: {
        level: ConfidenceLevel.SingleSource,
        basis: "adapter produced no verifiable data",
      },
      knowledge: KnowledgeState.Unknown,
    };
    return {
      adapter: ADAPTER_IDS.extractionFallback,
      receipt,
      claims: {},
      trace: { adapter: ADAPTER_IDS.extractionFallback, status: "error", durationMs },
    };
  }
  const hasClaims = Object.keys(outcome.claims).length > 0;
  const generatedAt = new Date().toISOString();
  const provenance = `live:${outcome.source}:${outcome.model}@${generatedAt}`;
  const digest = await sha256Digest(
    `${provenance}|${ctx.normalizedText}|${outcome.responseDigest}|${JSON.stringify(outcome.claims)}`
  );
  const receipt: Finding = {
    claim: hasClaims
      ? `${outcome.label} extraction produced source-checked claims`
      : `${outcome.label} extraction produced no source-checked claims`,
    source: { name: provenance, snapshot: ctx.normalizedText },
    digest,
    confidence: {
      level: ConfidenceLevel.SingleSource,
      basis: `parsed structured claims from ${outcome.model}; digest attests canonicalized response bytes`,
    },
    knowledge: hasClaims ? KnowledgeState.Known : KnowledgeState.Unknown,
  };
  return {
    adapter: outcome.adapter,
    receipt,
    claims: outcome.claims,
    trace: { adapter: outcome.adapter, status: "ok", durationMs },
  };
}
