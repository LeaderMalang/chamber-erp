import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...v: ClassValue[]) => twMerge(clsx(v));

/** Rs. 1,250,000 */
export const rs = (n: number) => `Rs. ${Math.round(n).toLocaleString("en-PK")}`;

/** Rs. 1.25M / Rs. 450K — for tiles */
export const rsShort = (n: number) =>
  n >= 1_000_000 ? `Rs. ${(n / 1_000_000).toFixed(n >= 10_000_000 ? 1 : 2)}M` : n >= 10_000 ? `Rs. ${Math.round(n / 1000)}K` : rs(n);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 17 Dec 2026 — timezone-proof (parses the ISO date string directly). */
export const date = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};

export const monthLabel = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS[m - 1]} ${String(y).slice(2)}`;
};

export const initials = (name: string) =>
  name
    .replace(/\(.*?\)/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
