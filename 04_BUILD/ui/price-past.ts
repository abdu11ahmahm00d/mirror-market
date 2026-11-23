import "./price-past.css";
import { ConfidenceLevel, KnowledgeState, type Finding } from "../contracts/evidence";
import { renderChainOfCustody } from "./case-board";
import { makeElement } from "./dom";
import { renderFindingCard } from "./finding-card";
import { icon } from "./icons";
import { isArchived, PRICE_PAST_FIXTURE, type ArchivedSnapshot, type TimelinePoint } from "./price-history";

const ARCHIVED_LABEL = "ARCHIVED — NOT CURRENT";

let instance = 0;

function shortDigest(digest: string): string {
  return `${digest.slice(0, 4)}…${digest.slice(-2)}`;
}

function money(amount: number): string {
  return `$${amount.toLocaleString("en-US")}`;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function findingFor(archived: readonly ArchivedSnapshot[], fixture: typeof PRICE_PAST_FIXTURE): Finding {
  let claim: string;
  if (archived.length === 0) {
    claim = "NO ARCHIVED SNAPSHOT FOUND. SILENCE IS NOT EVIDENCE.";
  } else if (archived.length === 1) {
    claim = "ONLY ONE ARCHIVED SNAPSHOT — INSUFFICIENT FOR A TREND.";
  } else {
    const reference = median(archived.map((point) => point.priceUsd));
    const exceeds = fixture.askUsd >= reference;
    const factor = exceeds ? fixture.askUsd / reference : reference / fixture.askUsd;
    const relation = exceeds ? "EXCEEDS" : "IS BELOW";
    claim = `ASK ${relation} ARCHIVED RETAIL MEDIAN BY ${factor.toFixed(1)}× ACROSS ${archived.length} SNAPSHOTS.`;
  }
  return {
    claim,
    source: {
      name: fixture.source,
      snapshot: `${archived[0]?.date ?? "—"} → ${archived[archived.length - 1]?.date ?? "—"}`,
    },
    digest: fixture.findingDigest,
    confidence: {
      level: ConfidenceLevel.Direct,
      basis: "archived retail snapshots plus listing ask; fixture data, archived only",
    },
    knowledge: KnowledgeState.Known,
  };
}

function wellLine(className: string, text: string): HTMLSpanElement {
  const line = makeElement("span", className, text);
  return line;
}

function renderArchivedPoint(point: ArchivedSnapshot, prefix: string, index: number): HTMLLIElement {
  const item = makeElement("li", "price-past__point");
  const wellId = `${prefix}-well-${String(index).padStart(2, "0")}`;
  const button = makeElement("button", "price-past__dot");
  button.type = "button";
  button.setAttribute("aria-label", `${point.date}: ${money(point.priceUsd)}. Source: ${point.source}. SHA-256 ${shortDigest(point.digest)}. ${ARCHIVED_LABEL}.`);
  button.setAttribute("aria-describedby", wellId);
  const glyph = makeElement("span", "price-past__glyph");
  glyph.setAttribute("aria-hidden", "true");
  button.append(glyph);

  const date = makeElement("span", "price-past__date", point.date);
  const price = makeElement("span", "price-past__price", money(point.priceUsd));
  const archived = makeElement("span", "price-past__archived", `[${ARCHIVED_LABEL}]`);

  const well = makeElement("span", "price-past__well");
  well.id = wellId;
  well.setAttribute("role", "tooltip");
  well.append(
    wellLine("price-past__well-source", `SOURCE · ${point.source}`),
    wellLine("price-past__well-captured", `CAPTURED · ${point.date} · ARCHIVED`),
    wellLine("price-past__well-digest", `sha256:${shortDigest(point.digest)}`),
    wellLine("price-past__well-archived", ARCHIVED_LABEL),
    wellLine("price-past__well-fid", `FIXTURE · ${PRICE_PAST_FIXTURE.provenance}`)
  );

  item.append(button, date, price, archived, well);
  return item;
}

function renderUnknownPoint(point: TimelinePoint, prefix: string, index: number): HTMLLIElement {
  const item = makeElement("li", "price-past__point price-past__point--unknown");
  const wellId = `${prefix}-well-${String(index).padStart(2, "0")}`;
  const button = makeElement("button", "price-past__dot");
  button.type = "button";
  button.setAttribute("aria-label", `${point.date}: no archived snapshot. UNKNOWN. Silence is not evidence.`);
  button.setAttribute("aria-describedby", wellId);
  const glyph = makeElement("span", "price-past__glyph");
  glyph.setAttribute("aria-hidden", "true");
  button.append(glyph);

  const date = makeElement("span", "price-past__date", point.date);
  const price = makeElement("span", "price-past__price", "—");
  const archived = makeElement("span", "price-past__archived", `[${ARCHIVED_LABEL}]`);

  const well = makeElement("span", "price-past__well");
  well.id = wellId;
  well.setAttribute("role", "tooltip");
  well.append(
    wellLine("price-past__well-unknown", "NO ARCHIVED SNAPSHOT · UNKNOWN"),
    wellLine("price-past__well-note", "Silence is not evidence."),
    wellLine("price-past__well-fid", `FIXTURE · ${PRICE_PAST_FIXTURE.provenance}`)
  );

  item.append(button, date, price, archived, well);
  return item;
}

function wireSelection(root: HTMLElement): void {
  root.addEventListener("click", (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest(".price-past__dot");
    if (!(button instanceof HTMLElement)) return;
    const item = button.closest(".price-past__point");
    if (!(item instanceof HTMLElement)) return;
    const alreadySelected = item.dataset.selected === "true";
    for (const point of root.querySelectorAll<HTMLElement>(".price-past__point")) {
      point.dataset.selected = "false";
    }
    item.dataset.selected = alreadySelected ? "false" : "true";
  });
  root.addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    for (const point of root.querySelectorAll<HTMLElement>(".price-past__point")) {
      point.dataset.selected = "false";
    }
  });
}

