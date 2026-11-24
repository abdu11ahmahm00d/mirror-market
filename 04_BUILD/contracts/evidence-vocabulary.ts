import { z } from "zod";

export const KNOWLEDGE_VALUES = ["KNOWN", "UNKNOWN", "CONTRADICTORY"] as const;
export type KnowledgeValue = (typeof KNOWLEDGE_VALUES)[number];

export const CONFIDENCE_VALUES = ["DIRECT", "CORROBORATED", "SINGLE_SOURCE"] as const;
export type ConfidenceValue = (typeof CONFIDENCE_VALUES)[number];

export const STATUS_VALUES = ["OK", "UNKNOWN", "TIMEOUT", "ERROR", "RESERVED"] as const;
export type StatusValue = (typeof STATUS_VALUES)[number];

const STATUS_WIRE_TOKENS = ["ok", "unknown", "timeout", "error", "reserved"] as const;

export const UNKNOWN_LABEL = "UNKNOWN";

export const KNOWLEDGE_LABEL: Readonly<Record<KnowledgeValue, string>> = {
  KNOWN: "OBSERVED",
  UNKNOWN: "UNKNOWN",
  CONTRADICTORY: "CONTRADICTORY",
};

export const CONFIDENCE_LABEL: Readonly<Record<ConfidenceValue, string>> = {
  DIRECT: "DIRECT",
  CORROBORATED: "CORROBORATED",
  SINGLE_SOURCE: "SINGLE SOURCE",
};

export const STATUS_LABEL: Readonly<Record<StatusValue, string>> = {
  OK: "OK",
  UNKNOWN: "UNKNOWN",
  TIMEOUT: "TIMEOUT",
  ERROR: "ERROR",
  RESERVED: "RESERVED",
};

export const KnowledgeWireSchema = z.enum(KNOWLEDGE_VALUES);
export const ConfidenceWireSchema = z.enum(CONFIDENCE_VALUES);
export const StatusWireSchema = z.enum(STATUS_WIRE_TOKENS);

export interface DecodeResult<TValue extends string> {
  readonly value: TValue;
  readonly label: string;
  readonly recognized: boolean;
  readonly reason?: string;
}

function unknownReason(domain: string, token: string): string {
  return `Producer sent unrecognised ${domain} token "${token}"; this module does not know it.`;
}

export function encodeKnowledge(value: KnowledgeValue): string {
  return value;
}

export function encodeConfidence(value: ConfidenceValue): string {
  return value;
}

export function encodeStatus(value: StatusValue): string {
  return value.toLowerCase();
}

export function decodeKnowledge(token: string): DecodeResult<KnowledgeValue> {
  if ((KNOWLEDGE_VALUES as readonly string[]).includes(token)) {
    const value = token as KnowledgeValue;
    return { value, label: KNOWLEDGE_LABEL[value], recognized: true };
  }
  return {
    value: "UNKNOWN",
    label: UNKNOWN_LABEL,
    recognized: false,
    reason: unknownReason("knowledge", token),
  };
}

export function decodeConfidence(token: string): DecodeResult<ConfidenceValue | "UNKNOWN"> {
  if ((CONFIDENCE_VALUES as readonly string[]).includes(token)) {
    const value = token as ConfidenceValue;
    return { value, label: CONFIDENCE_LABEL[value], recognized: true };
  }
  return {
    value: "UNKNOWN",
    label: UNKNOWN_LABEL,
    recognized: false,
    reason: unknownReason("confidence", token),
  };
}

export function decodeStatus(token: string): DecodeResult<StatusValue> {
  const upper = token.toUpperCase();
  if ((STATUS_VALUES as readonly string[]).includes(upper)) {
    const value = upper as StatusValue;
    return { value, label: STATUS_LABEL[value], recognized: true };
  }
  return {
    value: "UNKNOWN",
    label: UNKNOWN_LABEL,
    recognized: false,
    reason: unknownReason("status", token),
  };
}
