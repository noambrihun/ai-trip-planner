export const citySearchLimit = 30;
export const citySearchWindowMs = 10 * 60 * 1000;
export const tripSaveLimit = 5;
export const tripSaveWindowMs = 60 * 60 * 1000;
export const cityCodeCacheTtlMs = 24 * 60 * 60 * 1000;
export const missingCityCacheTtlMs = 60 * 60 * 1000;
const defaultMonthlyAirLabsLimit = 1000;

export function airLabsMonthlyLimit() {
  const raw = process.env.AIRLABS_MONTHLY_LIMIT;
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return defaultMonthlyAirLabsLimit;
  }

  const normalized = raw.trim().toLowerCase();
  if (normalized === "off") {
    return null;
  }

  const parsed = Number(normalized);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return defaultMonthlyAirLabsLimit;
  }

  return parsed;
}

export function isCityCodeCacheEnabled() {
  const raw = process.env.CITY_CODE_CACHE_ENABLED;
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return true;
  }

  const normalized = raw.trim().toLowerCase();
  return normalized !== "false" && normalized !== "0" && normalized !== "off";
}
