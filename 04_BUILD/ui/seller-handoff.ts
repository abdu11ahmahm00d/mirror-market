import "./seller-handoff.css";
import { KnowledgeState, sha256Digest, type Finding } from "../contracts/evidence";
import { makeElement } from "./dom";

const PAGE_SIZE = 6;
const SILENCE = "Silence is not evidence.";
const READY_STATUS = "READY · SELF-CONTAINED · NO NETWORK NEEDED";

export interface HandoffQuestion {
  readonly number: string;
  readonly prompt: string;
  readonly why: string;
  readonly source: string;
  readonly digest: string;
  readonly knowledge: KnowledgeState;
}

function topicOf(claim: string): string {
  return claim.replace(/[.!?]+\s*$/, "").trim();
}

function questionFor(finding: Finding): string {
  const claim = finding.claim.toLowerCase();
  if (finding.knowledge === KnowledgeState.Unknown) {
    return `Can you provide the information needed to check this point: ${topicOf(finding.claim)}?`;
  }
  if (finding.knowledge === KnowledgeState.Contradictory) {
    return "Can you reconcile the conflicting evidence recorded for this listing?";
  }
  if (claim.includes("reused across distinct listings")) {
    return "Can you explain why the same image appears on more than one distinct listing, and show it is the item you are selling?";
  }
  if (claim.includes("no photo reuse found")) {
    return "Can you confirm the photos in this listing are your own and unique to this item?";
  }
  return `Can you address this ${finding.source.name} observation: ${topicOf(finding.claim)}?`;
}

export function buildQuestions(findings: readonly Finding[]): HandoffQuestion[] {
  return findings.map((finding, index) => ({
    number: String(index + 1).padStart(2, "0"),
    prompt: questionFor(finding),
    why: finding.claim,
    source: finding.source.name,
    digest: finding.digest,
    knowledge: finding.knowledge,
  }));
}

function digestText(question: HandoffQuestion): string {
  return question.digest.trim().length > 0 ? `sha256:${question.digest}` : "sha256: — (no source bytes)";
}

function sourceLine(question: HandoffQuestion): string {
  return `SOURCE · ${question.source}  ${digestText(question)}`;
}

function questionBlock(question: HandoffQuestion): HTMLElement {
  const block = makeElement("li", "handoff-question");
  const prompt = makeElement("p", "handoff-question__prompt");
  prompt.append(
    makeElement("span", "handoff-question__num", question.number),
    document.createTextNode(` ${question.prompt}`)
  );
  block.append(
    prompt,
    makeElement("p", "handoff-question__why", `WHY · ${question.why}`),
    makeElement("p", "handoff-question__source", sourceLine(question))
  );
  return block;
}

function unknownBlock(questions: readonly HandoffQuestion[]): HTMLElement | null {
  const unknowns = questions.filter((question) => question.knowledge === KnowledgeState.Unknown);
  if (unknowns.length === 0) return null;
  const box = makeElement("div", "handoff-card__unknown");
  for (const question of unknowns) {
    const line = makeElement("p", "handoff-card__unknown-line");
    const glyph = makeElement("span", "handoff-card__unknown-glyph", "△");
    glyph.setAttribute("aria-hidden", "true");
    line.append(glyph, document.createTextNode(` UNKNOWN · ${topicOf(question.why)}. ${SILENCE}`));
    box.append(
      line,
      makeElement("p", "handoff-card__unknown-ask", question.prompt),
      makeElement("p", "handoff-card__unknown-source", sourceLine(question))
    );
  }
  return box;
}

