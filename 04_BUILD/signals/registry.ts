import type { Finding } from "../contracts/evidence";
import { evaluatePhotoReuse, SIGNAL_NAME, type ListingSnapshot } from "./photo-reuse";
import {
  evaluatePhotoScope,
  SIGNAL_NAME as PHOTO_SCOPE_SIGNAL_NAME,
} from "./photo-scope";

export type SignalId = typeof SIGNAL_NAME | typeof PHOTO_SCOPE_SIGNAL_NAME;

export interface SignalDefinition {
  readonly id: SignalId;
  readonly evaluate: (snapshot: ListingSnapshot) => Promise<Finding>;
}

export const SIGNALS: readonly SignalDefinition[] = [
  { id: "photo-reuse", evaluate: evaluatePhotoReuse },
];

const GENERATED_SIGNALS: readonly SignalDefinition[] = [
  { id: PHOTO_SCOPE_SIGNAL_NAME, evaluate: evaluatePhotoScope },
];

export const ALL_SIGNALS: readonly SignalDefinition[] = [...SIGNALS, ...GENERATED_SIGNALS];
