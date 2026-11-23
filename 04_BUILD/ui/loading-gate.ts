import { exitOrb } from "./orb";

export const SHOWCASE_MS = 5000;

export interface LoadingGate {
  settle(finalText: string, onTeardown?: () => void): void;
}

interface GateOptions {
  readonly orb: HTMLElement;
  readonly status: HTMLElement;
  readonly loadingText: string;
  readonly mount: (orb: HTMLElement) => void;
}

const active = new WeakMap<HTMLElement, LoadingGate>();

export function beginLoading(host: HTMLElement, options: GateOptions): LoadingGate {
  const existing = active.get(host);
  if (existing) return existing;

  const t0 = performance.now();
  host.setAttribute("aria-busy", "true");
  options.status.textContent = options.loadingText;
  options.mount(options.orb);

  let settled = false;
  const handle: LoadingGate = {
    settle(finalText: string, onTeardown?: () => void): void {
      if (settled) return;
      settled = true;
      const remaining = Math.max(0, SHOWCASE_MS - (performance.now() - t0));
      window.setTimeout(() => {
        exitOrb(options.orb);
        host.removeAttribute("aria-busy");
        options.status.textContent = finalText;
        active.delete(host);
        onTeardown?.();
      }, remaining);
    },
  };

  active.set(host, handle);
  return handle;
}

export function gateActive(host: HTMLElement): boolean {
  return active.has(host);
}
