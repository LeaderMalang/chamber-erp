"use client";

import { useSyncExternalStore } from "react";
import QRCode from "qrcode";

/** Crisp SVG QR code, rendered synchronously (no canvas, prints sharply). */
export function Qr({ value, size = 112, className }: { value: string; size?: number; className?: string }) {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: "M" });
  const n = modules.size;
  const q = 2; // quiet zone
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (modules.get(y, x)) d += `M${x + q} ${y + q}h1v1h-1z`;
  return (
    <svg viewBox={`0 0 ${n + q * 2} ${n + q * 2}`} width={size} height={size} className={className} shapeRendering="crispEdges" role="img" aria-label="Verification QR code">
      <rect width="100%" height="100%" fill="#fff" />
      <path d={d} fill="#0b1720" />
    </svg>
  );
}

const noop = () => () => {};
/** The site's origin on the client ("" during server render). */
export function useOrigin() {
  return useSyncExternalStore(noop, () => window.location.origin, () => "");
}
