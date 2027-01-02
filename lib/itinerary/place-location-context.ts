import type { ItineraryActivity } from "@/lib/validators/itinerary-response";
import type { PlaceSearchContext } from "@/lib/google-maps/place-types";

const cityAliasGroups = [
  ["פריז", "paris"],
  ["אתונה", "athens", "athina"],
  ["רומא", "rome", "roma"],
  ["ברצלונה", "barcelona"],
  ["לונדון", "london"],
  ["מדריד", "madrid"],
  ["ברלין", "berlin"],
  ["וינה", "vienna", "wien"],
  ["אמסטרדם", "amsterdam"],
  ["ליסבון", "lisbon", "lisboa"],
  ["פורטו", "porto", "oporto"],
  ["פראג", "prague", "praha"],
  ["בודפשט", "budapest"],
  ["ניויורק", "new york"],
  ["טוקיו", "tokyo"],
  ["בנגקוק", "bangkok"],
] as const;

const neighborhoodHints = [
  "אזור",
  "שכונת",
  "שכונה",
  "רובע",
  "ליד",
  "מרכז",
  "downtown",
  "district",
  "quarter",
  "near",
];

const isoRegionCodes = [
  "AD","AE","AF","AG","AL","AM","AO","AR","AT","AU","AZ","BA","BB","BD","BE","BF","BG","BH","BI","BJ",
  "BN","BO","BR","BS","BT","BW","BY","BZ","CA","CD","CF","CG","CH","CI","CL","CM","CN","CO","CR","CU",
  "CV","CY","CZ","DE","DJ","DK","DM","DO","DZ","EC","EE","EG","ER","ES","ET","FI","FJ","FM","FR","GA",
  "GB","GD","GE","GH","GM","GN","GQ","GR","GT","GW","GY","HN","HR","HT","HU","ID","IE","IL","IN","IQ",
  "IR","IS","IT","JM","JO","JP","KE","KG","KH","KI","KM","KN","KP","KR","KW","KZ","LA","LB","LC","LI",
  "LK","LR","LS","LT","LU","LV","LY","MA","MC","MD","ME","MG","MH","MK","ML","MM","MN","MR","MT","MU",
  "MV","MW","MX","MY","MZ","NA","NE","NG","NI","NL","NO","NP","NR","NZ","OM","PA","PE","PG","PH","PK",
  "PL","PT","PW","PY","QA","RO","RS","RU","RW","SA","SB","SC","SD","SE","SG","SI","SK","SL","SM","SN",
  "SO","SR","SS","ST","SV","SY","SZ","TD","TG","TH","TJ","TL","TM","TN","TO","TR","TT","TV","TW","TZ",
  "UA","UG","US","UY","UZ","VA","VC","VE","VN","VU","WS","YE","ZA","ZM","ZW",
] as const;

export type ResolvedPlaceContext = PlaceSearchContext & {
  city: string | null;
  countryName: string | null;
};

export function resolveTripPlaceContext(destination: string, countryCode: string | null = null): ResolvedPlaceContext {
  const countryFromDestination = detectCountry(destination);
  const country = countryFromDestination ?? (countryCode ? countryFromCode(countryCode) : null);
  const city = countryFromDestination ? null : destination.trim() || null;
  return {
    destination,
    countryCode: country?.code ?? countryCode,
    countryName: country?.name ?? null,
    city,
  };
}

export function resolveActivityPlaceContext(
  activity: Pick<ItineraryActivity, "area" | "title" | "originalName">,
  trip: ResolvedPlaceContext,
): ResolvedPlaceContext {
  const areaCity = detectCity(activity.area) ?? detectCity(activity.originalName) ?? detectCity(activity.title);
  const city = areaCity ?? trip.city;
  return {
    ...trip,
    city,
  };
}

export function locationNeedles(context: ResolvedPlaceContext) {
  const values = [
    context.city,
    context.countryName,
    context.destination,
    context.countryCode,
    ...aliasesFor(context.city),
    ...aliasesFor(context.countryName),
    ...aliasesFor(context.destination),
  ];
  return uniqueNormalized(values);
}

export function cityNeedles(city: string | null) {
  if (!city) {
    return [];
  }
  return uniqueNormalized([city, ...aliasesFor(city)]);
}

export function countryNeedles(context: ResolvedPlaceContext) {
  return uniqueNormalized([
    context.countryName,
    context.countryCode,
    ...aliasesFor(context.countryName),
    ...countryNamesForCode(context.countryCode),
  ]);
}

function detectCountry(value: string | null) {
  if (!value) {
    return null;
  }
  const normalized = normalizePlace(value);
  for (const code of isoRegionCodes) {
    const names = countryNamesForCode(code);
    if (names.some((name) => normalizePlace(name) === normalized)) {
      return { code, name: value.trim() };
    }
  }
  return null;
}

function countryFromCode(countryCode: string) {
  const code = countryCode.trim().toUpperCase();
  const names = countryNamesForCode(code);
  return names.length > 0 ? { code, name: names[0] ?? code } : null;
}

function countryNamesForCode(countryCode: string | null) {
  if (!countryCode) {
    return [];
  }
  const code = countryCode.trim().toUpperCase();
  return uniqueNormalized([
    code,
    displayRegion(code, "en"),
    displayRegion(code, "he"),
  ]);
}

function displayRegion(code: string, locale: string) {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? "";
  } catch {
    return "";
  }
}

function detectCity(value: string | null) {
  if (!value) {
    return null;
  }
  const normalized = normalizePlace(value);
  if (!normalized || neighborhoodHints.some((hint) => normalized.includes(normalizePlace(hint)))) {
    const known = cityAliasGroups.find((group) => group.some((alias) => normalized.includes(normalizePlace(alias))));
    return known?.[0] ?? null;
  }
  const known = cityAliasGroups.find((group) => group.some((alias) => normalizePlace(alias) === normalized));
  return known?.[0] ?? null;
}

function aliasesFor(value: string | null) {
  if (!value) {
    return [];
  }
  const normalized = normalizePlace(value);
  const city = cityAliasGroups.find((group) => group.some((alias) => normalizePlace(alias) === normalized));
  if (city) {
    return [...city];
  }
  const country = detectCountry(value);
  return country ? countryNamesForCode(country.code) : [];
}

function uniqueNormalized(values: Array<string | null | undefined>) {
  return [...new Set(values.map((value) => value?.trim() ?? "").filter(Boolean))];
}

export function normalizePlace(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
