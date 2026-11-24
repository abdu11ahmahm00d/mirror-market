import "./live-analysis.css";
import { ConfidenceLevel, KnowledgeState, sha256Digest, type Finding } from "../contracts/evidence";
import { decodeConfidence, decodeKnowledge } from "../contracts/evidence-vocabulary";
import type { AnalyzeResponse } from "../server/schemas";
import { renderAdapterTrace } from "./adapter-trace";
import {
  renderChainOfCustody,
  renderDocket,
  renderIntakeMemo,
  renderScopeBand,
  shortDigest,
} from "./case-board";
import { makeElement } from "./dom";
import { icon, statusIcon } from "./icons";
import { beginLoading } from "./loading-gate";
import { orb } from "./orb";
import { renderReceiptsRail } from "./receipts-rail";

type Mode = "live" | "offline";
type StatusState = "idle" | "loading" | "ready" | "error";

const ENDPOINT = "/api/analyze";
const RAW_TEXT_BYTE_LIMIT = 65536;

let keyBase = 100000;

interface ErrorBody {
  readonly error?: { readonly code?: string };
}

function toFinding(raw: AnalyzeResponse["findings"][number]): Finding {
  const knowledge = decodeKnowledge(raw.knowledge);
  const confidence = decodeConfidence(raw.confidence.level);
  return {
    claim: raw.claim,
    source: { name: raw.source.name, snapshot: raw.source.snapshot },
    digest: raw.digest,
    confidence: {
      level: (confidence.recognized ? confidence.value : raw.confidence.level) as ConfidenceLevel,
      basis: raw.confidence.basis,
    },
    knowledge: knowledge.value as KnowledgeState,
  };
}

function renderVocabularyIssues(payload: AnalyzeResponse): HTMLElement | undefined {
  const issues = payload.findings.flatMap((raw, index) => {
    const decoded = [decodeKnowledge(raw.knowledge), decodeConfidence(raw.confidence.level)];
    return decoded
      .filter((result) => !result.recognized)
      .map((result) => `FINDING ${index + 1} · ${result.label} · ${result.reason ?? ""}`);
  });
  if (issues.length === 0) return undefined;
  const box = makeElement("section", "live-error");
  box.setAttribute("role", "status");
  box.append(
    makeElement("p", "live-error__title", "UNRECOGNISED VOCABULARY · EXPLICIT UNKNOWN"),
    ...issues.map((issue) => makeElement("p", "live-error__detail", issue))
  );
  return box;
}

async function caseDigest(payload: AnalyzeResponse): Promise<string> {
  return sha256Digest(
    [
      payload.snapshot.provenance,
      payload.snapshot.listingId,
      ...payload.findings.map((finding) => `${finding.source.name}:${finding.digest}`),
    ].join("|")
  );
}

async function renderLiveResult(payload: AnalyzeResponse, sourceLabel: string): Promise<HTMLElement> {
  const findings = payload.findings.map(toFinding);
  const unknowns = findings.filter((finding) => finding.knowledge === KnowledgeState.Unknown).length;
  const digest = await caseDigest(payload);
  const section = makeElement("section", "live-result case-board");
  section.setAttribute("aria-label", "Live analysis result");

  const head = makeElement("header", "live-result__head");
  head.append(
    makeElement("p", "live-result__id", "ARCHIVE RECORD · LIVE ANALYSIS RESULT"),
    renderDocket([
      "FILED LOCAL 2026-11-23",
      `SOURCE · ${sourceLabel}`,
      "LIVE API RESPONSE",
      `SNAPSHOT · ${payload.snapshot.provenance}`,
      `sha256:${shortDigest(digest)} · CASE RECORD`,
    ])
  );

  const analysis = makeElement("div", "analysis-grid");
  const exhibits = makeElement("div", "analysis-grid__left");
  exhibits.append(renderReceiptsRail(findings, keyBase));
  const rail = makeElement("div", "analysis-grid__rail");
  rail.append(renderAdapterTrace(payload.trace));
  analysis.append(exhibits, rail);
  keyBase += findings.length + 1;

  const issues = renderVocabularyIssues(payload);
  section.append(
    head,
    renderScopeBand(unknowns, payload.snapshot.listingId, digest),
    analysis,
    ...(issues === undefined ? [] : [issues]),
    renderChainOfCustody(findings.length, unknowns)
  );
  return section;
}

