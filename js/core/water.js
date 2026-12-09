// Water is shown in ounces but stored in ml (days[key].waterMl), so older data keeps working.
export const ML_PER_OZ = 29.5735;
export const QUICK_OZ = [4, 8, 12, 16, 20];
export const DEFAULT_GOAL_OZ = 100;

export const mlToOz = (ml) => ml / ML_PER_OZ;
// Rounded to 0.01 ml so adding 8 oz twelve and a half times lands exactly on 100 oz.
export const ozToMl = (oz) => Math.round(oz * ML_PER_OZ * 100) / 100;
export const fmtOz = (ml) => String(Math.round(mlToOz(ml) * 10) / 10);

export function fillFraction(ml, targetMl) {
  if (!(targetMl > 0)) return 0;
  return Math.max(0, Math.min(1, ml / targetMl));
}

// "12", "12.5", "12,5" -> 12.5; anything else -> null
export function parseOz(text) {
  const n = Number(String(text).trim().replace(',', '.'));
  return Number.isFinite(n) && n > 0 && n <= 200 ? n : null;
}
