"use server";

import {
  buildFlightSearchLinks,
  type FlightSearchLink,
} from "@/lib/flights/search-links";
import {
  tripFields,
  validateTripForm,
  type TripFieldName,
  type TripFormErrors,
} from "@/lib/validators/trip-form";

export type TripFormValues = Record<TripFieldName, string>;

export type TripFormState = {
  errors: TripFormErrors;
  message: string | null;
  values: TripFormValues;
  links: FlightSearchLink[];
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
    return { errors: result.errors, message: null, values, links: [] };
  }

  return {
    errors: {},
    message: "הפרטים תקינים.",
    values,
    links: buildFlightSearchLinks(result.data),
  };
}
