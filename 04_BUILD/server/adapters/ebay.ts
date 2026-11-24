import { ADAPTER_IDS } from "../../contracts/adapter-trace";
import { EBAY_ADAPTER_ENABLED, serverEnv } from "../config";
import { buildUnknown, type AdapterContext, type AdapterResult } from "../adapters";

type ComparableFetcher = (ctx: AdapterContext) => Promise<AdapterResult>;

function hasEbayCredentials(): boolean {
  const clientId: string | undefined = serverEnv.EBAY_CLIENT_ID;
  const clientSecret: string | undefined = serverEnv.EBAY_CLIENT_SECRET;
  return (
    typeof clientId === "string" &&
    clientId.length > 0 &&
    typeof clientSecret === "string" &&
    clientSecret.length > 0
  );
}

export function createEbayAdapter(injected?: ComparableFetcher): ComparableFetcher {
  if (!EBAY_ADAPTER_ENABLED || !hasEbayCredentials() || injected === undefined) {
    return (_ctx: AdapterContext): Promise<AdapterResult> =>
      Promise.resolve(buildUnknown(ADAPTER_IDS.ebay, "ebay-not-enabled", Date.now(), "unknown"));
  }
  return injected;
}
