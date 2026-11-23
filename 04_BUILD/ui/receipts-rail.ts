import { KnowledgeState, type Finding } from "../contracts/evidence";
import { makeElement } from "./dom";
import { renderFindingCard } from "./finding-card";

function countLabel(total: number, unknowns: number): string {
  const known = total - unknowns;
  return unknowns > 0 ? `${known} + ${unknowns} U` : `${known}`;
}

export function renderReceiptsRail(findings: readonly Finding[], keyBase = 0): HTMLElement {
  const unknowns = findings.filter((finding) => finding.knowledge === KnowledgeState.Unknown).length;
  const rail = makeElement("section", "receipts-rail");
  rail.setAttribute("role", "region");
  rail.setAttribute("aria-label", "Receipts");
  rail.tabIndex = 0;

  const head = makeElement("div", "receipts-rail__head");
  head.setAttribute("aria-live", "polite");
  head.append(
    makeElement("span", "receipts-rail__title", "RECEIPTS RAIL"),
    makeElement("span", "receipts-rail__count", countLabel(findings.length, unknowns)),
    makeElement("span", "sr-only", `${findings.length} receipts, ${unknowns} unknown`)
  );

  const cards = makeElement("div", "receipts-rail__cards");
  if (findings.length === 0) {
    cards.append(
      makeElement("p", "receipts-rail__empty", "NO RECEIPTS IN SCOPE."),
      makeElement("p", "receipts-rail__hint", "RUN A FIXTURE TO POPULATE THIS RAIL.")
    );
  } else {
    findings.forEach((finding, index) => {
      const item = makeElement("div", "receipts-rail__item");
      item.dataset.signal = finding.source.name;
      item.append(
        makeElement("span", "receipts-rail__signal", `SIGNAL · ${finding.source.name.toUpperCase()}`),
        renderFindingCard(finding, keyBase + index)
      );
      cards.append(item);
    });
  }

  rail.append(head, cards);
  return rail;
}