export function renderPricePast(): HTMLElement {
  instance += 1;
  const prefix = `price-past-${instance}`;
  const fixture = PRICE_PAST_FIXTURE;
  const archived = fixture.points.filter(isArchived);
  const section = makeElement("section", "price-past");
  section.setAttribute("aria-labelledby", `${prefix}-stamp`);

  const stamp = makeElement("h2", "price-past__stamp");
  stamp.id = `${prefix}-stamp`;
  const stampGlyph = makeElement("span", "price-past__stamp-glyph");
  stampGlyph.append(icon("price-past", 24));
  stamp.append(stampGlyph, document.createTextNode(` ${ARCHIVED_LABEL}`));

  const scope = makeElement(
    "p",
    "price-past__scope",
    "Wayback retail snapshots captured on the dates below. Each point is a historical record with its own source and SHA-256 digest. This is not a current market price, not a sold price, and not an appraisal. The current ask is shown separately and labelled ASK (LISTED)."
  );

  const archivedCount = fixture.points.filter(isArchived).length;
  const unknownCount = fixture.points.length - archivedCount;
  const head = makeElement("div", "price-past__head");
  head.append(
    makeElement(
      "span",
      "price-past__head-title",
      `PRICE PAST · CANON RETAIL TRAIL · ${archivedCount} SNAPSHOTS + ${unknownCount} OPEN INTERVAL`
    ),
    makeElement("span", "price-past__ask", `ASK (LISTED): ${money(fixture.askUsd)}`),
    makeElement("span", "price-past__head-fixture", "FIXTURE DATA · NO LIVE ARCHIVE CALL")
  );

  const sourceLine = makeElement(
    "p",
    "price-past__source-line",
    `SOURCE · ${fixture.source} · sha256:${shortDigest(fixture.findingDigest)} · ARCHIVED ONLY · SEE ALSO · Exhibit 01 photo reuse · Exhibit 04 photo scope`
  );

  const timeline = makeElement("div", "price-past__timeline");
  const axis = makeElement("div", "price-past__axis");
  axis.setAttribute("aria-hidden", "true");
  const points = makeElement("ol", "price-past__points");
  fixture.points.forEach((point, index) => {
    points.append(point.kind === "ARCHIVED" ? renderArchivedPoint(point, prefix, index) : renderUnknownPoint(point, prefix, index));
  });
  timeline.append(axis, points);

  const legend = makeElement("p", "price-past__unknown-legend");
  const hollow = makeElement("span", "price-past__hollow", "○");
  hollow.setAttribute("aria-hidden", "true");
  legend.append(hollow, document.createTextNode(" = UNKNOWN: no snapshot captured for this interval. Silence is not evidence."));

  const findingLabel = makeElement("p", "price-past__finding-label", "FINDING");
  const finding = findingFor(archived, fixture);
  const findingCard = renderFindingCard(finding, 0, 1, 1);

  section.append(
    stamp,
    scope,
    head,
    sourceLine,
    timeline,
    legend,
    findingLabel,
    findingCard,
    renderChainOfCustody(archivedCount, unknownCount)
  );
  wireSelection(section);
  return section;
}
