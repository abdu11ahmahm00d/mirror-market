import { statusIcon } from "./icons";
import { exitOrb, orb, type OrbSize, type OrbVariant } from "./orb";

export const SHOWCASE_MS = 5000;

export type InFlightAction =
  | "FETCH"
  | "ANALYZE"
  | "SWITCH_TO_LIVE"
  | "SWITCH_TO_OFFLINE"
  | "BUILD_RECEIPTS"
  | "COPY"
  | "CHECK_SOURCE"
  | "PREPARE"
  | (string & {});

export interface InFlightOutcome {
  readonly status?: string;
  readonly glyph?: string;
}

interface Treatment {
  readonly variant: OrbVariant;
  readonly size: OrbSize;
  readonly loading: string;
  readonly final: string;
  readonly failure: string;
}

const GENERIC: Treatment = {
  variant: "paper",
  size: 40,
  loading: "WORKING…",
  final: "DONE",
  failure: "ACTION FAILED · NOTHING FILED",
};

const TREATMENTS: Readonly<Record<string, Treatment>> = {
  FETCH: {
    variant: "field",
    size: 48,
    loading: "FETCHING · PLEASE WAIT · WE FILE WHAT THE PAGE RETURNS",
    final: "LISTING FILED · NOT A VERDICT · UNKNOWN REMAINS FIRST-CLASS",
    failure: "ANALYSIS UNAVAILABLE",
  },
  ANALYZE: {
    variant: "field",
    size: 48,
    loading: "ANALYZING · PLEASE WAIT · ADAPTER TRACE WILL BE FILED",
    final: "ANALYSIS FILED · NOT A VERDICT · UNKNOWN REMAINS FIRST-CLASS",
    failure: "ANALYSIS FAILED · NO FINDINGS TO SHOW · ENTRY RETAINED",
  },
  SWITCH_TO_LIVE: {
    variant: "field",
    size: 40,
    loading: "SWITCHING TO LIVE API…",
    final: "LIVE API",
    failure: "SWITCH FAILED · MODE UNCHANGED",
  },
  SWITCH_TO_OFFLINE: {
    variant: "field",
    size: 40,
    loading: "SWITCHING TO OFFLINE FIXTURES…",
    final: "OFFLINE FIXTURES",
    failure: "SWITCH FAILED · MODE UNCHANGED",
  },
  BUILD_RECEIPTS: {
    variant: "paper",
    size: 48,
    loading: "BUILDING RECEIPTS…",
    final: "",
    failure: "RECEIPTS UNAVAILABLE",
  },
  COPY: {
    variant: "paper",
    size: 40,
    loading: "COPYING…",
    final: "COPIED",
    failure: "COPY FAILED · NOTHING COPIED",
  },
  CHECK_SOURCE: {
    variant: "paper",
    size: 40,
    loading: "CHECKING SOURCE…",
    final: "UNKNOWN · SOURCE CHECK COMPLETE",
    failure: "SOURCE CHECK FAILED · ENTRY RETAINED",
  },
  PREPARE: {
    variant: "paper",
    size: 64,
    loading: "PREPARING…",
    final: "READY · SELF-CONTAINED · NO NETWORK NEEDED",
    failure: "DOCUMENT COULD NOT BE GENERATED. RETRY.",
  },
};

interface Session {
  readonly done: Promise<InFlightOutcome>;
}

const active = new WeakMap<HTMLElement, Session>();

function findSlot(host: HTMLElement, name: string, scoped: boolean): HTMLElement | null {
  const selector = `[data-inflight-${name}]`;
  if (host.matches(selector)) return host;
  const local = host.querySelector<HTMLElement>(selector);
  if (local) return local;
  if (!scoped) return null;
  return host.closest<HTMLElement>("[data-inflight-scope]")?.querySelector<HTMLElement>(selector) ?? null;
}

function anchorOrigin(host: HTMLElement, element: HTMLElement): void {
  const x = host.style.getPropertyValue("--origin-x");
  const y = host.style.getPropertyValue("--origin-y");
  if (x) element.style.setProperty("--origin-x", x);
  if (y) element.style.setProperty("--origin-y", y);
  if (x && y) element.style.transformOrigin = `${x} ${y}`;
}

export function runInFlight(
  host: HTMLElement,
  action: InFlightAction,
  work: () => Promise<InFlightOutcome>
): Promise<InFlightOutcome> {
  const existing = active.get(host);
  if (existing) {
    void work().catch(() => undefined);
    return existing.done;
  }

  const treatment = TREATMENTS[action] ?? GENERIC;
  const t0 = performance.now();
  const mount = findSlot(host, "mount", false) ?? host;
  let text = mount.querySelector<HTMLElement>("[data-inflight-text]") ?? findSlot(host, "text", true);
  if (!text) {
    text = mount.querySelector<HTMLElement>(".inflight-status") ?? document.createElement("span");
    text.className = "inflight-status";
    text.setAttribute("aria-live", "polite");
    if (!text.isConnected) mount.append(text);
  }
  const glyph = findSlot(host, "glyph", true);
  const element = orb(treatment.variant, treatment.size);
  anchorOrigin(host, element);

  host.setAttribute("aria-busy", "true");
  if (text) text.textContent = treatment.loading;
  if (glyph) glyph.replaceChildren(statusIcon("UNKNOWN"));
  mount.prepend(element);

  const done = (async (): Promise<InFlightOutcome> => {
    let outcome: InFlightOutcome;
    try {
      outcome = await work();
    } catch {
      outcome = { status: treatment.failure, glyph: "ERROR" };
    }
    const remaining = Math.max(0, SHOWCASE_MS - (performance.now() - t0));
    await new Promise<void>((resolve) => window.setTimeout(resolve, remaining));
    exitOrb(element);
    host.removeAttribute("aria-busy");
    if (text) text.textContent = outcome.status ?? treatment.final;
    if (glyph) glyph.replaceChildren(statusIcon(outcome.glyph ?? "OK"));
    active.delete(host);
    return outcome;
  })();

  active.set(host, { done });
  return done;
}
