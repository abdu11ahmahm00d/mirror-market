import "./orb.css";

export type OrbVariant = "field" | "paper";
export type OrbSize = 40 | 48 | 64;

let sequence = 0;

export function orb(variant: OrbVariant, size: OrbSize): HTMLElement {
  sequence += 1;
  const id = `fluid-orb-${sequence}`;
  const host = document.createElement("span");
  host.className = `fluid-orb fluid-orb--${variant} fluid-orb--${size}`;
  host.setAttribute("aria-hidden", "true");
  host.setAttribute("focusable", "false");
  host.dataset.phase = "enter";
  host.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
<defs>
<clipPath id="${id}-clip"><circle cx="32" cy="32" r="29"/></clipPath>
<filter id="${id}-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5"/></filter>
<linearGradient id="${id}-grad" x1="0" y1="0" x2="1" y2="1"><stop class="orb-stop-a" offset="0%"/><stop class="orb-stop-b" offset="34%"/><stop class="orb-stop-c" offset="68%"/><stop class="orb-stop-d" offset="100%"/></linearGradient>
</defs>
<circle class="orb-base" cx="32" cy="32" r="29"/>
<g clip-path="url(#${id}-clip)" filter="url(#${id}-blur)">
<g class="orb-flow-a"><path class="orb-blob" fill="url(#${id}-grad)" d="M32 8 C44 8 50 18 45 28 C40 38 26 38 21 28 C16 18 22 8 32 8 Z"/></g>
<g class="orb-flow-b"><path class="orb-blob" fill="url(#${id}-grad)" d="M30 42 C42 39 51 46 48 56 C45 65 32 65 26 56 C21 48 22 45 30 42 Z"/><path class="orb-blob" fill="url(#${id}-grad)" d="M15 30 C19 20 28 20 32 28 C36 36 28 45 18 43 C10 41 11 37 15 30 Z"/></g>
</g>
<circle class="orb-core" cx="32" cy="32" r="7"/>
<circle class="orb-ring" cx="32" cy="32" r="27.5"/>
</svg>`;
  return host;
}

export function exitOrb(element: HTMLElement): void {
  element.dataset.exit = "true";
  window.setTimeout(() => element.remove(), 150);
}
