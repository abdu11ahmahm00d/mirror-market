// Loader hook for the serverless entry.
// The product's TypeScript uses extensionless relative imports ("./config").
// Locally they resolve through 04_BUILD/server/register.mjs; here in the lambda
// we re-resolve them to whatever the builder emitted (.js) or to the source (.ts).
const SUFFIXES = [".js", ".ts", "/index.js", "/index.ts"];

export async function resolve(specifier, context, nextResolve) {
  if (
    specifier.startsWith(".") &&
    !/\.[cm]?[jt]sx?$/.test(specifier) &&
    !specifier.endsWith("/")
  ) {
    for (const suffix of SUFFIXES) {
      try {
        return await nextResolve(specifier + suffix, context);
      } catch {
        // try the next candidate
      }
    }
  }
  return nextResolve(specifier, context);
}
