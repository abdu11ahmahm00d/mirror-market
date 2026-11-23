import "./adapter-trace.css";
import { makeElement } from "./dom";
import { statusIcon } from "./icons";

export interface TraceRowData {
  readonly adapter: string;
  readonly status: string;
  readonly durationMs?: number;
}

interface AdapterSpec {
  readonly adapter: string;
  readonly okLine: string;
}

const ADAPTERS: readonly AdapterSpec[] = [
  {
    adapter: "live:hf-extraction",
    okLine: "Source-checked claims returned by the extraction adapter and gated before filing.",
  },
  {
    adapter: "live:wayback-cdx",
    okLine: "Archived snapshot records returned; marked ARCHIVED, not current.",
  },
  {
    adapter: "live:marketplace-ask",
    okLine: "Current asking prices returned; labelled ASK, not sold prices, with source and digest on each.",
  },
  {
    adapter: "live:ebay-browse",
    okLine: "Boundary present; credentials not injected.",
  },
];

const OFFLINE_LINE =
  "No live adapter run in offline mode; local fixture signals were tested. Nothing was inferred from this adapter.";

const STATUS_LINE: Readonly<Record<string, string>> = {
  OK: "The adapter returned bytes; what returned is stated above.",
  UNKNOWN: "No verifiable data returned; nothing was inferred.",
  TIMEOUT: "Time budget exceeded; no bytes retained.",
  ERROR: "Adapter failed; affected finding filed as UNKNOWN if no bytes arrived.",
  RESERVED: "Boundary present; credentials not injected.",
};

function statusFor(row: TraceRowData | undefined, adapter: AdapterSpec): string {
  if (adapter.adapter === "live:ebay-browse") return "RESERVED";
  if (row === undefined) return "UNKNOWN";
  return row.status.toUpperCase();
}

function explanationFor(status: string, adapter: AdapterSpec, hasRun: boolean): string {
  if (status === "RESERVED") return STATUS_LINE.RESERVED;
  if (status === "OK") return adapter.okLine;
  if (!hasRun) return OFFLINE_LINE;
  return STATUS_LINE[status] ?? STATUS_LINE.UNKNOWN;
}

function detailFor(status: string, row: TraceRowData | undefined): string {
  const elapsed = row?.durationMs === undefined ? "elapsed not recorded" : `elapsed ${row.durationMs} ms`;
  const bytes =
    status === "OK"
      ? "returned bytes digested in the filed record"
      : "no bytes retained in this trace";
  return `${elapsed} · endpoint host category: same-origin analysis proxy · ${bytes}. A status is not a finding.`;
}

function traceRow(spec: AdapterSpec, data: TraceRowData | undefined, hasRun: boolean): HTMLElement {
  const status = statusFor(data, spec);
  const row = makeElement("div", "adapter-trace__row");
  row.dataset.status = status;

  const name = makeElement("span", "adapter-trace__name", spec.adapter);
  const label = makeElement("span", "adapter-trace__status");
  label.append(statusIcon(status, 16), document.createTextNode(` ${status}`));
  const detail = makeElement("details", "adapter-trace__detail");
  const summary = makeElement("summary", "adapter-trace__summary", "TRACE DETAIL");
  const body = makeElement("p", "adapter-trace__detail-body", detailFor(status, data));
  detail.append(summary, body);

  const explanation = makeElement("p", "adapter-trace__explanation", explanationFor(status, spec, hasRun));
  row.append(name, label, explanation, detail);
  return row;
}

export function renderAdapterTrace(trace?: readonly TraceRowData[]): HTMLElement {
  const rows = trace ?? [];
  const hasRun = trace !== undefined;
  const byAdapter = new Map(rows.map((row) => [row.adapter, row]));
  const statuses = ADAPTERS.map((spec) => statusFor(byAdapter.get(spec.adapter), spec));
  const count = (value: string): number => statuses.filter((status) => status === value).length;

  const strip = makeElement("section", "adapter-trace");
  strip.setAttribute("role", "region");
  strip.setAttribute("aria-label", "Adapter trace");

  const head = makeElement("div", "adapter-trace__head");
  head.setAttribute("aria-live", "polite");
  head.append(
    makeElement(
      "p",
      "adapter-trace__title",
      `ADAPTER TRACE · 4 ADAPTERS · ${count("OK")} OK · ${count("UNKNOWN")} UNKNOWN · ${count("TIMEOUT")} TIMEOUT · ${count("ERROR")} ERROR · ${count("RESERVED")} RESERVED`
    ),
    makeElement(
      "p",
      "adapter-trace__scope",
      hasRun
        ? "Statuses reported verbatim from the live run. A status is never a finding."
        : "OFFLINE FIXTURE · NO LIVE ADAPTER RUN · statuses describe this run, not a finding."
    )
  );

  const body = makeElement("div", "adapter-trace__body");
  if (rows.length === 0 && hasRun) {
    body.append(
      makeElement("p", "adapter-trace__empty", "NO ADAPTER TRACE · ANALYSIS DID NOT REACH THE ADAPTERS.")
    );
  } else {
    for (const spec of ADAPTERS) body.append(traceRow(spec, byAdapter.get(spec.adapter), hasRun));
  }

  strip.append(head, body);
  return strip;
}
