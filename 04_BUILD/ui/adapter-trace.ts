import "./adapter-trace.css";
import { offlineViews, viewForRow, type TraceRowView } from "../contracts/adapter-trace";
import { makeElement } from "./dom";
import { statusIcon } from "./icons";

export interface TraceRowData {
  readonly adapter: string;
  readonly status: string;
  readonly durationMs?: number;
}

function detailFor(view: TraceRowView): string {
  const elapsed = view.durationMs === undefined ? "elapsed not recorded" : `elapsed ${view.durationMs} ms`;
  const bytes =
    view.status === "OK"
      ? "returned bytes digested in the filed record"
      : "no bytes retained in this trace";
  return `${elapsed} · endpoint host category: same-origin analysis proxy · ${bytes}. A status is not a finding.`;
}

function traceRow(view: TraceRowView): HTMLElement {
  const row = makeElement("div", "adapter-trace__row");
  row.dataset.status = view.status;
  row.dataset.identity = view.identity;

  const name = makeElement("span", "adapter-trace__name", view.identity);
  const label = makeElement("span", "adapter-trace__status");
  label.append(statusIcon(view.status, 16), document.createTextNode(` ${view.status}`));
  const detail = makeElement("details", "adapter-trace__detail");
  const summary = makeElement("summary", "adapter-trace__summary", "TRACE DETAIL");
  const body = makeElement("p", "adapter-trace__detail-body", detailFor(view));
  detail.append(summary, body);

  const explanation = makeElement(
    "p",
    "adapter-trace__explanation",
    `PROVIDER · ${view.provider} — ${view.explanation}`
  );
  row.append(name, label, explanation, detail);
  return row;
}

export function renderAdapterTrace(trace?: readonly TraceRowData[]): HTMLElement {
  const hasRun = trace !== undefined;
  const views: readonly TraceRowView[] = hasRun
    ? (trace as readonly TraceRowData[]).map((row) => viewForRow(row, true))
    : offlineViews();
  const count = (value: string): number => views.filter((view) => view.status === value).length;

  const strip = makeElement("section", "adapter-trace");
  strip.setAttribute("role", "region");
  strip.setAttribute("aria-label", "Adapter trace");

  const head = makeElement("div", "adapter-trace__head");
  head.setAttribute("aria-live", "polite");
  head.append(
    makeElement(
      "p",
      "adapter-trace__title",
      `ADAPTER TRACE · ${views.length} IDENTITIES · ${count("OK")} OK · ${count("UNKNOWN")} UNKNOWN · ${count("TIMEOUT")} TIMEOUT · ${count("ERROR")} ERROR · ${count("RESERVED")} RESERVED`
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
  if (views.length === 0 && hasRun) {
    body.append(
      makeElement("p", "adapter-trace__empty", "NO ADAPTER TRACE · ANALYSIS DID NOT REACH THE ADAPTERS.")
    );
  } else {
    for (const view of views) body.append(traceRow(view));
  }

  strip.append(head, body);
  return strip;
}
