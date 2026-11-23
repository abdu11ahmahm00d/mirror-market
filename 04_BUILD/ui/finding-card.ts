import "./exhibits.css";
import { KnowledgeState, type Finding } from "../contracts/evidence";
import { makeElement } from "./dom";
import { icon, SIGNAL_ICON } from "./icons";
import { beginLoading } from "./loading-gate";
import { orb } from "./orb";

const STAMP_LABEL: Record<KnowledgeState, string> = {
  [KnowledgeState.Known]: "OBSERVED",
  [KnowledgeState.Unknown]: "UNKNOWN",
  [KnowledgeState.Contradictory]: "CONTRADICTORY",
};

interface ExhibitCopy {
  readonly title: string;
  readonly discipline: string;
  readonly method: string;
  readonly means: string;
  readonly checked: string;
  readonly related: string;
  readonly linkedBy: string;
  readonly hookGenerated: boolean;
}

const COPY_BY_SOURCE: Readonly<Record<string, ExhibitCopy>> = {
  "photo-reuse": {
    title: "PHOTO REUSE",
    discipline: "IMAGE PROVENANCE",
    method: "canonical image hash across public listings",
    means: "A fact about the image, not a judgment about the seller. The claim stays with the photograph that was compared.",
    checked: "A canonical hash of the filed image was compared against the public listing set. The named source above identifies that set; the digest below identifies what came back.",
    related: "RELATED · Exhibit 04 photo-scope · Price Past dossier",
    linkedBy: "LINKED BY · shared image, see Exhibit 04 photo-scope",
    hookGenerated: false,
  },
  "seller-account-age": {
    title: "SELLER ACCOUNT AGE",
    discipline: "ACCOUNT HISTORY",
    method: "account created date compared with listing date",
    means: "Timing only. An account with a short observable history has few dated records; the claim says nothing about the item or its condition.",
    checked: "The account created date was compared with the listing date from the source named above. The digest below identifies the exact account record used.",
    related: "RELATED · Exhibit 01 photo-reuse · seller handoff Q2",
    linkedBy: "LINKED BY · same listing, see Exhibit 01 photo-reuse",
    hookGenerated: false,
  },
  "pressure-language": {
    title: "PRESSURE LANGUAGE",
    discipline: "SELLER TEXT",
    method: "literal phrase match in seller copy",
    means: "Wording, not proof of a shipment date. The claim records which listed phrases appear in the seller text as filed.",
    checked: "A literal match was run against the listed pressure-phrase set in the seller copy. No inference was drawn from tone or intent.",
    related: "RELATED · Seller handoff Q4 · Exhibit 01 photo-reuse",
    linkedBy: "LINKED BY · seller copy, see seller handoff Q4",
    hookGenerated: false,
  },
  "photo-scope": {
    title: "PHOTO SCOPE",
    discipline: "CORPUS EXTENT",
    method: "generated signal; see before/after trace",
    means: "A wider scan finds more matches; the count is scoped, not a score. This exhibit extends Exhibit 01 with a larger corpus.",
    checked: "The signal was generated through the Kiro hook — registry, analyzer, property test and record. The source and digest below identify the generated record.",
    related: "RELATED · Exhibit 01 photo-reuse · Price Past dossier",
    linkedBy: "LINKED BY · shared image, see Exhibit 01 photo-reuse",
    hookGenerated: true,
  },
};

const GENERIC_COPY: ExhibitCopy = {
  title: "FILED RECORD",
  discipline: "SOURCE RECORD",
  method: "",
  means: "A comparison of filed values, not a conclusion about the item or the seller. The claim is limited to what the named source returned.",
  checked: "Dated records from the source named above were compared. Each point carries its own source and digest; nothing outside that set was used.",
  related: "SEE ALSO · Price Past dossier · seller handoff document",
  linkedBy: "LINKED BY · archived trail, see Price Past dossier",
  hookGenerated: false,
};

