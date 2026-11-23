import { KnowledgeState, type Finding } from "../contracts/evidence";
import { makeElement } from "./dom";

const ATTENTION_LABEL: Record<KnowledgeState, string> = {
  [KnowledgeState.Known]: "OBSERVED",
  [KnowledgeState.Unknown]: "UNKNOWN",
  [KnowledgeState.Contradictory]: "CONTRADICTORY",
};

function attentionRank(state: KnowledgeState): number {
  if (state === KnowledgeState.Contradictory) return 2;
  if (state === KnowledgeState.Unknown) return 1;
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
  const attention = makeElement("span", "attention", `ATTENTION · ${ATTENTION_LABEL[dominant]}`);
  attention.dataset.state = dominant;
  return attention;
}
