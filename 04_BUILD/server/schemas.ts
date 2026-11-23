import { z } from "zod";
import { RAW_TEXT_BYTE_LIMIT } from "./config";

const KnowledgeStateSchema = z.enum(["KNOWN", "UNKNOWN", "CONTRADICTORY"]);
const ConfidenceLevelSchema = z.enum(["DIRECT", "CORROBORATED", "SINGLE_SOURCE"]);

export const AnalyzeRequestSchema = z
  .object({
    rawText: z
      .string()
      .min(1)
      .refine((value) => new TextEncoder().encode(value).byteLength <= RAW_TEXT_BYTE_LIMIT, {
        message: "rawText exceeds the 64 KiB limit",
      }),
    sourceLabel: z.string().max(120).optional(),
  })
  .strict();

const EvidenceSourceSchema = z.object({ name: z.string(), snapshot: z.string() });

const FindingSchema = z.object({
  claim: z.string(),
  source: EvidenceSourceSchema,
  digest: z.string().regex(/^[0-9a-f]{64}$/),
  confidence: z.object({ level: ConfidenceLevelSchema, basis: z.string() }),
  knowledge: KnowledgeStateSchema,
});

const PhotoObservationSchema = z.object({
  imageId: z.string(),
  listingIds: z.array(z.string()),
});

const ListingSnapshotSchema = z.object({
  provenance: z.string(),
  listingId: z.string(),
  observations: z.array(PhotoObservationSchema),
  receipts: z.array(FindingSchema),
  accountAgeDays: z.number().optional(),
  listingText: z.string().optional(),
});

const TraceRecordSchema = z.object({
  adapter: z.string(),
  status: z.enum(["ok", "unknown", "timeout", "error"]),
  durationMs: z.number().nonnegative(),
});

export const AnalyzeResponseSchema = z.object({
  snapshot: ListingSnapshotSchema,
  findings: z.array(FindingSchema),
  trace: z.array(TraceRecordSchema),
});

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;
export type AnalyzeResponse = z.infer<typeof AnalyzeResponseSchema>;
export type TraceRecord = z.infer<typeof TraceRecordSchema>;

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_ORIGIN"
  | "NOT_FOUND"
  | "INTERNAL_ERROR";