function renderError(title: string, detail: string): HTMLElement {
  const box = makeElement("section", "live-error");
  box.setAttribute("role", "alert");
  box.append(
    makeElement("p", "live-error__title", title),
    makeElement("p", "live-error__detail", detail),
    makeElement("p", "live-error__note", "NO FINDINGS TO SHOW · UNKNOWN REMAINS FIRST-CLASS · ENTRY RETAINED")
  );
  return box;
}

async function errorDetail(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as ErrorBody;
    const code = body.error?.code;
    if (code !== undefined && code.length > 0) {
      return `The analysis endpoint returned ${code} with HTTP ${response.status}. No adapter bytes were retained for this case, so nothing beyond that status is filed.`;
    }
  } catch {
    return `The analysis endpoint returned HTTP ${response.status}. No adapter bytes were retained for this case, so nothing beyond that status is filed.`;
  }
  return `The analysis endpoint returned HTTP ${response.status}. No adapter bytes were retained for this case, so nothing beyond that status is filed.`;
}

function statusKey(state: StatusState): string {
  if (state === "ready") return "OK";
  if (state === "error") return "ERROR";
  if (state === "loading") return "UNKNOWN";
  return "RESERVED";
}

function setStatus(host: HTMLElement, state: StatusState, text: string): void {
  host.dataset.state = state;
  const iconHost = host.querySelector<HTMLElement>(".status-line__icon");
  const textHost = host.querySelector<HTMLElement>(".status-line__text");
  if (iconHost) iconHost.replaceChildren(statusIcon(statusKey(state)));
  if (textHost) textHost.textContent = text;
}

