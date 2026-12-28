import { itineraryInterests, readItinerarySettings } from "../lib/ai/itinerary-settings.ts";
import { validateItineraryRequest } from "../lib/validators/itinerary-request.ts";
import { validateTripForm } from "../lib/validators/trip-form.ts";

const names = [
  "ITINERARY_MODEL",
  "ITINERARY_MAX_DAYS",
  "ITINERARY_MAX_PER_USER_DAY",
  "ITINERARY_MAX_PER_MONTH",
  "ITINERARY_MAX_PER_IP_DAY",
  "ITINERARY_MAX_SEARCHES",
  "ITINERARY_MAX_OUTPUT_TOKENS",
  "ITINERARY_SEARCH_CONTENT_TOKENS",
  "ITINERARY_MONTHLY_BUDGET_USD",
  "ITINERARY_REQUEST_TIMEOUT_MS",
];

const previous = new Map(names.map((name) => [name, process.env[name]]));
const previousNodeEnv = process.env.NODE_ENV;

function restoreEnv() {
  for (const name of names) {
    const value = previous.get(name);
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
}

function clearEnv() {
  for (const name of names) {
    delete process.env[name];
  }
}

function setNodeEnv(value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) {
    delete env.NODE_ENV;
  } else {
    env.NODE_ENV = value;
  }
}

function form(days: number, interests: string[]) {
  const data = new FormData();
  data.set("destination", "אתונה");
  data.set("origin", "תל אביב");
  data.set("departureDate", "2027-06-01");
  const returnDate = new Date(2027, 5, 1);
  returnDate.setDate(returnDate.getDate() + days - 1);
  const month = String(returnDate.getMonth() + 1).padStart(2, "0");
  const day = String(returnDate.getDate()).padStart(2, "0");
  data.set("returnDate", `${returnDate.getFullYear()}-${month}-${day}`);
  data.set("travelers", "2");
  data.set("budget", "4000");
  for (const interest of interests) {
    data.append("interests", interest);
  }
  return data;
}

try {
  clearEnv();
  setNodeEnv("production");
  const defaults = readItinerarySettings();
  setNodeEnv("development");
  const developmentDefaults = readItinerarySettings();
  process.env.ITINERARY_MAX_PER_USER_DAY = "7";
  process.env.ITINERARY_MAX_PER_IP_DAY = "9";
  const overridden = readItinerarySettings();
  delete process.env.ITINERARY_MAX_PER_USER_DAY;
  delete process.env.ITINERARY_MAX_PER_IP_DAY;
  setNodeEnv("production");
  process.env.ITINERARY_MAX_DAYS = "0";
  const zeroDays = readItinerarySettings();
  process.env.ITINERARY_MAX_DAYS = "40";
  const hugeDays = readItinerarySettings();
  process.env.ITINERARY_MAX_DAYS = "";
  const blankDays = readItinerarySettings();
  delete process.env.ITINERARY_MAX_DAYS;
  process.env.ITINERARY_MODEL = "gpt-6.2-astra";
  const astra = readItinerarySettings();
  delete process.env.ITINERARY_MODEL;
  process.env.ITINERARY_MODEL = "not-a-model";
  const badModel = readItinerarySettings();
  delete process.env.ITINERARY_MODEL;
  process.env.ITINERARY_MONTHLY_BUDGET_USD = "0.20";
  const lowBudget = readItinerarySettings();
  delete process.env.ITINERARY_MONTHLY_BUDGET_USD;
  process.env.ITINERARY_MAX_DAYS = "10";
  const tenDays = readItinerarySettings();
  delete process.env.ITINERARY_MAX_DAYS;

  const allInterests = itineraryInterests.map((interest) => interest.id);
  const accepted = validateItineraryRequest(form(14, [...allInterests]));
  const tooLong = validateItineraryRequest(form(15, ["food"]));
  const missingInterests = validateItineraryRequest(form(3, []));
  const duplicate = validateItineraryRequest(form(3, ["food", "food"]));
  const unknown = validateItineraryRequest(form(3, ["hiking"]));
  const flightForm = form(14, [...allInterests]);
  const flight = validateTripForm(flightForm);

  const report = {
    defaults:
      defaults.ok &&
      defaults.settings.model === "gpt-6.1-terra" &&
      defaults.settings.maxDays === 14 &&
      defaults.settings.maxPerUserDay === 5 &&
      defaults.settings.maxPerMonth === 20 &&
      defaults.settings.maxPerIpDay === 8 &&
      developmentDefaults.ok &&
      developmentDefaults.settings.maxPerUserDay === 20 &&
      developmentDefaults.settings.maxPerIpDay === 30 &&
      developmentDefaults.settings.maxPerMonth === 20 &&
      developmentDefaults.settings.monthlyBudgetUsd === 5 &&
      overridden.ok &&
      overridden.settings.maxPerUserDay === 7 &&
      overridden.settings.maxPerIpDay === 9 &&
      overridden.settings.monthlyBudgetUsd === 5 &&
      defaults.settings.maxSearches === 16 &&
      defaults.settings.maxOutputTokens === 24000 &&
      defaults.settings.monthlyBudgetUsd === 5 &&
      defaults.settings.reservationUsd === 0.41 &&
      defaults.settings.requestTimeoutMs === 180_000 &&
      defaults.settings.plan === "free",
    invalidRejected:
      !zeroDays.ok && !hugeDays.ok && !badModel.ok && !lowBudget.ok,
    blankUsesDefault: blankDays.ok && blankDays.settings.maxDays === 14,
    astraReservation: astra.ok && astra.settings.reservationUsd === 2.16,
    tenDays: tenDays.ok && tenDays.settings.maxDays === 10,
    allInterests: accepted.ok && accepted.data.days === 14 && accepted.data.interests.length === 14,
    fifteenRejected: !tooLong.ok && tooLong.errors.returnDate?.[0]?.includes("14"),
    interestsRequired: !missingInterests.ok && Boolean(missingInterests.errors.interests?.length),
    duplicateRejected: !duplicate.ok,
    unknownRejected: !unknown.ok,
    flightUnaffected: flight.ok,
  };

  console.log(JSON.stringify(report));
  if (Object.values(report).some((value) => value !== true)) {
    process.exitCode = 1;
  }
} finally {
  restoreEnv();
  setNodeEnv(previousNodeEnv);
}
