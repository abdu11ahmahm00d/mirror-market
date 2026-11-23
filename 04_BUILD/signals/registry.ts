import type { Finding } from "../contracts/evidence";
import { evaluatePhotoReuse, SIGNAL_NAME, type ListingSnapshot } from "./photo-reuse";
import {
  evaluatePhotoScope,
  SIGNAL_NAME as PHOTO_SCOPE_SIGNAL_NAME,
} from "./photo-scope";
import {
  evaluateSellerAccountAge,
  SIGNAL_NAME as SELLER_ACCOUNT_AGE_SIGNAL_NAME,
} from "./seller-account-age";
import {
  evaluatePressureLanguage,
  SIGNAL_NAME as PRESSURE_LANGUAGE_SIGNAL_NAME,
} from "./pressure-language";

export type SignalId =
  | typeof SIGNAL_NAME
  | typeof PHOTO_SCOPE_SIGNAL_NAME
  | typeof SELLER_ACCOUNT_AGE_SIGNAL_NAME
  | typeof PRESSURE_LANGUAGE_SIGNAL_NAME;

export interface SignalDefinition {
  readonly id: SignalId;
  readonly evaluate: (snapshot: ListingSnapshot) => Promise<Finding>;
}

export const SIGNALS: readonly SignalDefinition[] = [
  { id: "photo-reuse", evaluate: evaluatePhotoReuse },
  { id: SELLER_ACCOUNT_AGE_SIGNAL_NAME, evaluate: evaluateSellerAccountAge },
  { id: PRESSURE_LANGUAGE_SIGNAL_NAME, evaluate: evaluatePressureLanguage },
];

const GENERATED_SIGNALS: readonly SignalDefinition[] = [
  { id: PHOTO_SCOPE_SIGNAL_NAME, evaluate: evaluatePhotoScope },
];

export const ALL_SIGNALS: readonly SignalDefinition[] = [...SIGNALS, ...GENERATED_SIGNALS];