export function renderAnalysisDeck(renderOffline: () => HTMLElement): HTMLElement {
  const root = makeElement("section", "deck");
  root.dataset.mode = "live";

  const modeSwitch = makeElement("div", "mode-switch");
  modeSwitch.setAttribute("role", "group");
  modeSwitch.setAttribute("aria-label", "Analysis mode");
  const liveButton = makeElement("button", "mode-switch__button");
  const offlineButton = makeElement("button", "mode-switch__button");
  const liveLabel = makeElement("span", "mode-switch__label", "LIVE API");
  const offlineLabel = makeElement("span", "mode-switch__label", "OFFLINE FIXTURES");
  liveLabel.setAttribute("aria-live", "polite");
  offlineLabel.setAttribute("aria-live", "polite");
  const liveIcon = icon("mode-live", 16, 2, "mode-switch__icon");
  const offlineIcon = icon("mode-offline", 16, 1.5, "mode-switch__icon");
  liveButton.append(liveIcon, liveLabel);
  offlineButton.append(offlineIcon, offlineLabel);
  liveButton.type = "button";
  offlineButton.type = "button";
  liveButton.setAttribute("aria-pressed", "true");
  offlineButton.setAttribute("aria-pressed", "false");
  modeSwitch.append(liveButton, offlineButton);

  const livePane = makeElement("div", "deck__pane");
  const offlinePane = makeElement("div", "deck__pane");
  offlinePane.hidden = true;
  offlinePane.append(
    makeElement("p", "offline-badge", "LABELED OFFLINE FIXTURES / SYNTHETIC PATTERNS")
  );

  const form = makeElement("form", "paste-form");
  const intro = makeElement(
    "p",
    "deck__intro",
    "Paste a secondhand listing and we file what the page leaves out — each item with a named source, a captured date and a SHA-256 digest. Four signals run; four adapters report their status. No account, no key, no verdict. Everything below is recorded, not judged."
  );

  const inputLabel = makeElement("label", "paste-form__label", "PASTE LISTING TEXT");
  inputLabel.htmlFor = "listing-input";
  const input = makeElement("textarea", "paste-form__input");
  input.id = "listing-input";
  input.rows = 7;
  input.placeholder =
    "Paste the listing title, description, seller text, and any messages here, including the full text of anything the page shows in a collapsed panel.";
  input.setAttribute("aria-describedby", "paste-status paste-counter");

  const counter = makeElement("p", "paste-form__counter", "0 bytes of 65 536 · local limit");
  counter.id = "paste-counter";
  input.addEventListener("input", () => {
    const bytes = new TextEncoder().encode(input.value).byteLength;
    counter.textContent = `${bytes} bytes of 65 536 · local limit`;
  });

  const sourceLabel = makeElement("label", "paste-form__source-label", "SOURCE LABEL · OPTIONAL");
  sourceLabel.htmlFor = "source-label";
  const sourceInput = makeElement("input", "paste-form__source");
  sourceInput.id = "source-label";
  sourceInput.type = "text";
  sourceInput.maxLength = 120;
  sourceInput.placeholder = "Where this text came from";

  const submit = makeElement("button", "paste-form__submit");
  submit.append(icon("analyze", 24, 2), document.createTextNode(" FILE THIS LISTING"));
  submit.type = "submit";

  const status = makeElement("p", "status-line");
  const statusIconHost = makeElement("span", "status-line__icon");
  const statusText = makeElement("span", "status-line__text", "READY · NO ANALYSIS REQUESTED · FOUR SIGNALS STAND BY");
  statusIconHost.append(statusIcon("RESERVED"));
  status.append(statusIconHost, statusText);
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
      results.replaceChildren(
        renderError(
          "PASTE LISTING TEXT OR CHOOSE A LABELLED FIXTURE.",
          "The listing field is empty. We cannot file a case without source text, so no adapter was called and no findings were assembled."
        )
      );
      setStatus(status, "error", "NO TEXT FILED · NO ADAPTER CALLED · NOTHING INFERRED");
      input.focus();
      return;
    }
    if (new TextEncoder().encode(rawText).byteLength > RAW_TEXT_BYTE_LIMIT) {
      results.replaceChildren(
        renderError(
          "TEXT EXCEEDS 64 KIB · SHORTEN THE PASTE.",
          "The request limit is 65 536 bytes. Nothing was sent to the analysis endpoint and no adapter was called."
        )
      );
      setStatus(status, "error", "TEXT EXCEEDS 64 KIB · NOTHING SENT · NOTHING INFERRED");
      return;
    }

    const label = sourceInput.value.trim();
    const loadingText = "ANALYZING · PLEASE WAIT · ADAPTER TRACE WILL BE FILED";
    submit.disabled = true;
    results.replaceChildren();
    setStatus(status, "loading", loadingText);
    const gate = beginLoading(status, {
      orb: orb("field", 48),
      status: statusText,
      loadingText,
      mount: (element) => status.prepend(element),
    });
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText, ...(label.length > 0 ? { sourceLabel: label } : {}) }),
      });
      if (!response.ok) throw new Error(await errorDetail(response));
      const payload = (await response.json()) as AnalyzeResponse;
      const result = await renderLiveResult(payload, label.length > 0 ? label : "PASTED LISTING TEXT");
      const readyText = "ANALYSIS FILED · NOT A VERDICT · UNKNOWN REMAINS FIRST-CLASS";
      gate.settle(readyText, () => {
        results.replaceChildren(result);
        setStatus(status, "ready", readyText);
        submit.disabled = false;
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "The request failed before any adapter was called.";
      const errorBox = renderError("ANALYSIS UNAVAILABLE", detail);
      const errorText = "ANALYSIS FAILED · NO FINDINGS TO SHOW · ENTRY RETAINED";
      gate.settle(errorText, () => {
        results.replaceChildren(errorBox);
        setStatus(status, "error", errorText);
        submit.disabled = false;
      });
    }
  }

  let offlineBuilt = false;
  function setMode(mode: Mode): void {
    const live = mode === "live";
    root.dataset.mode = mode;
    liveButton.setAttribute("aria-pressed", String(live));
    offlineButton.setAttribute("aria-pressed", String(!live));
    liveIcon.setAttribute("stroke-width", live ? "2" : "1.5");
    offlineIcon.setAttribute("stroke-width", live ? "1.5" : "2");
    livePane.hidden = !live;
    offlinePane.hidden = live;
    if (!live && !offlineBuilt) {
      offlinePane.append(renderOffline());
      offlineBuilt = true;
    }
  }

  function switchMode(mode: Mode): void {
    setMode(mode);
    const live = mode === "live";
    const button = live ? liveButton : offlineButton;
    const label = live ? liveLabel : offlineLabel;
    const original = live ? "LIVE API" : "OFFLINE FIXTURES";
    const loadingText = live ? "SWITCHING TO LIVE API…" : "SWITCHING TO OFFLINE FIXTURES…";
    const gate = beginLoading(button, {
      orb: orb("field", 40),
      status: label,
      loadingText,
      mount: (element) => button.prepend(element),
    });
    gate.settle(original);
  }

  liveButton.addEventListener("click", () => switchMode("live"));
  offlineButton.addEventListener("click", () => switchMode("offline"));

  const actions = makeElement("div", "paste-form__actions");
  actions.append(submit);
  form.append(inputLabel, input, counter, sourceLabel, sourceInput, actions);

  const intake = makeElement("div", "intake-grid");
  intake.append(form, renderIntakeMemo());
  livePane.append(intro, intake, status, results);
  root.append(modeSwitch, livePane, offlinePane);
  setMode("live");
  return root;
}
