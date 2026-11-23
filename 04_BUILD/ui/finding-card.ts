import { KnowledgeState, type Finding } from "../contracts/evidence";
import { makeElement } from "./dom";

const STAMP_LABEL: Record<KnowledgeState, string> = {
  [KnowledgeState.Known]: "OBSERVED",
  [KnowledgeState.Unknown]: "UNKNOWN",
  [KnowledgeState.Contradictory]: "CONTRADICTORY",
};

function evidenceRow(field: string, value: string): HTMLDivElement {
  const row = makeElement("div", "evidence-row");
  row.append(
    makeElement("dt", "evidence-row__field", field),
    makeElement("dd", "evidence-row__value", value)
  );
  return row;
}

function stampFor(state: KnowledgeState): HTMLSpanElement {
  const stamp = makeElement("span", "finding-card__stamp");
  stamp.append(makeElement("span", "sr-only", "Status: "));
  if (state === KnowledgeState.Unknown) {
    const glyph = makeElement("span", "finding-card__glyph", "△");
    glyph.setAttribute("aria-hidden", "true");
    stamp.append(glyph);
  }
  stamp.append(document.createTextNode(STAMP_LABEL[state]));
  return stamp;
}

export function renderFindingCard(finding: Finding, index: number): HTMLElement {
  const unknown = finding.knowledge === KnowledgeState.Unknown;
  const contradictory = finding.knowledge === KnowledgeState.Contradictory;
  const variant = unknown ? "unknown" : contradictory ? "contradictory" : "observed";
  const article = makeElement("article", `finding-card finding-card--${variant}`);
  article.dataset.knowledge = finding.knowledge;

  const claim = makeElement("p", "finding-card__claim", finding.claim);

  if (unknown) {
    article.setAttribute("role", "status");
    article.setAttribute("aria-label", `Unknown: ${finding.source.name}. Silence is not evidence.`);
  } else {
    claim.id = `finding-claim-${index}`;
    article.setAttribute("aria-labelledby", claim.id);
  }

  const content: HTMLElement[] = [
    makeElement("span", "finding-card__source", `SOURCE · ${finding.source.name}`),
    stampFor(finding.knowledge),
    claim,
  ];

  if (unknown) {
    content.push(makeElement("p", "finding-card__unknown-note", "Silence is not evidence."));
  } else {
    const evidenceList = makeElement("dl", "evidence-list");
    evidenceList.append(
      evidenceRow("SNAPSHOT", finding.source.snapshot),
      evidenceRow("CONFIDENCE", finding.confidence.level),
      evidenceRow("BASIS", finding.confidence.basis)
    );
    const evidence = makeElement("div", "finding-card__evidence");
    evidence.append(evidenceList);
    content.push(makeElement("hr", "finding-card__rule"), evidence);
  }

  const hasBytes = finding.digest.trim().length > 0;
  const digest = makeElement(
    "button",
    "finding-card__digest",
    hasBytes ? `sha256:${finding.digest}` : "sha256: — (no source bytes)"
  );
  digest.type = "button";
  digest.title = hasBytes ? finding.digest : "NO SOURCE BYTES";
  digest.setAttribute("aria-label", `Copy SHA-256 digest for ${finding.source.name}`);
  const copied = makeElement("span", "finding-card__copied", "COPIED");
  digest.addEventListener("click", () => {
    if (hasBytes && navigator.clipboard) {
      void navigator.clipboard.writeText(finding.digest).catch(() => undefined);
    }
    copied.dataset.visible = "true";
    window.setTimeout(() => {
      copied.dataset.visible = "false";
    }, 250);
  });

  const digestLine = makeElement("div", "finding-card__digest-line");
  digestLine.append(digest, copied);
  content.push(digestLine);
  article.append(...content);
  return article;
}