function shortDigest(digest: string): string {
  if (digest.trim().length === 0) return "— (no source bytes)";
  return `${digest.slice(0, 4)}…${digest.slice(-2)}`;
}

function copyFor(finding: Finding, index: number): ExhibitCopy {
  const base = COPY_BY_SOURCE[finding.source.name] ?? GENERIC_COPY;
  if (base.method.length > 0) return base;
  return { ...base, method: finding.confidence.basis };
}

function evidenceRow(field: string, value: string): HTMLDivElement {
  const row = makeElement("div", "evidence-row");
  row.append(
    makeElement("dt", "evidence-row__field", field),
    makeElement("dd", "evidence-row__value", value)
  );
  return row;
}

function stampFor(state: KnowledgeState, sourceName: string): HTMLSpanElement {
  const stamp = makeElement("span", "finding-card__stamp");
  stamp.append(makeElement("span", "sr-only", "Status: "));
  const glyph = makeElement("span", "finding-card__glyph");
  glyph.append(state === KnowledgeState.Unknown ? icon("unknown", 16) : icon(SIGNAL_ICON[sourceName] ?? "status-ok", 16));
  stamp.append(glyph, document.createTextNode(STAMP_LABEL[state]));
  return stamp;
}

function microLine(label: string, text: string, soft: boolean): HTMLParagraphElement {
  const line = makeElement("p", soft ? "finding-card__micro finding-card__micro--soft" : "finding-card__micro");
  line.append(makeElement("span", "finding-card__micro-label", `${label}  `), document.createTextNode(text));
  return line;
}

