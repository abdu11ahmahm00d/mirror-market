import { KnowledgeState, sha256Digest, type Finding } from "../contracts/evidence";
import { FIXTURES } from "../fixtures";
import type { ListingSnapshot } from "../signals/photo-reuse";
import { ALL_SIGNALS } from "../signals/registry";
import { renderAdapterTrace } from "./adapter-trace";
import {
  renderCaseMemo,
  renderChainOfCustody,
  renderDocket,
  renderFileChip,
  renderFileTab,
  renderScopeBand,
  shortDigest,
} from "./case-board";
import { makeElement } from "./dom";
import { icon } from "./icons";
import { installUniversalPress } from "./origin-motion";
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
  const exhibits = makeElement("div", "analysis-grid__left");
  exhibits.append(renderReceiptsRail(findings, keyBase));
  const rail = makeElement("div", "analysis-grid__rail");
  rail.append(renderAdapterTrace(), renderGhostDom(snapshot.listingId), renderCaseMemo());
  analysis.append(exhibits, rail);

  section.append(
    head,
    renderScopeBand(unknowns, snapshot.listingId, digest),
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

  installUniversalPress();

  const masthead = makeElement("header", "case-head");
  const mastheadLeft = makeElement("div", "case-head__left");
  const brandline = makeElement("div", "case-head__brandline");
  brandline.append(
    icon("brand", 32),
    makeElement("h1", "case-head__brand", "MIRROR MARKET"),
    makeElement("span", "case-head__sub", "EVIDENCE DESK")
  );
  mastheadLeft.append(
    renderFileChip(),
    brandline,
    makeElement("p", "case-head__note", "NO SIGN-IN · SOURCE ABOVE CLAIM · DIGEST BELOW · NOT A VERDICT")
  );
  const mastheadMeta = makeElement("div", "case-head__meta");
  const mastheadStamp = makeElement("span", "verdict-stamp verdict-stamp--masthead", "NOT A VERDICT");
  mastheadStamp.setAttribute("aria-hidden", "true");
  mastheadMeta.append(
    icon("brand"),
    mastheadStamp,
    renderDocket([
      "FILED LOCAL 2026-11-23",
      "SOURCE · LIVE PASTE OR LABELLED FIXTURE",
      "FOUR SIGNALS · FOUR ADAPTERS",
    ]),
    renderFileTab("NEW INTAKE")
  );
  masthead.append(mastheadLeft, mastheadMeta);

  const offline = await renderOfflineFixtures();
  const page = makeElement("main", "page");
  page.append(masthead, renderAnalysisDeck(() => offline));
  app.append(page);
}

void main();
