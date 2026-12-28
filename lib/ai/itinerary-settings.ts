export const itineraryInterests = [
  { id: "food", label: "אוכל" },
  { id: "nature", label: "טבע" },
  { id: "sport", label: "ספורט" },
  { id: "culture", label: "תרבות" },
  { id: "history", label: "היסטוריה" },
  { id: "shopping", label: "קניות" },
  { id: "nightlife", label: "חיי לילה" },
  { id: "attractions", label: "אטרקציות" },
  { id: "beaches", label: "חופים" },
  { id: "museums", label: "מוזיאונים" },
  { id: "family", label: "טיולי משפחות" },
  { id: "romance", label: "רומנטיקה" },
  { id: "adventure", label: "הרפתקאות" },
  { id: "rest", label: "מנוחה" },
] as const;

export type ItineraryInterestId = (typeof itineraryInterests)[number]["id"];

export type ItineraryPlanId = "free";

export type ItineraryModelId = keyof typeof modelPrices;

export type ItinerarySettings = {
  plan: ItineraryPlanId;
  model: ItineraryModelId;
  maxDays: number;
  maxPerUserDay: number;
  maxPerMonth: number;
  maxPerIpDay: number;
  maxSearches: number;
  maxOutputTokens: number;
  monthlyBudgetUsd: number;
  searchContentTokens: number;
  promptTokenAllowance: number;
  reservationUsd: number;
  reuseDays: number;
  reasoningEffort: "low";
  searchContextSize: "low";
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  searchCallUsd: number;
  requestTimeoutMs: number;
};

export type ItinerarySettingsResult =
  | { ok: true; settings: ItinerarySettings }
  | { ok: false; message: string };

const modelPrices = {
  "gpt-6.1-terra": {
    inputPerMillionUsd: 1,
    outputPerMillionUsd: 5,
    searchCallUsd: 0.01,
  },
  "gpt-6.2-astra": {
    inputPerMillionUsd: 8,
    outputPerMillionUsd: 40,
    searchCallUsd: 0.01,
  },
} as const;

const promptTokenAllowance = 2000;
const reuseDays = 7;

export const invalidItinerarySettingsMessage = "הגדרות יצירת המסלול אינן תקינות.";

const interestIds = new Set<string>(itineraryInterests.map((interest) => interest.id));

export function isItineraryInterestId(value: string): value is ItineraryInterestId {
  return interestIds.has(value);
}

export function limitsForPlan(
  plan: ItineraryPlanId,
  settings: ItinerarySettings,
): ItinerarySettings {
  switch (plan) {
    case "free":
      return settings;
    default: {
      const unsupported: never = plan;
      return unsupported;
    }
  }
}

export function readItinerarySettings(): ItinerarySettingsResult {
  assertServerOnly();

  const model = readModel("ITINERARY_MODEL", "gpt-6.1-terra");
  const maxDays = readInteger("ITINERARY_MAX_DAYS", 14, 30);
  const development = process.env.NODE_ENV !== "production";
  const maxPerUserDay = readInteger("ITINERARY_MAX_PER_USER_DAY", development ? 20 : 5, 100);
  const maxPerMonth = readInteger("ITINERARY_MAX_PER_MONTH", 20, 10_000);
  const maxPerIpDay = readInteger("ITINERARY_MAX_PER_IP_DAY", development ? 30 : 8, 100);
  const maxSearches = readInteger("ITINERARY_MAX_SEARCHES", 16, 20);
  const maxOutputTokens = readInteger("ITINERARY_MAX_OUTPUT_TOKENS", 24_000, 128_000);
  const searchContentTokens = readInteger("ITINERARY_SEARCH_CONTENT_TOKENS", 8_000, 50_000);
  const monthlyBudgetUsd = readBudget("ITINERARY_MONTHLY_BUDGET_USD", 5, 1_000);
  const requestTimeoutMs = readInteger("ITINERARY_REQUEST_TIMEOUT_MS", 180_000, 180_000, 5_000);

  if (
    model === null ||
    maxDays === null ||
    maxPerUserDay === null ||
    maxPerMonth === null ||
    maxPerIpDay === null ||
    maxSearches === null ||
    maxOutputTokens === null ||
    searchContentTokens === null ||
    monthlyBudgetUsd === null ||
    requestTimeoutMs === null
  ) {
    return { ok: false, message: invalidItinerarySettingsMessage };
  }

  const price = modelPrices[model];
  const reservationUsd = quoteReservationUsd({
    maxSearches,
    maxOutputTokens,
    searchContentTokens,
    price,
  });

  if (!(reservationUsd > 0) || reservationUsd > monthlyBudgetUsd) {
    return { ok: false, message: invalidItinerarySettingsMessage };
  }

  return {
    ok: true,
    settings: limitsForPlan("free", {
      plan: "free",
      model,
      maxDays,
      maxPerUserDay,
      maxPerMonth,
      maxPerIpDay,
      maxSearches,
      maxOutputTokens,
      monthlyBudgetUsd,
      searchContentTokens,
      promptTokenAllowance,
      reservationUsd,
      reuseDays,
      reasoningEffort: "low",
      searchContextSize: "low",
      inputPerMillionUsd: price.inputPerMillionUsd,
      outputPerMillionUsd: price.outputPerMillionUsd,
      searchCallUsd: price.searchCallUsd,
      requestTimeoutMs,
    }),
  };
}

function quoteReservationUsd(input: {
  maxSearches: number;
  maxOutputTokens: number;
  searchContentTokens: number;
  price: (typeof modelPrices)[ItineraryModelId];
}) {
  const inputTokens = promptTokenAllowance + input.maxSearches * input.searchContentTokens;
  const amount =
    (inputTokens * input.price.inputPerMillionUsd) / 1_000_000 +
    (input.maxOutputTokens * input.price.outputPerMillionUsd) / 1_000_000 +
    input.maxSearches * input.price.searchCallUsd;
  return Math.ceil(amount * 100 - 1e-8) / 100;
}

function readModel(name: string, fallback: ItineraryModelId): ItineraryModelId | null {
  const raw = readEnvValue(name);
  if (raw === undefined) {
    return fallback;
  }

  return isModelId(raw) ? raw : null;
}

function readInteger(name: string, fallback: number, max: number, min = 1): number | null {
  const raw = readEnvValue(name);
  if (raw === undefined) {
    return fallback;
  }

  if (!/^[1-9]\d*$/.test(raw)) {
    return null;
  }

  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    return null;
  }

  return value;
}

function readBudget(name: string, fallback: number, max: number): number | null {
  const raw = readEnvValue(name);
  if (raw === undefined) {
    return fallback;
  }

  if (!/^(?:[1-9]\d*|0)(?:\.\d{1,2})?$/.test(raw)) {
    return null;
  }

  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0 || value > max) {
    return null;
  }

  return value;
}

function readEnvValue(name: string) {
  const value = process.env[name];
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function isModelId(value: string): value is ItineraryModelId {
  return Object.hasOwn(modelPrices, value);
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("הגדרות המסלול זמינות רק בצד השרת.");
  }
}
