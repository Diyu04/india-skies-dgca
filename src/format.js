const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export function formatCompact(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/A";
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return Math.round(value).toLocaleString("en-IN");
}

export function formatExact(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/A";
  return Math.round(value).toLocaleString("en-US");
}

export function formatPct(value, digits = 1, signed = false) {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/A";
  const prefix = signed && value > 0 ? "+" : "";
  return `${prefix}${Number(value).toFixed(digits)}%`;
}

export function formatMonth(ym) {
  if (!ym || typeof ym !== "string" || !ym.includes("-")) return ym || "";
  const [yr, mo] = ym.split("-");
  const idx = parseInt(mo, 10) - 1;
  if (idx < 0 || idx > 11) return ym;
  return `${MONTH_NAMES[idx]} ${yr}`;
}

export function formatDateIso(isoDate) {
  if (!isoDate || typeof isoDate !== "string") return "";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const idx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  if (idx < 0 || idx > 11 || Number.isNaN(day)) return isoDate;
  return `${day} ${MONTH_NAMES[idx]} ${parts[0]}`;
}

export { MONTH_NAMES };
