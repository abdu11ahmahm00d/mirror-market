import "./live-analysis.css";
import { ConfidenceLevel, KnowledgeState, type Finding } from "../contracts/evidence";
import { decodeConfidence, decodeKnowledge } from "../contracts/evidence-vocabulary";
import type { AnalyzeResponse } from "../server/schemas";
import { renderAdapterTrace } from "./adapter-trace";
import {
  renderChainOfCustody,
  renderDocket,
  renderIntakeMemo,
  renderRetrievalUnknown,
  renderScopeBand,
  type RetrievalReceipt,
} from "./case-board";
import { caseDigest, filingStamp, shortDigest } from "./case-record";
import { makeElement } from "./dom";
import { icon, statusIcon } from "./icons";
import { runInFlight } from "./in-flight-action";
import { renderReceiptsRail } from "./receipts-rail";

type Mode = "live" | "offline";
type StatusState = "idle" | "loading" | "fetching" | "ready" | "error" | "blocked" | "empty";

const ENDPOINT = "/api/analyze";
const RAW_TEXT_BYTE_LIMIT = 65536;
const EMPTY_RETRIEVAL_REASON = "no extracted text";

const READY_TEXT = "LISTING FILED · NOT A VERDICT · UNKNOWN REMAINS FIRST-CLASS";
const BLOCKED_TEXT = "RETRIEVAL BLOCKED · NO PAGE BYTES · UNKNOWN FILED";
const EMPTY_TEXT = "RETRIEVAL RETURNED NO CONTENT · NOTHING OBSERVED · UNKNOWN RETAINED";
const ERROR_TEXT = "ANALYSIS UNAVAILABLE";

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

function looksLikeListingUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname.length > 0;
  } catch {
    return false;
  }
}

