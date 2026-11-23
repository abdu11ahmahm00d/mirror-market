import "./case-board.css";
import { makeElement } from "./dom";

export function shortDigest(digest: string): string {
  if (digest.trim().length === 0) return "— (no source bytes)";
  return `${digest.slice(0, 4)}…${digest.slice(-2)}`;
}

export function renderFileTab(title: string): HTMLButtonElement {
  const tab = makeElement("button", "file-tab", `CASE 01 — ${title}`);
  tab.type = "button";
  return tab;
}

export function renderDocket(parts: readonly string[]): HTMLParagraphElement {
  return makeElement("p", "docket", parts.join(" · "));
}

export function renderScopeBand(unknownCount: number): HTMLElement {
  const band = makeElement("div", "scope-band");
  band.setAttribute("role", "note");
  band.append(
    makeElement("span", "scope-band__label", "NO KNOWN FLAGS"),
    makeElement("span", "scope-band__scope", "within the four signals run"),
    makeElement("span", "scope-band__denial", "NOT A VERDICT · NOT A GUARANTEE"),
    makeElement(
      "span",
      "scope-band__count",
      `${unknownCount} UNKNOWN retained on file · silence is not evidence.`
    )
  );
  return band;
}

export function renderIntakeMemo(): HTMLElement {
  const memo = makeElement("aside", "case-memo case-memo--intake");
  memo.setAttribute("role", "note");
  memo.append(makeElement("p", "case-memo__head", "WHAT GETS FILED"));
  const list = makeElement("ol", "case-memo__list");
  const rows: readonly (readonly [string, string])[] = [
    ["01", "EXHIBITS 01–04 — photo-reuse, seller account age, pressure language and the hook-generated photo-scope signal."],
    ["02", "ADAPTER TRACE — hf-extraction, wayback-cdx, marketplace-ask and ebay-browse (reserved). Each status is reported verbatim."],
    ["03", "GHOST DOM LIGHTBOX — hidden and rewritten listing facts shown in place, each with a source and a digest."],
    ["04", "PRICE PAST + HANDOFF — an archived retail trail stamped ARCHIVED — NOT CURRENT, and questions to ask the seller."],
  ];
  for (const [number, text] of rows) {
    const item = makeElement("li", "case-memo__item");
    item.append(makeElement("span", "case-memo__num", number), document.createTextNode(` ${text}`));
    list.append(item);
  }
  memo.append(list);
  return memo;
}

export function renderCaseMemo(): HTMLElement {
  const memo = makeElement("aside", "case-memo");
  memo.setAttribute("role", "note");
  memo.append(
    makeElement("p", "case-memo__head", "CASE MEMO"),
    makeElement(
      "p",
      "case-memo__text",
      "We file what we could check, and what we could not. An empty record is no proof of anything."
    ),
    makeElement(
      "p",
      "case-memo__text",
      "No known flags is a description of the signals run — not a verdict, not a guarantee. An UNKNOWN entry stays on the board in source order, with its source above the claim and its digest below."
    ),
    makeElement("p", "case-memo__text", "Silence is not evidence.")
  );
  return memo;
}

export function renderPinnedPhoto(
  claim: string | undefined,
  source: string | undefined,
  digest: string
): HTMLElement {
  const figure = makeElement("figure", "case-photo");
  const frame = makeElement("div", "case-photo__frame");
  frame.setAttribute("aria-hidden", "true");
  if (claim) {
    frame.append(
      makeElement("span", "case-photo__subject", "◉ CANON EOS R6"),
      makeElement("span", "case-photo__quote", '"like new"'),
      makeElement("span", "case-photo__mark", "EXHIBIT PHOTO · SYNTHETIC FIXTURE")
    );
  } else {
    frame.append(makeElement("span", "case-photo__missing", "PHOTO NOT AVAILABLE · UNKNOWN"));
  }
  figure.append(
    frame,
    makeElement(
      "figcaption",
      "case-photo__caption",
      claim ? `CAPTION · ${claim}.` : "CAPTION · no photo filed for this case."
    ),
    makeElement(
      "p",
      "case-photo__source",
      source
        ? `SOURCE · ${source} · sha256:${shortDigest(digest)}`
        : "SOURCE · — (no source bytes)"
    )
  );
  return figure;
}

export function renderRedString(): HTMLElement {
  const wrap = makeElement("div", "case-string");
  wrap.setAttribute("aria-hidden", "true");
  wrap.innerHTML =
    '<svg viewBox="0 0 240 80" preserveAspectRatio="none" focusable="false"><path d="M8 8 C 72 72, 168 8, 232 72" /></svg>';
  wrap.append(makeElement("span", "case-string__pin case-string__pin--left", ""));
  wrap.append(makeElement("span", "case-string__pin case-string__pin--right", ""));
  return wrap;
}

export function renderChainOfCustody(exhibits: number, unknowns: number): HTMLElement {
  const footer = makeElement("footer", "chain-footer");
  footer.append(
    makeElement(
      "p",
      "",
      `CHAIN OF CUSTODY · ${exhibits} exhibits · ${unknowns} unknown · every source filed above its claim · every digest filed below`
    ),
    makeElement(
      "p",
      "",
      "ANALYSIS LOCAL · 2026-11-23 · no account required · no verdict issued · NOT A GUARANTEE"
    )
  );
  return footer;
}
