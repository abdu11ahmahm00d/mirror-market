type PointerLikeEvent = MouseEvent | PointerEvent;

const CONTROL_SELECTOR = "button, summary, [role='button']";

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function nearestControl(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  return target.closest<HTMLElement>(CONTROL_SELECTOR);
}

export function setPointerOrigin(host: HTMLElement, event: PointerLikeEvent): void {
  const rect = host.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  const x = clampPercent(((event.clientX - rect.left) / rect.width) * 100);
  const y = clampPercent(((event.clientY - rect.top) / rect.height) * 100);
  host.style.setProperty("--origin-x", `${x}%`);
  host.style.setProperty("--origin-y", `${y}%`);
  host.style.transformOrigin = `${x}% ${y}%`;
}

export function clearPointerOrigin(host: HTMLElement): void {
  host.style.removeProperty("--origin-x");
  host.style.removeProperty("--origin-y");
  host.style.removeProperty("transform-origin");
}

export function installUniversalPress(): void {
  document.addEventListener(
    "pointerdown",
    (event: PointerEvent) => {
      const control = nearestControl(event.target);
      if (control) setPointerOrigin(control, event);
    },
    true
  );

  document.addEventListener(
    "click",
    (event: MouseEvent) => {
      const control = nearestControl(event.target);
      if (!control) return;
      if (event.detail === 0) {
        clearPointerOrigin(control);
      } else {
        setPointerOrigin(control, event);
      }
    },
    true
  );

  document.addEventListener(
    "keydown",
    (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const control = nearestControl(event.target);
      if (control) clearPointerOrigin(control);
    },
    true
  );
}