function retrievalReceiptOf(payload: AnalyzeResponse, sourceUrl: string): RetrievalReceipt | undefined {
  const raw = payload.snapshot.receipts.find((item) => item.source.name === sourceUrl);
  if (raw === undefined) return undefined;
  return {
    url: sourceUrl,
    reason: raw.source.snapshot,
    kind: raw.source.snapshot.includes(EMPTY_RETRIEVAL_REASON) ? "empty" : "blocked",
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

async function renderLiveResult(
  payload: AnalyzeResponse,
  sourceLabel: string,
  retrieval?: RetrievalReceipt
): Promise<HTMLElement> {
  const allFindings = payload.findings.map(toFinding);
  const findings = retrieval === undefined ? allFindings : allFindings.filter((item) => item.source.name !== retrieval.url);
  const unknowns = findings.filter((finding) => finding.knowledge === KnowledgeState.Unknown).length;
  const known = findings.length - unknowns;
  const digest = await caseDigest(
    payload.snapshot.provenance,
    payload.snapshot.listingId,
    findings.map((finding) => ({ sourceName: finding.source.name, digest: finding.digest }))
  );
  const section = makeElement("section", "live-result case-board");
  section.setAttribute("aria-label", "Live analysis result");

  const head = makeElement("header", "live-result__head");
  head.append(
    makeElement("p", "live-result__id", "ARCHIVE RECORD · LIVE ANALYSIS RESULT"),
    renderDocket([
      filingStamp(),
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
  keyBase += allFindings.length + 1;

  const issues = renderVocabularyIssues(payload);
  section.append(
    head,
    renderScopeBand(
      known,
      unknowns,
      payload.snapshot.listingId,
      digest,
      retrieval === undefined ? undefined : `${findings.length} + 1 U · Silence is not evidence.`
    ),
    analysis,
    ...(issues === undefined ? [] : [issues]),
    ...(retrieval === undefined ? [] : [renderRetrievalUnknown(retrieval)]),
    renderChainOfCustody(
      findings.length + (retrieval === undefined ? 0 : 1),
      unknowns + (retrieval === undefined ? 0 : 1)
    )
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
  if (state === "idle") return "RESERVED";
  return "UNKNOWN";
}

function setStatus(host: HTMLElement, state: StatusState, text?: string): void {
  host.dataset.state = state;
  const iconHost = host.querySelector<HTMLElement>(".status-line__icon");
  const textHost = host.querySelector<HTMLElement>(".status-line__text");
  if (iconHost) iconHost.replaceChildren(statusIcon(statusKey(state)));
  if (textHost && text !== undefined) textHost.textContent = text;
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
  liveLabel.setAttribute("data-inflight-text", "");
  offlineLabel.setAttribute("data-inflight-text", "");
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

  const form = makeElement("form", "url-form");
  form.noValidate = true;
  const intro = makeElement(
    "p",
    "deck__intro",
    "Supply a listing source URL and we retrieve the page server-side, file what was actually returned and report what the page leaves out. Blocked or empty retrievals are filed as UNKNOWN, never inferred. Raw paste is a fallback behind 'or paste raw text'. No account, no key, no verdict."
  );

  const urlLabel = makeElement("label", "url-form__label");
  urlLabel.htmlFor = "listing-source-url";
  urlLabel.append(icon("source-url", 16), document.createTextNode(" LISTING SOURCE URL"));

  const urlInput = makeElement("input", "url-form__input");
  urlInput.id = "listing-source-url";
  urlInput.type = "url";
  urlInput.inputMode = "url";
  urlInput.autocomplete = "off";
  urlInput.placeholder = "https://example.test/listing/1234567890";
  urlInput.setAttribute("aria-describedby", "url-helper url-error");

  const helper = makeElement(
    "p",
    "url-form__helper",
    "We retrieve the page server-side from allowlisted hosts and file the bytes actually returned. A blocked or empty retrieval is filed as UNKNOWN — nothing is inferred."
  );
  helper.id = "url-helper";

  const urlError = makeElement("p", "url-form__error", "SUPPLY A VALID LISTING SOURCE URL");
  urlError.id = "url-error";
  urlError.hidden = true;

  const fetchSubmit = makeElement("button", "url-form__submit");
  fetchSubmit.append(icon("analyze", 24, 2), document.createTextNode(" FETCH & ANALYZE"));
  fetchSubmit.type = "submit";

  const divider = makeElement("hr", "url-form__divider");

  const disclosure = makeElement("details", "paste-disclosure");
  const summary = makeElement("summary", "paste-disclosure__summary");
  summary.append(icon("caret", 16), document.createTextNode(" or paste raw text"));
  const pasteBody = makeElement("div", "paste-disclosure__body");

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

  const pasteSubmit = makeElement("button", "paste-form__submit");
  pasteSubmit.append(icon("analyze", 24, 2), document.createTextNode(" ANALYZE PASTED TEXT"));
  pasteSubmit.type = "button";

  pasteBody.append(inputLabel, input, counter, sourceLabel, sourceInput, pasteSubmit);
  disclosure.append(summary, pasteBody);
  form.append(urlLabel, urlInput, helper, urlError, fetchSubmit, divider, disclosure);

  const status = makeElement("p", "status-line");
  const statusIconHost = makeElement("span", "status-line__icon");
  const statusText = makeElement(
    "span",
    "status-line__text",
    "READY · NO RETRIEVAL REQUESTED · FOUR SIGNALS STAND BY"
  );
  statusIconHost.append(statusIcon("RESERVED"));
  status.append(statusIconHost, statusText);
  status.id = "paste-status";
  status.dataset.state = "idle";
  status.setAttribute("aria-live", "polite");
  status.setAttribute("data-inflight-scope", "");
  status.setAttribute("data-inflight-mount", "");
  statusText.setAttribute("data-inflight-text", "");
  statusIconHost.setAttribute("data-inflight-glyph", "");

  const results = makeElement("div", "deck__results");

  function isBusy(): boolean {
    return fetchSubmit.disabled || pasteSubmit.disabled;
  }

  function setBusy(busy: boolean): void {
    fetchSubmit.disabled = busy;
    pasteSubmit.disabled = busy;
    urlInput.setAttribute("aria-disabled", String(busy));
    sourceInput.setAttribute("aria-disabled", String(busy));
    input.setAttribute("aria-disabled", String(busy));
    summary.setAttribute("aria-disabled", String(busy));
    disclosure.dataset.busy = String(busy);
  }

  form.addEventListener("submit", (event: SubmitEvent) => {
    event.preventDefault();
    void runUrlAnalysis();
  });

  pasteSubmit.addEventListener("click", () => {
    void runPasteAnalysis();
  });

  sourceInput.addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void runPasteAnalysis();
    }
  });

  urlInput.addEventListener("input", () => {
    urlError.hidden = true;
    urlInput.removeAttribute("aria-invalid");
  });

  async function runUrlAnalysis(): Promise<void> {
    if (isBusy()) return;
    const rawUrl = urlInput.value.trim();
    if (!looksLikeListingUrl(rawUrl)) {
      urlError.hidden = false;
      urlInput.setAttribute("aria-invalid", "true");
      urlInput.focus();
      return;
    }
    urlError.hidden = true;
    urlInput.removeAttribute("aria-invalid");
    setBusy(true);
    results.replaceChildren();
    status.dataset.state = "fetching";
    let result: HTMLElement | undefined;
    let errorBox: HTMLElement | undefined;
    let finalState: StatusState = "error";
    await runInFlight(status, "FETCH", async () => {
      try {
        const response = await fetch(ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sourceUrl: rawUrl }),
        });
        if (!response.ok) throw new Error(await errorDetail(response));
        const payload = (await response.json()) as AnalyzeResponse;
        const retrieval = retrievalReceiptOf(payload, rawUrl);
        if (retrieval !== undefined) {
          result = await renderLiveResult(payload, rawUrl, retrieval);
          if (retrieval.kind === "empty") {
            finalState = "empty";
            return { status: EMPTY_TEXT, glyph: "UNKNOWN" };
          }
          finalState = "blocked";
          return { status: BLOCKED_TEXT, glyph: "UNKNOWN" };
        }
        result = await renderLiveResult(payload, rawUrl);
        finalState = "ready";
        return { status: READY_TEXT, glyph: "OK" };
      } catch (error) {
        const detail = error instanceof Error ? error.message : "The request failed before any adapter was called.";
        errorBox = renderError(ERROR_TEXT, detail);
        finalState = "error";
        return { status: ERROR_TEXT, glyph: "ERROR" };
      }
    });
    results.replaceChildren(...(result ? [result] : errorBox ? [errorBox] : []));
    status.dataset.state = finalState;
    setBusy(false);
  }

  async function runPasteAnalysis(): Promise<void> {
    if (isBusy()) return;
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
    setBusy(true);
    results.replaceChildren();
    status.dataset.state = "loading";
    let result: HTMLElement | undefined;
    let errorBox: HTMLElement | undefined;
    await runInFlight(status, "ANALYZE", async () => {
      try {
        const response = await fetch(ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rawText, ...(label.length > 0 ? { sourceLabel: label } : {}) }),
        });
        if (!response.ok) throw new Error(await errorDetail(response));
        const payload = (await response.json()) as AnalyzeResponse;
        result = await renderLiveResult(payload, label.length > 0 ? label : "PASTED LISTING TEXT");
        return { status: READY_TEXT, glyph: "OK" };
      } catch (error) {
        const detail = error instanceof Error ? error.message : "The request failed before any adapter was called.";
        errorBox = renderError(ERROR_TEXT, detail);
        return { status: ERROR_TEXT, glyph: "ERROR" };
      }
    });
    results.replaceChildren(...(result ? [result] : errorBox ? [errorBox] : []));
    setStatus(status, result ? "ready" : "error");
    setBusy(false);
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
    const original = live ? "LIVE API" : "OFFLINE FIXTURES";
    void runInFlight(button, live ? "SWITCH_TO_LIVE" : "SWITCH_TO_OFFLINE", async () => ({ status: original }));
  }

  liveButton.addEventListener("click", () => switchMode("live"));
  offlineButton.addEventListener("click", () => switchMode("offline"));

  const intake = makeElement("div", "intake-grid");
  intake.append(form, renderIntakeMemo());
  livePane.append(intro, intake, status, results);
  root.append(modeSwitch, livePane, offlinePane);
  setMode("live");
  return root;
}