function cardPage(
  questions: readonly HandoffQuestion[],
  total: number,
  pageIndex: number,
  pageCount: number,
  fixtureLabel: string
): HTMLElement {
  const card = makeElement("article", "handoff-card");
  const head = makeElement("header", "handoff-card__head");
  head.append(
    makeElement("span", "handoff-card__head-id", "MIRROR MARKET · SELLER HANDOFF"),
    makeElement("span", "handoff-card__head-fixture", fixtureLabel)
  );

  const list = makeElement("ol", "handoff-questions");
  if (questions.length === 0) {
    list.append(
      makeElement("li", "handoff-question handoff-question--empty", "NO QUESTIONS DERIVED — NO RECEIPTS IN SCOPE.")
    );
  } else {
    for (const question of questions) list.append(questionBlock(question));
  }

  const footer = makeElement("footer", "handoff-card__footer");
  const bundle = makeElement("p", "handoff-card__footer-line");
  bundle.append(
    document.createTextNode("sha256:"),
    makeElement("span", "handoff-card__bundle-digest", "—"),
    document.createTextNode(" · sources labelled · archived data marked ARCHIVED")
  );
  footer.append(
    makeElement("p", "handoff-card__footer-line", "NO VERDICT. Questions only."),
    bundle
  );
  if (pageCount > 1) {
    footer.append(makeElement("p", "handoff-card__page-label", `PAGE ${pageIndex + 1} / ${pageCount}`));
  }

  card.append(
    head,
    makeElement("hr", "handoff-card__head-rule"),
    makeElement("p", "handoff-card__section-label", `${total} QUESTION${total === 1 ? "" : "S"} BEFORE YOU COMMIT`),
    list
  );
  const unknown = unknownBlock(questions);
  if (unknown) card.append(unknown);
  card.append(footer);
  return card;
}

const EXPORT_STYLE = `*{box-sizing:border-box}
:root{--paper:oklch(0.98 0.005 90);--ink:oklch(0.22 0.015 250);--ink-soft:oklch(0.45 0.012 250);--rule:oklch(0.82 0.01 90);--rule-strong:oklch(0.60 0.012 90);--unknown:oklch(0.46 0.13 70);--font-sans:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',sans-serif;--font-mono:ui-monospace,'SFMono-Regular','Cascadia Mono','Cascadia Code',Consolas,'Liberation Mono',monospace;--measure:68ch}
body{margin:0;background:var(--paper);color:var(--ink);font-family:var(--font-sans);font-size:16px;line-height:1.5}
.export-sheet{width:100%;max-width:720px;margin:0 auto;padding:32px}
.handoff-card{position:relative;display:flex;flex-direction:column;width:100%;aspect-ratio:3/4;min-height:960px;margin-bottom:32px;padding:32px;background:var(--paper);border:1px solid var(--rule-strong)}
.handoff-card__head{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:16px;font-family:var(--font-mono);font-size:13px;font-weight:500;letter-spacing:0.02em}
.handoff-card__head-fixture{color:var(--ink-soft)}
.handoff-card__head-rule{margin:12px 0 24px;border:0;border-top:1px solid var(--rule-strong)}
.handoff-card__section-label{margin:0 0 24px;font-family:var(--font-mono);font-size:13px;font-weight:500;color:var(--ink-soft);letter-spacing:0.08em}
.handoff-questions{margin:0;padding:0;list-style:none}
.handoff-question{padding-bottom:24px;margin-bottom:24px;border-bottom:1px solid var(--rule);break-inside:avoid}
.handoff-question__prompt{max-width:var(--measure);margin:0 0 8px;font-size:16px;font-weight:600;line-height:1.5}
.handoff-question__num{margin-right:12px;font-family:var(--font-mono);font-weight:600}
.handoff-question__why,.handoff-question__source{margin:0;font-family:var(--font-mono);font-size:13px;line-height:1.4;letter-spacing:0.02em}
.handoff-question__why{color:var(--ink-soft)}
.handoff-question__source{overflow-wrap:anywhere}
.handoff-card__unknown{padding:16px;margin-bottom:24px;border:1px dashed var(--unknown);break-inside:avoid}
.handoff-card__unknown-line{margin:0;font-size:16px}
.handoff-card__unknown-glyph{margin-right:8px;color:var(--unknown);font-size:18px}
.handoff-card__unknown-ask{max-width:var(--measure);margin:8px 0 0;font-size:16px;font-weight:600}
.handoff-card__unknown-source{margin:8px 0 0;font-family:var(--font-mono);font-size:13px;color:var(--ink-soft);overflow-wrap:anywhere}
.handoff-card__footer{margin-top:auto;padding-top:12px;border-top:1px solid var(--rule)}
.handoff-card__footer-line{margin:0;font-family:var(--font-mono);font-size:13px;color:var(--ink-soft)}
.handoff-card__page-label{margin:4px 0 0;font-family:var(--font-mono);font-size:13px;letter-spacing:0.08em}
@media print{body{background:#fff}.export-sheet{padding:0}.handoff-card{box-shadow:none;page-break-after:always}}
@media (max-width:767px){.export-sheet{padding:16px}.handoff-card{min-height:0;padding:16px;aspect-ratio:auto}}
`;

