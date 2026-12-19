import type { ItineraryModelUsage } from "@/lib/ai/openai-responses";
import type { ItinerarySettings } from "@/lib/ai/itinerary-settings";

export function usdToCents(amountUsd: number) {
  return Math.round(amountUsd * 100);
}

export function reservationCentsFor(settings: ItinerarySettings) {
  return usdToCents(settings.reservationUsd);
}

export function budgetCentsFor(settings: ItinerarySettings) {
  return usdToCents(settings.monthlyBudgetUsd);
}

export function estimateUsageCents(usage: ItineraryModelUsage, settings: ItinerarySettings) {
  const amountUsd =
    (usage.inputTokens * settings.inputPerMillionUsd) / 1_000_000 +
    (usage.outputTokens * settings.outputPerMillionUsd) / 1_000_000 +
    usage.webSearchRequests * settings.searchCallUsd;
  return Math.ceil(amountUsd * 100 - 1e-8);
}

export function conservativeChargeCents(
  usage: ItineraryModelUsage | null,
  settings: ItinerarySettings,
  reservedCents: number,
) {
  if (!usage || !hasMeasuredUsage(usage)) {
    return reservedCents;
  }

  return Math.max(estimateUsageCents(usage, settings), 0);
}

function hasMeasuredUsage(usage: ItineraryModelUsage) {
  return (
    usage.inputTokens > 0 ||
    usage.outputTokens > 0 ||
    usage.totalTokens > 0 ||
    usage.webSearchRequests > 0
  );
}
