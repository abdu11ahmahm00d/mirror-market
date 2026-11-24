import { KnowledgeState, type Finding } from "../contracts/evidence";
import { decodeKnowledge } from "../contracts/evidence-vocabulary";
import { makeElement } from "./dom";

function attentionRank(state: KnowledgeState): number {
  const value = decodeKnowledge(state).value;
  if (value === "CONTRADICTORY") return 2;
  if (value === "UNKNOWN") return 1;
  return 0;
}

function dominantState(findings: readonly Finding[]): KnowledgeState {
  return findings.reduce<KnowledgeState>(
    (highest, finding) =>
      attentionRank(finding.knowledge) > attentionRank(highest) ? finding.knowledge : highest,
    KnowledgeState.Known
  );
}

export function renderAttention(findings: readonly Finding[]): HTMLElement {
  const dominant = findings.length === 0 ? KnowledgeState.Unknown : dominantState(findings);
  const decoded = decodeKnowledge(dominant);
  const attention = makeElement("span", "attention", `ATTENTION · ${decoded.label}`);
  attention.dataset.state = decoded.value;
  return attention;
}
