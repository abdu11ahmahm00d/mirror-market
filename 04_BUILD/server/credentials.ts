import { serverEnv } from "./config";

const extractionToken: string | undefined = (() => {
  const value = serverEnv.HF_TOKEN;
  return typeof value === "string" && value.length > 0 ? value : undefined;
})();

export function hasExtractionCredential(): boolean {
  return extractionToken !== undefined;
}

export function getExtractionToken(): string | undefined {
  return extractionToken;
}
