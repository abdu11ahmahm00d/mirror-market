import { KnowledgeState, type Finding } from "../contracts/evidence";
import { makeElement } from "./dom";
import { renderFindingCard } from "./finding-card";
import { icon } from "./icons";
import { beginLoading } from "./loading-gate";
import { orb } from "./orb";

function skeletonCard(): HTMLElement {
  const card = makeElement("div", "evidence-ledger__skeleton");
  card.append(
    makeElement("span", "evidence-ledger__skeleton-line"),
    makeElement("span", "evidence-ledger__skeleton-line evidence-ledger__skeleton-line--wide"),
    makeElement("span", "evidence-ledger__skeleton-line")
  );
  return card;
}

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
  const title = makeElement("span", "evidence-ledger__title");
  title.append(icon("ledger", 24), document.createTextNode(" EVIDENCE LEDGER"));
  head.append(
    title,
    makeElement("span", "evidence-ledger__count", countLabel(findings.length, unknowns)),
    makeElement("span", "sr-only", `${findings.length} exhibits, ${unknowns} unknown`)
  );

  const status = makeElement("p", "evidence-ledger__status");
  const statusText = makeElement("span", "evidence-ledger__status-text");
  status.append(statusText);
  status.setAttribute("aria-live", "polite");
  const actions = makeElement("div", "evidence-ledger__actions");
  const expandAll = makeElement("button", "ledger-button");
  const expandLabel = makeElement("span", "", " EXPAND ALL");
  expandAll.append(icon("caret", 16, 1.5, "ledger-button__caret"), expandLabel);
  expandAll.type = "button";
  const copyAll = makeElement("button", "ledger-button");
  copyAll.append(icon("copy-all", 16), document.createTextNode(" COPY ALL DIGESTS"));
  copyAll.type = "button";
  actions.append(expandAll, copyAll);

  const cards = makeElement("div", "evidence-ledger__cards");
  const items: HTMLElement[] = [];
  if (findings.length === 0) {
    items.push(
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
      items.push(item);
    });
  }
  cards.append(skeletonCard(), skeletonCard(), skeletonCard());
  cards.append(...items);
  const buildGate = beginLoading(rail, {
    orb: orb("paper", 48),
    status: statusText,
    loadingText: "BUILDING RECEIPTS…",
    mount: (element) => {
      status.prepend(element);
      status.dataset.loading = "true";
    },
  });
  buildGate.settle("", () => {
    status.dataset.loading = "false";
    for (const skeleton of cards.querySelectorAll<HTMLElement>(".evidence-ledger__skeleton")) {
      skeleton.remove();
    }
  });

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
    expandLabel.textContent = shouldExpand ? " COLLAPSE ALL" : " EXPAND ALL";
    expandAll.dataset.expanded = String(shouldExpand);
  });

  copyAll.addEventListener("click", () => {
    const digests = [...cards.querySelectorAll<HTMLElement>(".finding-card__digest")].map(
      (button) => button.title === "NO SOURCE BYTES" ? "sha256: — (no source bytes)" : `sha256:${button.title}`
    );
    const gate = beginLoading(copyAll, {
      orb: orb("paper", 40),
      status: statusText,
      loadingText: "COPYING…",
      mount: (element) => copyAll.prepend(element),
    });
    if (navigator.clipboard && digests.length > 0) {
      void navigator.clipboard.writeText(digests.join("\n")).catch(() => undefined);
    }
    gate.settle(`DIGESTS COPIED (${digests.length})`, () => {
      status.dataset.flash = "true";
      window.setTimeout(() => {
        statusText.textContent = "";
        status.dataset.flash = "false";
      }, 250);
    });
  });

  rail.append(head, actions, status, cards);
  return rail;
}
