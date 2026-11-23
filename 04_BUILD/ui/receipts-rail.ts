import { KnowledgeState, type Finding } from "../contracts/evidence";
import { makeElement } from "./dom";
import { renderFindingCard } from "./finding-card";

function countLabel(total: number, unknowns: number): string {
  const known = total - unknowns;
  return unknowns > 0 ? `${known} + ${unknowns} U` : `${known}`;
}

export function renderReceiptsRail(findings: readonly Finding[], keyBase = 0): HTMLElement {
  const unknowns = findings.filter((finding) => finding.knowledge === KnowledgeState.Unknown).length;
  const rail = makeElement("section", "evidence-ledger");
  rail.setAttribute("role", "region");
  rail.setAttribute("aria-label", "Evidence ledger");
  rail.tabIndex = 0;

  const head = makeElement("div", "evidence-ledger__head");
  head.setAttribute("aria-live", "polite");
  head.append(
    makeElement("span", "evidence-ledger__title", "EVIDENCE LEDGER"),
    makeElement("span", "evidence-ledger__count", countLabel(findings.length, unknowns)),
    makeElement("span", "sr-only", `${findings.length} exhibits, ${unknowns} unknown`)
  );

  const status = makeElement("p", "evidence-ledger__status", "");
  const actions = makeElement("div", "evidence-ledger__actions");
  const expandAll = makeElement("button", "ledger-button", "EXPAND ALL");
  expandAll.type = "button";
  const copyAll = makeElement("button", "ledger-button", "COPY ALL DIGESTS");
  copyAll.type = "button";
  actions.append(expandAll, copyAll);

  const cards = makeElement("div", "evidence-ledger__cards");
  if (findings.length === 0) {
    cards.append(
      makeElement("p", "evidence-ledger__empty", "NO RECEIPTS IN SCOPE."),
      makeElement("p", "evidence-ledger__hint", "FILE A FIXTURE OR RUN A LIVE ANALYSIS TO POPULATE THIS LEDGER.")
    );
  } else {
    findings.forEach((finding, index) => {
      const item = makeElement("div", "evidence-ledger__item");
      if (finding.knowledge === KnowledgeState.Unknown) item.classList.add("evidence-ledger__item--unknown");
      item.dataset.signal = finding.source.name;
      item.append(
        makeElement("span", "evidence-ledger__signal", `SIGNAL · ${finding.source.name.toUpperCase()}`),
        renderFindingCard(finding, keyBase + index, index + 1)
      );
      cards.append(item);
    });
  }

  expandAll.addEventListener("click", () => {
    const toggles = cards.querySelectorAll<HTMLButtonElement>(".finding-card__toggle");
    const shouldExpand = [...toggles].some((toggle) => toggle.getAttribute("aria-expanded") !== "true");
    toggles.forEach((toggle, index) => {
      toggle.setAttribute("aria-expanded", String(shouldExpand));
      const card = toggle.closest(".finding-card");
      if (card instanceof HTMLElement) {
        card.dataset.expanded = String(shouldExpand);
        card.style.setProperty("--cascade-step", String(index));
      }
    });
    expandAll.textContent = shouldExpand ? "COLLAPSE ALL" : "EXPAND ALL";
  });

  copyAll.addEventListener("click", () => {
    const digests = [...cards.querySelectorAll<HTMLElement>(".finding-card__digest")].map(
      (button) => button.title === "NO SOURCE BYTES" ? "sha256: — (no source bytes)" : `sha256:${button.title}`
    );
    if (navigator.clipboard && digests.length > 0) {
      void navigator.clipboard.writeText(digests.join("\n")).catch(() => undefined);
    }
    status.textContent = `DIGESTS COPIED (${digests.length})`;
    status.dataset.flash = "true";
    window.setTimeout(() => {
      status.textContent = "";
      status.dataset.flash = "false";
    }, 250);
  });

  rail.append(head, actions, status, cards);
  return rail;
}
