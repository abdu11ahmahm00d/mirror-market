import "./live-analysis.css";
import { ConfidenceLevel, KnowledgeState, type Finding } from "../contracts/evidence";
import type { AnalyzeResponse } from "../server/schemas";
import { renderAttention } from "./attention";
import { makeElement } from "./dom";
import { renderReceiptsRail } from "./receipts-rail";

type Mode = "live" | "offline";
type StatusState = "idle" | "loading" | "ready" | "error";

const ENDPOINT = "/api/analyze";
const RAW_TEXT_BYTE_LIMIT = 65536;

const KNOWLEDGE_BY_VALUE: Readonly<Record<string, KnowledgeState>> = {
  KNOWN: KnowledgeState.Known,
  UNKNOWN: KnowledgeState.Unknown,
  CONTRADICTORY: KnowledgeState.Contradictory,
};

const LEVEL_BY_VALUE: Readonly<Record<string, ConfidenceLevel>> = {
  DIRECT: ConfidenceLevel.Direct,
  CORROBORATED: ConfidenceLevel.Corroborated,
  SINGLE_SOURCE: ConfidenceLevel.SingleSource,
};

let keyBase = 100000;

interface ErrorBody {
  readonly error?: { readonly code?: string };
}

function toFinding(raw: AnalyzeResponse["findings"][number]): Finding {
  return {
    claim: raw.claim,
    source: { name: raw.source.name, snapshot: raw.source.snapshot },
    digest: raw.digest,
    confidence: {
      level: LEVEL_BY_VALUE[raw.confidence.level] ?? ConfidenceLevel.SingleSource,
      basis: raw.confidence.basis,
    },
    knowledge: KNOWLEDGE_BY_VALUE[raw.knowledge] ?? KnowledgeState.Unknown,
  };
}

function traceSummary(trace: readonly { adapter: string; status: string }[]): string {
  if (trace.length === 0) return "NO ADAPTER TRACE";
  return trace.map((item) => `${item.adapter} · ${item.status.toUpperCase()}`).join(" / ");
}

function renderLiveResult(payload: AnalyzeResponse, sourceLabel: string): HTMLElement {
  const findings = payload.findings.map(toFinding);
  const section = makeElement("section", "live-result");
  section.setAttribute("aria-label", "Live analysis result");

  const head = makeElement("header", "live-result__head");
  head.append(makeElement("p", "live-result__id", `SOURCE · ${sourceLabel} · LIVE API RESPONSE`));

  const scope = makeElement("div", "live-result__scope");
  scope.append(
    makeElement("span", "live-result__scope-item", `SNAPSHOT · ${payload.snapshot.provenance}`),
    makeElement("span", "live-result__scope-item", `TRACE · ${traceSummary(payload.trace)}`),
    makeElement("span", "live-result__scope-item", "ANALYSIS LOCAL · NOT A VERDICT"),
    renderAttention(findings)
  );

  const railHost = makeElement("div", "live-result__rail");
  railHost.append(renderReceiptsRail(findings, keyBase));
  keyBase += findings.length + 1;

  section.append(head, scope, railHost);
  return section;
}

function renderError(detail: string): HTMLElement {
  const box = makeElement("section", "live-error");
  box.setAttribute("role", "alert");
  box.append(
    makeElement("p", "live-error__title", "ANALYSIS UNAVAILABLE"),
    makeElement("p", "live-error__detail", detail),
    makeElement("p", "live-error__note", "NO FINDINGS TO SHOW · UNKNOWN REMAINS FIRST-CLASS")
  );
  return box;
}

