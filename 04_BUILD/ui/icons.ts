import "./icons.css";
import { decodeStatus, type StatusValue } from "../contracts/evidence-vocabulary";

const SVG_NS = "http://www.w3.org/2000/svg";

export type IconName =
  | "brand"
  | "chip"
  | "mode-live"
  | "mode-offline"
  | "analyze"
  | "source-url"
  | "caret"
  | "copy"
  | "copy-all"
  | "signal-photo-reuse"
  | "signal-seller-account-age"
  | "signal-pressure-language"
  | "signal-photo-scope"
  | "unknown"
  | "ghost-dom"
  | "price-past"
  | "download"
  | "print"
  | "retry"
  | "ledger"
  | "memo"
  | "status-ok"
  | "status-unknown"
  | "status-timeout"
  | "status-error"
  | "status-reserved";

export type IconSize = 16 | 24 | 32;

const GLYPHS: Readonly<Record<IconName, readonly string[]>> = {
  brand: ["M3 6h7l2 2h9v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z", "M3 11h18", "M17 15h.01"],
  chip: ["M5 4h9l5 5v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z", "M14 4v5h5", "M8 13h6"],
  "mode-live": ["M12 12h.01", "M8.5 8.5a5 5 0 0 0 0 7", "M15.5 8.5a5 5 0 0 1 0 7", "M5.5 5.5a9 9 0 0 0 0 13", "M18.5 5.5a9 9 0 0 1 0 13"],
  "mode-offline": ["M4 7h16v3H4z", "M4 12h16v3H4z", "M4 17h10v3H4z"],
  analyze: ["M4 6h6l2 2h8v11H4z", "M9 14h6", "M13 11l3 3-3 3"],
  "source-url": ["M5 3h11l3 3v15H5z", "M16 3v3h3", "M8 11h8", "M8 15h5", "M17 18h.01"],
  caret: ["M6 9l6 6 6-6"],
  copy: ["M9 4h10v13H9z", "M5 8H4v12h12v-1"],
  "copy-all": ["M10 3h9v11h-9z", "M7 6H6v11h11", "M4 9H3v11h11", "M9 19h10"],
  "signal-photo-reuse": ["M7 4h11v11H7z", "M4 7v12h12", "M9 12l2-2 3 3 2-2 2 2"],
  "signal-seller-account-age": ["M5 5h11l3 3v12H5z", "M16 5v3h3", "M5 10h14", "M9 3v4", "M15 3v4"],
  "signal-pressure-language": ["M4 5h16v11H9l-5 4z", "M8 9h8", "M8 12h8", "M8 15h5"],
  "signal-photo-scope": ["M4 9V5h4", "M20 9V5h-4", "M4 15v4h4", "M20 15v4h-4", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"],
  unknown: ["M12 4L21 20H3z"],
  "ghost-dom": ["M12 3L3 8l9 5 9-5z", "M3 14l9 5 9-5", "M8 8h8v2H8z"],
  "price-past": ["M12 3a9 9 0 1 1-9 9", "M3 12V7", "M3 7h5", "M12 7v5l3 2"],
  download: ["M12 4v11", "M8 11l4 4 4-4", "M4 18v2h16v-2"],
  print: ["M7 9V4h10v5", "M7 18H5a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2", "M7 15h10v5H7z"],
  retry: ["M20 11a8 8 0 1 0-2.5 6", "M20 4v6h-6"],
  ledger: ["M6 3h12v18l-3-2-3 2-3-2-3 2z", "M9 8h6", "M9 12h6", "M9 16h4"],
  memo: ["M5 3h10l4 4v14H5z", "M15 3v4h4", "M8 12h8", "M8 16h6"],
  "status-ok": ["M9 9h6v6H9z"],
  "status-unknown": ["M12 5L20 19H4z"],
  "status-timeout": ["M6 4h12", "M6 20h12", "M7 4l10 16", "M17 4L7 20"],
  "status-error": ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M9 9l6 6", "M15 9l-6 6"],
  "status-reserved": ["M6 6h12v12H6z"],
};

export function icon(name: IconName, size: IconSize = 16, stroke: 1.5 | 2 = 1.5, extraClass = ""): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", String(stroke));
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.setAttribute("class", `ui-icon ui-icon--${name}${extraClass.length > 0 ? ` ${extraClass}` : ""}`);
  for (const d of GLYPHS[name]) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

const STATUS_GLYPH: Readonly<Record<StatusValue, IconName>> = {
  OK: "status-ok",
  UNKNOWN: "status-unknown",
  TIMEOUT: "status-timeout",
  ERROR: "status-error",
  RESERVED: "status-reserved",
};

export function statusIcon(status: string, size: IconSize = 16): SVGSVGElement {
  return icon(STATUS_GLYPH[decodeStatus(status).value], size);
}

export const SIGNAL_ICON: Readonly<Record<string, IconName>> = {
  "photo-reuse": "signal-photo-reuse",
  "seller-account-age": "signal-seller-account-age",
  "pressure-language": "signal-pressure-language",
  "photo-scope": "signal-photo-scope",
};
