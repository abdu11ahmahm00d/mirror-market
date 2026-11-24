import { z } from "zod";
import {
  ConfidenceWireSchema,
  KnowledgeWireSchema,
  StatusWireSchema,
} from "../contracts/evidence-vocabulary";
import { MAX_SOURCE_URL_LENGTH, RAW_TEXT_BYTE_LIMIT, isSafeListingUrl } from "./config";

export const AnalyzeRequestSchema = z
  .object({
    rawText: z
      .string()
      .min(1)
      .refine((value) => new TextEncoder().encode(value).byteLength <= RAW_TEXT_BYTE_LIMIT, {
        message: "rawText exceeds the 64 KiB limit",
      })
      .optional(),
    sourceUrl: z
      .string()
      .min(1)
      .max(MAX_SOURCE_URL_LENGTH)
      .refine((value) => isSafeListingUrl(value), {
        message: "sourceUrl must be a safe http or https URL",
      })
      .optional(),
    sourceLabel: z.string().max(120).optional(),
  })
  .strict()
  .refine(
    (data) => (data.rawText === undefined) !== (data.sourceUrl === undefined),
    { message: "provide either rawText or sourceUrl, not both" }
  );

const EvidenceSourceSchema = z.object({ name: z.string(), snapshot: z.string() });

const FindingSchema = z.object({
  claim: z.string(),
  source: EvidenceSourceSchema,
  digest: z.string().regex(/^[0-9a-f]{64}$/),
  confidence: z.object({ level: ConfidenceWireSchema, basis: z.string() }),
  knowledge: KnowledgeWireSchema,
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
  status: StatusWireSchema,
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