async function errorDetail(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as ErrorBody;
    const code = body.error?.code;
    if (code !== undefined && code.length > 0) return `${code} · HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
  return `HTTP ${response.status}`;
}

function setStatus(host: HTMLElement, state: StatusState, text: string): void {
  host.dataset.state = state;
  host.textContent = text;
}

export function renderAnalysisDeck(renderOffline: () => HTMLElement): HTMLElement {
  const root = makeElement("section", "deck");
  root.dataset.mode = "live";

  const modeSwitch = makeElement("div", "mode-switch");
  modeSwitch.setAttribute("role", "group");
  modeSwitch.setAttribute("aria-label", "Analysis mode");
  const liveButton = makeElement("button", "mode-switch__button", "LIVE API");
  const offlineButton = makeElement("button", "mode-switch__button", "OFFLINE FIXTURES");
  liveButton.type = "button";
  offlineButton.type = "button";
  liveButton.setAttribute("aria-pressed", "true");
  offlineButton.setAttribute("aria-pressed", "false");
  modeSwitch.append(liveButton, offlineButton);

  const livePane = makeElement("div", "deck__pane");
  const offlinePane = makeElement("div", "deck__pane");
  offlinePane.hidden = true;
  offlinePane.append(
    makeElement("p", "offline-badge", "LABELED OFFLINE FIXTURES / SYNTHETIC")
  );

  const form = makeElement("form", "paste-form");
  const intro = makeElement(
    "p",
    "deck__intro",
    "Paste listing text below. Findings are evidence receipts, not a verdict. UNKNOWN stays first-class."
  );

  const inputLabel = makeElement("label", "paste-form__label", "PASTE LISTING TEXT");
  inputLabel.htmlFor = "listing-input";
  const input = makeElement("textarea", "paste-form__input");
  input.id = "listing-input";
  input.rows = 7;
  input.placeholder = "Paste the listing title, description, seller text, and any messages here.";
  input.setAttribute("aria-describedby", "paste-status");

  const sourceLabel = makeElement("label", "paste-form__source-label", "SOURCE LABEL · OPTIONAL");
  sourceLabel.htmlFor = "source-label";
  const sourceInput = makeElement("input", "paste-form__source");
  sourceInput.id = "source-label";
  sourceInput.type = "text";
  sourceInput.maxLength = 120;
  sourceInput.placeholder = "Where this text came from";

  const submit = makeElement("button", "paste-form__submit", "ANALYZE");
  submit.type = "submit";

  const status = makeElement("p", "status-line", "READY · NO ANALYSIS REQUESTED");
  status.id = "paste-status";
  status.dataset.state = "idle";
  status.setAttribute("aria-live", "polite");

  const results = makeElement("div", "deck__results");

  form.addEventListener("submit", (event: SubmitEvent) => {
    event.preventDefault();
    void runAnalysis();
  });

  async function runAnalysis(): Promise<void> {
    if (submit.disabled) return;
    const rawText = input.value;
    if (rawText.trim().length === 0) {
      results.replaceChildren(renderError("The listing text field is empty."));
      setStatus(status, "error", "NO TEXT TO ANALYZE · PASTE A LISTING FIRST");
      input.focus();
      return;
    }
    if (new TextEncoder().encode(rawText).byteLength > RAW_TEXT_BYTE_LIMIT) {
      results.replaceChildren(renderError("The listing text exceeds the 64 KiB request limit."));
      setStatus(status, "error", "TEXT EXCEEDS 64 KIB · SHORTEN THE PASTE");
      return;
    }

    const label = sourceInput.value.trim();
    submit.disabled = true;
    results.replaceChildren();
    setStatus(status, "loading", "ANALYZING · PLEASE WAIT");
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText, ...(label.length > 0 ? { sourceLabel: label } : {}) }),
      });
      if (!response.ok) throw new Error(await errorDetail(response));
      const payload = (await response.json()) as AnalyzeResponse;
      results.replaceChildren(renderLiveResult(payload, label.length > 0 ? label : "PASTED LISTING TEXT"));
      setStatus(status, "ready", "ANALYSIS COMPLETE · NOT A VERDICT · UNKNOWN IS FIRST-CLASS");
    } catch (error) {
      const detail = error instanceof Error ? error.message : "REQUEST FAILED";
      results.replaceChildren(renderError(detail));
      setStatus(status, "error", "ANALYSIS FAILED · NO FINDINGS TO SHOW");
    } finally {
      submit.disabled = false;
    }
  }

  let offlineBuilt = false;
  function setMode(mode: Mode): void {
    const live = mode === "live";
    root.dataset.mode = mode;
    liveButton.setAttribute("aria-pressed", String(live));
    offlineButton.setAttribute("aria-pressed", String(!live));
    livePane.hidden = !live;
    offlinePane.hidden = live;
    if (!live && !offlineBuilt) {
      offlinePane.append(renderOffline());
      offlineBuilt = true;
    }
  }

  liveButton.addEventListener("click", () => setMode("live"));
  offlineButton.addEventListener("click", () => setMode("offline"));

  const actions = makeElement("div", "paste-form__actions");
  actions.append(submit);
  form.append(inputLabel, input, sourceLabel, sourceInput, actions);
  livePane.append(intro, form, status, results);
  root.append(modeSwitch, livePane, offlinePane);
  setMode("live");
  return root;
}
