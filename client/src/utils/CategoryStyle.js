// Shared icon/color fallbacks for categories (same logic as the Categories page)
export const COLORS = [
  "#2563EB", "#38BDF8", "#34D399", "#F59E0B", "#F87171", "#F472B6",
  "#A78BFA", "#14B8A6", "#FB923C", "#94A3B8",
];

const DEFAULT_ICONS = [
  [/food|dining|grocer|restaurant/i, "🍔"],
  [/transport|fuel|travel|taxi/i, "🚗"],
  [/shop/i, "🛒"],
  [/bill|utilit|electric/i, "🧾"],
  [/entertain|movie/i, "🎬"],
  [/health|medic/i, "💊"],
  [/salary/i, "💼"],
  [/freelance/i, "💻"],
  [/business/i, "🏢"],
  [/rent|home|house/i, "🏠"],
  [/educat|school/i, "🎓"],
];

const hash = (s) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v || "");

export const iconFor = (c) => c?.icon || DEFAULT_ICONS.find(([re]) => re.test(c?.name || ""))?.[1] || "🏷️";
export const colorFor = (c) => (isHex(c?.color) ? c.color : COLORS[hash(c?.name || "") % COLORS.length]);
export const tint = (hex, alpha = 0.18) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};