function standaloneHtml(cards: readonly HTMLElement[], fixtureLabel: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Mirror Market — ${fixtureLabel} — seller handoff</title>
<style>${EXPORT_STYLE}</style>
</head>
<body>
<main class="export-sheet">
${cards.map((card) => card.outerHTML).join("\n")}
</main>
</body>
</html>`;
}

export function renderHandoffCard(findings: readonly Finding[], fixtureIndex: number): HTMLElement {
  const questions = buildQuestions(findings);
  const fixtureLabel = `FIXTURE ${String(fixtureIndex + 1).padStart(2, "0")} / SYNTHETIC`;
  const grouped: HandoffQuestion[][] = [];
  for (let index = 0; index < questions.length; index += PAGE_SIZE) {
    grouped.push(questions.slice(index, index + PAGE_SIZE));
  }
  if (grouped.length === 0) grouped.push([]);

  const section = makeElement("section", "seller-handoff");
  section.dataset.state = "generating";

  const title = makeElement("h2", "seller-handoff__title", "WHAT TO ASK THE SELLER");
  const preview = makeElement("div", "seller-handoff__preview");
  preview.setAttribute("role", "img");
  preview.setAttribute(
    "aria-label",
    `Seller handoff card with ${questions.length} question${questions.length === 1 ? "" : "s"} and their receipts.`
  );
  preview.setAttribute("aria-busy", "true");
  const preparing = makeElement("p", "seller-handoff__preparing", "PREPARING…");
  const progress = makeElement("div", "seller-handoff__progress");
  preview.append(preparing, progress);

  const cards = grouped.map((group, index) =>
    cardPage(group, questions.length, index, grouped.length, fixtureLabel)
  );
  preview.append(...cards);

  const actions = makeElement("div", "seller-handoff__actions");
  const download = makeElement("button", "handoff-button handoff-button--primary", "DOWNLOAD CARD");
  download.type = "button";
  download.disabled = true;
  download.setAttribute("aria-label", "Download seller handoff card");
  const copy = makeElement("button", "handoff-button", "COPY QUESTIONS");
  copy.type = "button";
  const print = makeElement("button", "handoff-button", "PRINT");
  print.type = "button";
  const retry = makeElement("button", "handoff-button handoff-button--retry", "RETRY");
  retry.type = "button";
  actions.append(download, copy, print, retry);

  const status = makeElement("p", "seller-handoff__status", "PREPARING…");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  section.append(title, preview, actions, status);

  const finalize = async (): Promise<void> => {
    try {
      const source = questions
        .map((question) => `${question.number}|${question.prompt}|${question.why}|${question.source}|${question.digest}`)
        .join("\n");
      const digest = await sha256Digest(source);
      for (const card of cards) {
        for (const node of card.querySelectorAll<HTMLElement>(".handoff-card__bundle-digest")) {
          node.textContent = digest;
        }
      }
      section.dataset.state = "ready";
      preview.removeAttribute("aria-busy");
      preparing.remove();
      progress.remove();
      download.disabled = false;
      status.textContent = READY_STATUS;
    } catch {
      section.dataset.state = "error";
      status.textContent = "CARD COULD NOT BE GENERATED. RETRY.";
    }
  };

  retry.addEventListener("click", () => {
    void finalize();
  });

  download.addEventListener("click", () => {
    const html = standaloneHtml(cards, fixtureLabel);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = makeElement("a", "");
    anchor.href = url;
    anchor.download = `mirror-market-fixture-${String(fixtureIndex + 1).padStart(2, "0")}-handoff.html`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  copy.addEventListener("click", () => {
    const text = questions
      .map((question) => `${question.number}  ${question.prompt}\nWHY · ${question.why}\nSOURCE · ${question.source}  ${digestText(question)}`)
      .join("\n\n");
    if (navigator.clipboard) void navigator.clipboard.writeText(text).catch(() => undefined);
    status.textContent = "QUESTIONS COPIED";
    window.setTimeout(() => {
      if (section.dataset.state === "ready") status.textContent = READY_STATUS;
    }, 250);
  });

  print.addEventListener("click", () => {
    const target = cards[0];
    if (!target) return;
    target.classList.add("handoff-card--print-target");
    window.print();
    window.setTimeout(() => target.classList.remove("handoff-card--print-target"), 0);
  });

  void finalize();
  return section;
}
