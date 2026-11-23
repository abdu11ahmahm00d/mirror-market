import "./ghost-dom.css";
import { makeElement } from "./dom";
import { TRUTH_GLYPH, truthMapFor, type TruthAnnotation, type TruthKind } from "./truth-map";

const REVEAL_KEY = "mm-ghost-dom-revealed";
const SCAN_MS = 400;

let instance = 0;

function shortDigest(digest: string): string {
  return `${digest.slice(0, 4)}…${digest.slice(-2)}`;
}

function ariaLabelFor(annotation: TruthAnnotation): string {
  const base = `${annotation.kind}: ${annotation.field}, ${annotation.visible}. ${annotation.truth}.`;
  if (annotation.kind === "UNKNOWN") {
    return `${base} Silence is not evidence. Source: ${annotation.source}. NO SOURCE BYTES.`;
  }
  return `${base} Source: ${annotation.source}. SHA-256 ${shortDigest(annotation.digest)}.`;
}

function renderAnnotation(annotation: TruthAnnotation, tooltipId: string, flip: boolean): HTMLSpanElement {
  const kind: TruthKind = annotation.kind;
  const span = makeElement("span", `ghost-annotation ghost-annotation--${kind.toLowerCase()}`);
  if (flip) span.classList.add("ghost-annotation--flip");
  span.tabIndex = 0;
  span.setAttribute("aria-label", ariaLabelFor(annotation));
  span.setAttribute("aria-describedby", tooltipId);

  const glyph = makeElement("span", "ghost-annotation__glyph", TRUTH_GLYPH[kind]);
  glyph.setAttribute("aria-hidden", "true");
  span.append(glyph);

  if (kind === "REWRITTEN") {
    span.append(
      makeElement("span", "ghost-annotation__old", annotation.visible),
      document.createTextNode(" "),
      makeElement("span", "ghost-annotation__new", annotation.truth),
      document.createTextNode(" "),
      makeElement("span", "ghost-annotation__status", `[${kind}]`),
      makeElement("span", "ghost-annotation__was", `← WAS ${annotation.visible}`)
    );
  } else {
    span.append(
      makeElement("span", "ghost-annotation__visible", annotation.visible),
      document.createTextNode(" "),
      makeElement("span", "ghost-annotation__status", `[${kind}]`)
    );
  }

  const tooltip = makeElement("span", "ghost-annotation__tooltip");
  tooltip.id = tooltipId;
  tooltip.setAttribute("role", "tooltip");
  tooltip.append(
    makeElement("span", "ghost-annotation__tip-source", `SOURCE · ${annotation.source}`),
    makeElement(
      "span",
      "ghost-annotation__tip-digest",
      kind === "UNKNOWN" ? "NO SOURCE BYTES" : `sha256:${shortDigest(annotation.digest)}`
    ),
    makeElement("span", "ghost-annotation__tip-truth", `TRUTH · ${annotation.truth}`)
  );
  span.append(tooltip);
  return span;
}

function renderLegend(): HTMLElement {
  const legend = makeElement("div", "ghost-dom__legend");
  const kinds: readonly TruthKind[] = ["OBSERVED", "HIDDEN", "REWRITTEN", "UNKNOWN"];
  for (const kind of kinds) {
    const item = makeElement("span", `ghost-dom__legend-item ghost-dom__legend-item--${kind.toLowerCase()}`);
    const glyph = makeElement("span", "ghost-dom__legend-glyph", TRUTH_GLYPH[kind]);
    glyph.setAttribute("aria-hidden", "true");
    item.append(glyph, document.createTextNode(` ${kind}`));
    legend.append(item);
  }
  legend.append(makeElement("span", "ghost-dom__legend-note", "— NO VERDICT"));
  return legend;
}

function claimScan(): boolean {
  if (sessionStorage.getItem(REVEAL_KEY) === "true") return false;
  sessionStorage.setItem(REVEAL_KEY, "true");
  return true;
}

export function renderGhostDom(listingId: string): HTMLElement {
  instance += 1;
  const annotations = truthMapFor(listingId);
  const section = makeElement("section", "ghost-dom");
  section.setAttribute("role", "region");
  section.setAttribute("aria-label", "Ghost DOM: listing fact map");
  section.tabIndex = 0;

  const head = makeElement("div", "ghost-dom__head");
  head.append(
    makeElement("span", "ghost-dom__title", "GHOST DOM — DOM → TRUTH MAP"),
    makeElement("span", "ghost-dom__scope", `FIXTURE · ${listingId}`)
  );

  const viewport = makeElement("div", "ghost-dom__viewport");
  if (annotations.length === 0) {
    viewport.append(
      makeElement("p", "ghost-dom__empty", "ALL VISIBLE FIELDS MATCHED THEIR SOURCES. NO HIDDEN OR REWRITTEN FACTS FOUND.")
    );
  } else {
    annotations.forEach((annotation, index) => {
      const line = makeElement("div", "ghost-line");
      line.append(
        makeElement("span", "ghost-line__field", `${annotation.field} ·`),
        renderAnnotation(annotation, `ghost-tip-${instance}-${index}`, index === annotations.length - 1),
        makeElement(
          "span",
          "ghost-line__source",
          annotation.kind === "UNKNOWN"
            ? `SOURCE · ${annotation.source} · NO SOURCE BYTES`
            : `SOURCE · ${annotation.source} · sha256:${shortDigest(annotation.digest)}`
        )
      );
      viewport.append(line);
    });
  }

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scanning = annotations.length > 0 && claimScan() && !reduced;
  section.dataset.phase = scanning ? "scanning" : "revealed";
  section.append(head, renderLegend(), viewport);

  if (scanning) {
    const scan = makeElement("div", "ghost-dom__scan");
    scan.setAttribute("aria-hidden", "true");
    section.append(scan);
    window.setTimeout(() => {
      section.dataset.phase = "revealed";
      scan.remove();
    }, SCAN_MS);
  }

  return section;
}