export function renderFindingCard(
  finding: Finding,
  index: number,
  ordinal = index + 1,
  total = 4
): HTMLElement {
  const unknown = finding.knowledge === KnowledgeState.Unknown;
  const contradictory = finding.knowledge === KnowledgeState.Contradictory;
  const variant = unknown ? "unknown" : contradictory ? "contradictory" : "observed";
  const copy = copyFor(finding, index);
  const article = makeElement("article", `finding-card finding-card--${variant}`);
  article.dataset.knowledge = finding.knowledge;
  article.style.setProperty("--cascade-step", "var(--stagger)");
  article.style.setProperty("--cascade-index", String(Math.min(ordinal - 1, 6)));

  const claim = makeElement("p", "finding-card__claim", finding.claim);
  if (unknown) {
    article.setAttribute("role", "status");
    article.setAttribute("aria-label", `Unknown: ${finding.source.name}. Silence is not evidence.`);
  } else {
    claim.id = `finding-claim-${index}`;
    article.setAttribute("aria-labelledby", claim.id);
  }

  const top = makeElement("div", "finding-card__top");
  top.append(
    makeElement(
      "p",
      "finding-card__id",
      `EXHIBIT ${String(ordinal).padStart(2, "0")} · ${copy.title} · ${copy.discipline} · ${ordinal} OF ${total}`
    ),
    stampFor(finding.knowledge, finding.source.name)
  );
  article.append(top);

  if (copy.hookGenerated) {
    const hook = makeElement("a", "finding-card__hook", "HOOK-GENERATED");
    hook.href = "#hook-trace-photo-scope";
    hook.title = "Before/after trace artifact for the generated photo-scope signal";
    article.append(hook);
  }

  const filing = makeElement("div", "finding-card__filing");
  filing.append(
    makeElement("p", "", `SOURCE · ${finding.source.name}`),
    makeElement("p", "", `METHOD · ${copy.method}`),
    makeElement("p", "", `FILED · local engine · 2026-11-23`)
  );
  article.append(filing, claim);

  const details = makeElement("div", "finding-card__details");
  const detailsInner = makeElement("div", "finding-card__details-inner");
  detailsInner.append(
    microLine("WHAT THIS MEANS", copy.means, false),
    microLine("HOW WE CHECKED", copy.checked, true)
  );

  if (unknown) {
    detailsInner.append(
      makeElement("p", "finding-card__micro", "Silence is not evidence."),
      makeElement("p", "finding-card__micro finding-card__micro--soft", "We attempted the source; nothing came back. The entry is retained, not discarded.")
    );
  } else {
    const evidenceList = makeElement("dl", "evidence-list");
    evidenceList.append(
      evidenceRow("SNAPSHOT", finding.source.snapshot),
      evidenceRow("CONFIDENCE", finding.confidence.level),
      evidenceRow("BASIS", finding.confidence.basis)
    );
    const evidence = makeElement("div", "finding-card__evidence");
    evidence.append(evidenceList);
    detailsInner.append(evidence);
  }

  const cross = makeElement("p", "finding-card__cross", copy.related);
  const linked = makeElement("p", "finding-card__linked", copy.linkedBy);
  if (copy.hookGenerated) linked.id = "hook-trace-photo-scope";
  detailsInner.append(cross, linked);
  details.append(detailsInner);
  article.append(details);

  const toggle = makeElement("button", "finding-card__toggle", "DETAILS");
  toggle.type = "button";
  toggle.setAttribute("aria-expanded", "true");
  const caret = icon("caret", 16, 1.5, "finding-card__caret");
  toggle.append(" ", caret);
  top.append(toggle);
  article.dataset.expanded = "true";
  toggle.addEventListener("click", () => {
    const expanded = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(expanded));
    article.dataset.expanded = String(expanded);
  });

  const hasBytes = finding.digest.trim().length > 0;
  const digest = makeElement("button", "finding-card__digest");
  digest.append(
    icon("copy", 16),
    document.createTextNode(hasBytes ? `sha256:${finding.digest}` : "sha256: — (no source bytes)")
  );
  digest.type = "button";
  digest.title = hasBytes ? finding.digest : "NO SOURCE BYTES";
  digest.setAttribute("aria-label", `Copy SHA-256 digest for ${finding.source.name}`);
  const copied = makeElement("span", "finding-card__copied", "COPIED");
  copied.setAttribute("aria-hidden", "true");
  const live = makeElement("span", "sr-only");
  live.setAttribute("aria-live", "polite");

  const digestLine = makeElement("div", "finding-card__digest-line");
  const digestMeta = makeElement(
    "span",
    "finding-card__digest-meta",
    unknown ? `evidence record · 2026-11-23 · ${shortDigest(finding.digest)}` : "source checked · 2026-11-23"
  );
  digestLine.append(digest, digestMeta, copied, live);
  article.append(makeElement("hr", "finding-card__rule"), digestLine);

  digest.addEventListener("click", () => {
    const gate = beginLoading(digestLine, {
      orb: orb("paper", 40),
      status: live,
      loadingText: "COPYING…",
      mount: (element) => digestLine.prepend(element),
    });
    if (hasBytes && navigator.clipboard) {
      void navigator.clipboard.writeText(finding.digest).catch(() => undefined);
    }
    gate.settle("COPIED", () => {
      copied.dataset.visible = "true";
      window.setTimeout(() => {
        copied.dataset.visible = "false";
      }, 250);
    });
  });

  if (unknown) {
    const checking = makeElement("div", "finding-card__checking");
    const checkingText = makeElement("p", "finding-card__checking-text", "CHECKING SOURCE…");
    const checkingLive = makeElement("p", "sr-only");
    const checkingOrb = orb("paper", 40);
    checkingLive.setAttribute("aria-live", "polite");
    checking.append(checkingOrb, checkingText);
    article.append(checking, checkingLive);
    const gate = beginLoading(article, {
      orb: checkingOrb,
      status: checkingLive,
      loadingText: "CHECKING SOURCE…",
      mount: () => {
        article.dataset.checking = "true";
      },
    });
    gate.settle("UNKNOWN · SOURCE CHECK COMPLETE", () => {
      article.dataset.checking = "false";
      checking.remove();
    });
  }

  return article;
}
