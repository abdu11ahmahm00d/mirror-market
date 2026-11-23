import { KnowledgeState, sha256Digest, type Finding } from "../contracts/evidence";
import { FIXTURES } from "../fixtures";
import type { ListingSnapshot } from "../signals/photo-reuse";
import { ALL_SIGNALS } from "../signals/registry";
import { renderAdapterTrace } from "./adapter-trace";
import {
  renderCaseMemo,
  renderChainOfCustody,
  renderDocket,
  renderFileTab,
  renderPinnedPhoto,
  renderRedString,
  renderScopeBand,
  shortDigest,
} from "./case-board";
import { makeElement } from "./dom";
import { renderGhostDom } from "./ghost-dom";
import { renderAnalysisDeck } from "./live-analysis";
import { renderPricePast } from "./price-past";
import { renderReceiptsRail } from "./receipts-rail";
import { renderHandoffCard } from "./seller-handoff";

async function caseDigest(snapshot: ListingSnapshot, findings: readonly Finding[]): Promise<string> {
  return sha256Digest(
    [
      snapshot.provenance,
      snapshot.listingId,
      ...findings.map((finding) => `${finding.source.name}:${finding.digest}`),
    ].join("|")
  );
}

async function renderFixture(
  snapshot: ListingSnapshot,
  findings: readonly Finding[],
  index: number,
  keyBase: number
): Promise<HTMLElement> {
  const section = makeElement("section", "fixture case-board");
  const unknowns = findings.filter((finding) => finding.knowledge === KnowledgeState.Unknown).length;
  const digest = await caseDigest(snapshot, findings);

  const head = makeElement("header", "fixture__head");
  head.append(
    makeElement(
      "p",
      "fixture__id",
      `CASE ${String(index + 1).padStart(2, "0")} · ${snapshot.listingId.toUpperCase()}`
    ),
    renderDocket([
      "FILED LOCAL 2026-11-23",
      `SOURCE · FIXTURE ${String(index + 1).padStart(2, "0")} · ${snapshot.provenance} · SYNTHETIC`,
      `SNAPSHOT · ${snapshot.listingId}`,
      `sha256:${shortDigest(digest)} · CASE RECORD`,
    ])
  );

  const signalIds = [...new Set(findings.map((finding) => finding.source.name))]
    .map((name) => name.toUpperCase())
    .join(" · ");
  const scope = makeElement("div", "fixture__scope");
  scope.append(
    makeElement("span", "fixture__scope-item", `SCOPE · ${signalIds}`),
    makeElement("span", "fixture__scope-item", "ANALYSIS LOCAL · SOURCE ORDER PRESERVED · NOT A VERDICT")
  );

  const analysis = makeElement("div", "analysis-grid");
  const left = makeElement("div", "analysis-grid__left");
  const notes = makeElement("div", "case-notes");
  const lead = findings[0];
  notes.append(
    renderCaseMemo(),
    renderPinnedPhoto(lead?.claim, lead?.source.name, lead?.digest ?? ""),
    renderRedString()
  );
  left.append(renderGhostDom(snapshot.listingId), notes);
  analysis.append(left, renderReceiptsRail(findings, keyBase));

  section.append(
    head,
    renderAdapterTrace(),
    renderScopeBand(unknowns),
    analysis,
    renderHandoffCard(findings, index),
    renderChainOfCustody(findings.length, unknowns)
  );
  return section;
}

async function renderOfflineFixtures(): Promise<HTMLElement> {
  const host = makeElement("div", "offline-fixtures");
  for (const [index, snapshot] of FIXTURES.entries()) {
    const findings = await Promise.all(
      ALL_SIGNALS.map((signal) => signal.evaluate(snapshot))
    );
    const keyBase = index * ALL_SIGNALS.length + 1;
    host.append(await renderFixture(snapshot, findings, index, keyBase));
  }
  host.append(renderPricePast());
  return host;
}

async function main(): Promise<void> {
  const app = document.getElementById("app");
  if (!app) return;

  const masthead = makeElement("header", "case-head");
  masthead.append(
    renderFileTab("NEW INTAKE"),
    makeElement("span", "case-head__brand", "MIRROR MARKET · EVIDENCE DESK"),
    makeElement("span", "case-head__note", "NO SIGN-IN · SOURCE ABOVE CLAIM · DIGEST BELOW · NOT A VERDICT"),
    renderDocket([
      "FILED LOCAL 2026-11-23",
      "SOURCE · LIVE PASTE OR LABELLED FIXTURE",
      "FOUR SIGNALS · FOUR ADAPTERS",
    ])
  );

  const offline = await renderOfflineFixtures();
  const page = makeElement("main", "page");
  page.append(masthead, renderAnalysisDeck(() => offline));
  app.append(page);
}

void main();
