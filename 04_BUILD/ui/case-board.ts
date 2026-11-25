import "./case-board.css";
import { filingStamp, shortDigest } from "./case-record";
import { makeElement } from "./dom";
import { icon } from "./icons";

export function renderFileChip(): HTMLElement {
  const chip = makeElement("span", "file-chip");
  chip.append(
    icon("chip"),
    document.createTextNode("ARCHIVE RECORD "),
    makeElement("b", "", "/"),
    document.createTextNode(" OPEN STATUS")
  );
  return chip;
}

export function renderFileTab(title: string): HTMLButtonElement {
  const tab = makeElement("button", "file-tab", `CASE 01 — ${title}`);
  tab.type = "button";
  return tab;
}

export function renderDocket(parts: readonly string[]): HTMLParagraphElement {
  return makeElement("p", "docket", parts.join(" · "));
}

export interface RetrievalReceipt {
  readonly url: string;
  readonly reason: string;
  readonly kind: "blocked" | "empty";
}

export function renderRetrievalUnknown(receipt: RetrievalReceipt): HTMLElement {
  const heading = receipt.kind === "empty" ? "UNKNOWN · NO CONTENT RETURNED" : "UNKNOWN · RETRIEVAL BLOCKED";
  const means =
    receipt.kind === "empty"
      ? "The listing source page was reached, but no listing content came back. We file that absence as an exhibit instead of inferring a claim from it."
      : "The listing source page could not be retrieved, so no page bytes were filed. Nothing about the item or the seller is inferred from that absence.";
  const checked =
    "The server requested the listing source URL and retained only the bytes actually returned. No source bytes were available, so no digest can be issued for this exhibit.";

  const article = makeElement("article", "retrieval-unknown");
  article.setAttribute("role", "status");
  article.setAttribute("aria-label", "Unknown: listing source retrieval. Silence is not evidence.");

  const head = makeElement("div", "retrieval-unknown__head");
  const glyph = makeElement("span", "retrieval-unknown__glyph");
  glyph.append(icon("unknown", 24));
  head.append(
    glyph,
    makeElement("h3", "retrieval-unknown__title", heading),
    makeElement("span", "retrieval-unknown__count", "4 + 1 U · FIRST-CLASS EXHIBIT")
  );

  const copy = makeElement("div", "retrieval-unknown__copy");
  copy.append(
    makeElement("p", "retrieval-unknown__micro", `WHAT THIS MEANS · ${means}`),
    makeElement("p", "retrieval-unknown__micro retrieval-unknown__micro--soft", `HOW WE CHECKED · ${checked}`),
    makeElement("p", "retrieval-unknown__fixed", "Silence is not evidence.")
  );

  const meta = makeElement("dl", "retrieval-unknown__meta");
  const rows: readonly (readonly [string, string])[] = [
    ["SOURCE", `listing source URL · ${receipt.url}`],
    ["METHOD", "server-side retrieval"],
    ["FILED", filingStamp()],
    ["REASON", receipt.reason],
    ["DIGEST", "sha256: — (no source bytes)"],
  ];
  for (const [label, value] of rows) {
    const row = makeElement("div", "retrieval-unknown__row");
    row.append(
      makeElement("dt", "retrieval-unknown__label", label),
      makeElement("dd", "retrieval-unknown__value", value)
    );
    meta.append(row);
  }

  article.append(head, copy, meta, makeElement("p", "retrieval-unknown__denial", "NOT A VERDICT · NOT A GUARANTEE"));
  return article;
}

export function renderScopeBand(
  knownCount: number,
  unknownCount: number,
  listingId = "CASE RECORD",
  digest = "",
  countLabel?: string
): HTMLElement {
  const band = makeElement("div", "scope-band");
  band.setAttribute("role", "note");
  band.setAttribute("aria-label", "Scope of the analysis");

  const stamp = makeElement("span", "verdict-stamp", "NOT A VERDICT");
  stamp.setAttribute("aria-hidden", "true");

  const headline =
    knownCount === 0
      ? "NO KNOWN FLAGS"
      : knownCount === 1
        ? "1 KNOWN OBSERVATION"
        : `${knownCount} KNOWN OBSERVATIONS`;
  const body = makeElement("div", "scope-band__body");
  const lead = makeElement("p", "scope-band__lead");
  lead.append(
    document.createTextNode(`${headline} `),
    makeElement("span", "scope-band__scope", "within the four signals run")
  );
  body.append(
    lead,
    makeElement("p", "scope-band__denial", "NOT A VERDICT · NOT A GUARANTEE"),
    makeElement(
      "p",
      "scope-band__count",
      countLabel ?? `${unknownCount} UNKNOWN retained on file · Silence is not evidence.`
    )
  );

  const docket = makeElement(
    "p",
    "scope-band__docket",
    `CASE 01 · ${listingId.toUpperCase()} · ${filingStamp()} · sha256:${shortDigest(digest)} · SOURCE ORDER PRESERVED`
  );

  band.append(stamp, body, docket);
  return band;
}

export function renderIntakeMemo(): HTMLElement {
  const memo = makeElement("aside", "case-memo case-memo--intake");
  memo.setAttribute("role", "note");
  const intakeHead = makeElement("p", "case-memo__head");
  intakeHead.append(icon("memo"), document.createTextNode(" WHAT GETS FILED"));
  memo.append(intakeHead);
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
  const memoHead = makeElement("p", "case-memo__head");
  memoHead.append(icon("memo"), document.createTextNode(" CASE MEMO"));
  memo.append(
    memoHead,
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

export function renderChainOfCustody(exhibits: number, unknowns: number): HTMLElement {
  const footer = makeElement("footer", "chain-footer");
  const chainLine = makeElement("p", "");
  chainLine.append(
    icon("brand"),
    document.createTextNode(
      ` CHAIN OF CUSTODY · ${exhibits} exhibits · ${unknowns} unknown · every source filed above its claim · every digest filed below`
    )
  );
  footer.append(
    chainLine,
    makeElement(
      "p",
      "",
      `${filingStamp("analysis")} · no account required · no verdict issued · NOT A GUARANTEE`
    )
  );
  return footer;
}
