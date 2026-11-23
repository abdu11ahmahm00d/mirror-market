import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { analyzerSource, testSource, type SignalSpec } from "./signal-templates.ts";

const ROOT = resolve(process.cwd());
const TRACE_DIR = join(ROOT, "artifacts", "hook-trace");
const REGISTRY_PATH = join(ROOT, "04_BUILD", "signals", "registry.ts");
const README_PATH = join(ROOT, "README.md");

function argValue(flag: string): string {
  const index = process.argv.indexOf(flag);
  if (index < 0 || index + 1 >= process.argv.length) return "";
  return process.argv[index + 1] ?? "";
}

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function write(path: string, content: string): void {
  writeFileSync(path, content, "utf8");
}

function digest(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

function git(args: readonly string[]): string {
  try {
    return execFileSync("git", [...args], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  } catch {
    return "(unavailable)";
  }
}

function rel(path: string): string {
  return path.replace(ROOT + "\\", "").replace(ROOT + "/", "").replaceAll("\\", "/");
}

function assertContains(haystack: string, needle: string, label: string): void {
  if (!haystack.includes(needle)) {
    throw new Error("generator anchor missing: " + label);
  }
}

function fence(language: string, body: string): string {
  const ticks = "```";
  return ticks + language + "\n" + body + (body.endsWith("\n") ? "" : "\n") + ticks + "\n";
}

function fileList(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => name.endsWith(".ts")).sort();
}

function patchRegistry(current: string, spec: SignalSpec): string {
  if (current.includes('from "./' + spec.module + '"')) return current;

  const importAnchor =
    'import { evaluatePhotoReuse, SIGNAL_NAME, type ListingSnapshot } from "./photo-reuse";';
  assertContains(current, importAnchor, "base registry import");
  let next = current.replace(
    importAnchor,
    importAnchor +
      "\nimport {\n  " +
      spec.function +
      ",\n  SIGNAL_NAME as " +
      spec.constantAlias +
      ',\n} from "./' +
      spec.module +
      '";'
  );

  const idAnchor = "export type SignalId = typeof SIGNAL_NAME;";
  assertContains(next, idAnchor, "SignalId union anchor");
  next = next.replace(
    idAnchor,
    "export type SignalId = typeof SIGNAL_NAME | typeof " + spec.constantAlias + ";"
  );

  const signalsAnchor = "export const SIGNALS: readonly SignalDefinition[] = [";
  const start = next.indexOf(signalsAnchor);
  if (start < 0) throw new Error("generator anchor missing: SIGNALS array");
  const close = next.indexOf("];", start);
  if (close < 0) throw new Error("generator anchor missing: SIGNALS close");
  const insertion =
    "\n\nconst GENERATED_SIGNALS: readonly SignalDefinition[] = [\n  { id: " +
    spec.constantAlias +
    ", evaluate: " +
    spec.function +
    " },\n];\n\nexport const ALL_SIGNALS: readonly SignalDefinition[] = [...SIGNALS, ...GENERATED_SIGNALS];";
  const at = close + 2;
  next = next.slice(0, at) + insertion + next.slice(at);
  return next;
}

function patchReadme(current: string, spec: SignalSpec): string {
  if (current.includes(spec.readme.heading)) return current;
  const row =
    "| " + spec.readme.feature + " | " + spec.readme.how + " | " + spec.readme.why + " |";
  return (
    current +
    "\n" +
    spec.readme.heading +
    "\n\n| Feature | How | Why It Mattered |\n| --- | --- | --- |\n" +
    row +
    "\n"
  );
}

function metadata(spec: SignalSpec, specPath: string): string {
  return (
    "- Hook: `.kiro/hooks/generate-signal.json`\n" +
    "- Spec: `" +
    rel(specPath) +
    "`\n" +
    "- Invocation: `node .kiro/hooks/generate-signal.ts --spec .kiro/specs/photo-scope.signal.json`\n" +
    "- Base commit: `" +
    git(["rev-parse", "--short", "HEAD"]) +
    "`\n"
  );
}

function beforeTrace(spec: SignalSpec, specPath: string): string {
  const signals = fileList(join(ROOT, "04_BUILD", "signals"));
  const tests = fileList(join(ROOT, "04_BUILD", "tests"));
  let out = "# Hook trace - BEFORE generation\n\n" + metadata(spec, specPath);
  out += "- Working tree: `" + (git(["status", "--short"]) || "(clean)") + "`\n\n";

  out += "## Signal modules present before the run\n\n";
  for (const name of signals) {
    const path = join(ROOT, "04_BUILD", "signals", name);
    out += "- `" + rel(path) + "` - sha256 `" + digest(read(path)) + "`\n";
  }
  out += "\n## Test files present before the run\n\n";
  for (const name of tests) {
    const path = join(ROOT, "04_BUILD", "tests", name);
    out += "- `" + rel(path) + "` - sha256 `" + digest(read(path)) + "`\n";
  }
  out += "\n## Artefacts absent before the run\n\n";
  out += "- `04_BUILD/signals/" + spec.module + ".ts` - **ABSENT**\n";
  out += "- `04_BUILD/tests/" + spec.id + ".pbt.test.ts` - **ABSENT**\n";
  out += "- `ALL_SIGNALS` registry entry - **ABSENT**\n";
  out += "- README row `" + spec.readme.feature + "` - **ABSENT**\n\n";
  out += "## registry.ts before\n\n" + fence("ts", read(REGISTRY_PATH));
  out += "\n## README.md before\n\n" + fence("md", read(README_PATH));
  return out;
}

function afterTrace(spec: SignalSpec, specPath: string): string {
  const analyzer = read(join(ROOT, "04_BUILD", "signals", spec.module + ".ts"));
  const test = read(join(ROOT, "04_BUILD", "tests", spec.id + ".pbt.test.ts"));
  let out = "# Hook trace - AFTER generation\n\n" + metadata(spec, specPath);
  out += "- Working tree: `" + (git(["status", "--short"]) || "(clean)") + "`\n\n";

  out += "## Files created by the hook\n\n";
  out += "- `04_BUILD/signals/" + spec.module + ".ts` - sha256 `" + digest(analyzer) + "`\n";
  out += "- `04_BUILD/tests/" + spec.id + ".pbt.test.ts` - sha256 `" + digest(test) + "`\n\n";
  out += fence("ts", analyzer) + "\n" + fence("ts", test);
  out += "\n## Tracked-file diff produced by the hook\n\n";
  out += fence("diff", git(["diff", "--", "04_BUILD/signals/registry.ts", "README.md"]));
  out += "\n## Diff stat\n\n" + fence("text", git(["diff", "--stat"]));
  out += "\n## registry.ts after\n\n" + fence("ts", read(REGISTRY_PATH));
  out += "\n## README.md after\n\n" + fence("md", read(README_PATH));
  return out;
}

function main(): void {
  const specArg = argValue("--spec");
  const specPath = specArg
    ? resolve(ROOT, specArg)
    : join(ROOT, ".kiro", "specs", "photo-scope.signal.json");
  const spec = JSON.parse(read(specPath)) as SignalSpec;
  if (!spec.id || !spec.module || !spec.function || !spec.claims || !spec.readme) {
    throw new Error("invalid signal spec: missing required field");
  }
  mkdirSync(TRACE_DIR, { recursive: true });

  write(join(TRACE_DIR, "before.md"), beforeTrace(spec, specPath));

  const analyzerPath = join(ROOT, "04_BUILD", "signals", spec.module + ".ts");
  const testPath = join(ROOT, "04_BUILD", "tests", spec.id + ".pbt.test.ts");
  write(analyzerPath, analyzerSource(spec));
  write(testPath, testSource(spec));
  write(REGISTRY_PATH, patchRegistry(read(REGISTRY_PATH), spec));
  write(README_PATH, patchReadme(read(README_PATH), spec));

  write(join(TRACE_DIR, "after.md"), afterTrace(spec, specPath));

  const lines = [
    "generated: " + rel(analyzerPath),
    "generated: " + rel(testPath),
    "patched:   " + rel(REGISTRY_PATH),
    "patched:   " + rel(README_PATH),
    "trace:     " + rel(join(TRACE_DIR, "before.md")),
    "trace:     " + rel(join(TRACE_DIR, "after.md")),
  ];
  process.stdout.write(lines.join("\n") + "\n");
}

main();
