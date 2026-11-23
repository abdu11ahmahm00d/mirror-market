import type { Finding } from "../contracts/evidence";
import { evaluatePhotoReuse, SIGNAL_NAME, type ListingSnapshot } from "./photo-reuse";

export type SignalId = typeof SIGNAL_NAME;

export interface SignalDefinition {
  readonly id: SignalId;
  readonly evaluate: (snapshot: ListingSnapshot) => Promise<Finding>;
}

export const SIGNALS: readonly SignalDefinition[] = [
  { id: "photo-reuse", evaluate: evaluatePhotoReuse },
];
