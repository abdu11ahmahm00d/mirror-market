export async function resolve(specifier, context, nextResolve) {
  if (
    specifier.startsWith(".") &&
    !/\.[cm]?[jt]sx?$/.test(specifier) &&
    !specifier.endsWith("/")
  ) {
    for (const suffix of [".ts", "/index.ts"]) {
      try {
        return await nextResolve(specifier + suffix, context);
      } catch {
        continue;
      }
    }
  }
  return nextResolve(specifier, context);
}
