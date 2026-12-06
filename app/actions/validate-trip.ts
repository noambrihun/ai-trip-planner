"use server";

import {
  searchCityCodes,
  type CityCodeMatch,
} from "@/lib/flights/airlabs";
import {
  buildFlightSearchLinks,
  type FlightSearchLink,
} from "@/lib/flights/search-links";
import {
  tripFields,
  validateTripForm,
  type TripFieldName,
  type TripFormErrors,
  type ValidTripForm,
} from "@/lib/validators/trip-form";
import { readClientRateLimitKey } from "@/lib/security/request-identity";

export type TripFormValues = Record<TripFieldName, string>;

export type CityChoice = CityCodeMatch;

export type TripFormState = {
  errors: TripFormErrors;
  message: string | null;
  serviceMessage: string | null;
  values: TripFormValues;
  links: FlightSearchLink[];
  originChoices: CityChoice[];
  destinationChoices: CityChoice[];
  originCityCode: string | null;
  destinationCityCode: string | null;
};

function readSubmittedValues(formData: FormData): TripFormValues {
  const values = {} as TripFormValues;

  for (const field of tripFields) {
    const value = formData.get(field);
    values[field] = typeof value === "string" ? value : "";
  }

  return values;
}

export async function submitTripDetails(
  _previous: TripFormState,
  formData: FormData,
): Promise<TripFormState> {
  const values = readSubmittedValues(formData);
  const result = validateTripForm(formData);

  if (!result.ok) {
    return emptySearchState(result.errors, values);
  }

  const rateLimitKey = await readClientRateLimitKey();
  const [originCity, destinationCity] = await Promise.all([
    resolveCity(
      result.data.origin,
      readOptionalValue(formData, "originCityCode"),
      rateLimitKey,
    ),
    resolveCity(
      result.data.destination,
      readOptionalValue(formData, "destinationCityCode"),
      rateLimitKey,
    ),
  ]);

  const errors: TripFormErrors = {};
  const serviceMessages: string[] = [];
  let originCode: string | null = null;
  let destinationCode: string | null = null;
  let originChoices: CityChoice[] = [];
  let destinationChoices: CityChoice[] = [];

  if (originCity.status === "resolved") {
    originCode = originCity.city.cityCode;
  } else if (originCity.status === "field") {
    errors.origin = [originCity.message];
    originChoices = originCity.choices;
  } else {
    serviceMessages.push(originCity.message);
  }

  if (destinationCity.status === "resolved") {
    destinationCode = destinationCity.city.cityCode;
  } else if (destinationCity.status === "field") {
    errors.destination = [destinationCity.message];
    destinationChoices = destinationCity.choices;
  } else {
    serviceMessages.push(destinationCity.message);
  }

  if (!originCode || !destinationCode || serviceMessages.length > 0) {
    return {
      errors,
      message: null,
      serviceMessage: serviceMessages[0] ?? null,
      values,
      links: [],
      originChoices,
      destinationChoices,
      originCityCode: null,
      destinationCityCode: null,
    };
  }

  return {
    errors: {},
    message: "הפרטים תקינים.",
    serviceMessage: null,
    values,
    links: buildFlightSearchLinks(tripWithCityCodes(result.data, originCode, destinationCode)),
    originChoices: [],
    destinationChoices: [],
    originCityCode: originCode,
    destinationCityCode: destinationCode,
  };
}

function emptySearchState(errors: TripFormErrors, values: TripFormValues): TripFormState {
  return {
    errors,
    message: null,
    serviceMessage: null,
    values,
    links: [],
    originChoices: [],
    destinationChoices: [],
    originCityCode: null,
    destinationCityCode: null,
  };
}

function readOptionalValue(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function tripWithCityCodes(trip: ValidTripForm, origin: string, destination: string): ValidTripForm {
  return {
    ...trip,
    origin,
    destination,
  };
}

type CityResolution =
  | { status: "resolved"; city: CityCodeMatch }
  | { status: "field"; message: string; choices: CityChoice[] }
  | { status: "service"; message: string };

async function resolveCity(
  cityName: string,
  selectedCode: string,
  rateLimitKey: string,
): Promise<CityResolution> {
  const result = await searchCityCodes(cityName, { rateLimitKey });

  if (result.ok) {
    return { status: "resolved", city: result.city };
  }

  if (result.code === "multiple") {
    const choices = result.cities ?? [];
    const chosen = choices.find((city) => city.cityCode === selectedCode.trim().toUpperCase());
    if (chosen) {
      return { status: "resolved", city: chosen };
    }

    return { status: "field", message: result.message, choices };
  }

  if (result.code === "not_found" || result.code === "invalid_query") {
    return { status: "field", message: result.message, choices: [] };
  }

  return { status: "service", message: result.message };
}
