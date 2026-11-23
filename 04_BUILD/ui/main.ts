import type { Finding } from "../contracts/evidence";
import { FIXTURES } from "../fixtures";
import type { ListingSnapshot } from "../signals/photo-reuse";
import { ALL_SIGNALS } from "../signals/registry";
import { renderAttention } from "./attention";
import { makeElement } from "./dom";
import { renderGhostDom } from "./ghost-dom";
import { renderAnalysisDeck } from "./live-analysis";
import { renderPricePast } from "./price-past";
import { renderReceiptsRail } from "./receipts-rail";
import { renderHandoffCard } from "./seller-handoff";

function renderFixture(
  snapshot: ListingSnapshot,
  findings: readonly Finding[],
  index: number,
  keyBase: number
): HTMLElement {
  const section = makeElement("section", "fixture");
  const fixtureId = `SOURCE · FIXTURE ${String(index + 1).padStart(2, "0")} · ${snapshot.provenance} · SYNTHETIC`;
  const head = makeElement("header", "fixture__head");
  head.append(makeElement("p", "fixture__id", fixtureId));

  const signalIds = [...new Set(findings.map((finding) => finding.source.name))]
    .map((name) => name.toUpperCase())
    .join(" · ");
  const scope = makeElement("div", "fixture__scope");
  scope.append(
    makeElement("span", "fixture__scope-item", `SCOPE · ${signalIds}`),
    makeElement("span", "fixture__scope-item", "ANALYSIS LOCAL · NOT A VERDICT"),
    renderAttention(findings)
  );

  const analysis = makeElement("div", "analysis-grid");
  analysis.append(renderGhostDom(snapshot.listingId), renderReceiptsRail(findings, keyBase));
  section.append(head, scope, analysis, renderHandoffCard(findings, index));
  return section;
}

async function renderOfflineFixtures(): Promise<HTMLElement> {
  const host = makeElement("div", "offline-fixtures");
  for (const [index, snapshot] of FIXTURES.entries()) {
    const findings = await Promise.all(
      ALL_SIGNALS.map((signal) => signal.evaluate(snapshot))
    );
    const keyBase = index * ALL_SIGNALS.length + 1;
    host.append(renderFixture(snapshot, findings, index, keyBase));
  }
  host.append(renderPricePast());
  return host;
}

async function main(): Promise<void> {
  const app = document.getElementById("app");
  if (!app) return;

  const masthead = makeElement("header", "masthead");
  masthead.append(
    makeElement("span", "masthead__brand", "MIRROR MARKET"),
    makeElement("span", "masthead__note", "EVIDENCE X-RAY · NO VERDICT · LABELLED SYNTHETIC FIXTURES")
  );

  const offline = await renderOfflineFixtures();
  const page = makeElement("main", "page");
  page.append(masthead, renderAnalysisDeck(() => offline));
  app.append(page);
}

void main();
