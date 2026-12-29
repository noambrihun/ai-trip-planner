"use client";

import { useActionState, useState, type ReactNode } from "react";
import {
  saveTripDetails,
  type SaveTripState,
} from "@/app/actions/save-trip";
import {
  submitTripDetails,
  type CityChoice,
  type TripFormState,
  type TripFormValues,
} from "@/app/actions/validate-trip";
import type { FlightSearchLink } from "@/lib/flights/search-links";
import { Container } from "@/components/layout/Container";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { tripFields, type TripFieldName } from "@/lib/validators/trip-form";

type InterestChoice = {
  id: string;
  label: string;
};

const emptyValues: TripFormValues = {
  destination: "",
  origin: "",
  departureDate: "",
  returnDate: "",
  travelers: "",
  budget: "",
};

const initialState: TripFormState = {
  errors: {},
  message: null,
  serviceMessage: null,
  values: emptyValues,
  links: [],
  originChoices: [],
  destinationChoices: [],
  originCityCode: null,
  destinationCityCode: null,
};

const initialSaveState: SaveTripState = {
  ok: null,
  message: null,
  values: null,
};

const fieldClassName =
  "h-11 w-full rounded-xl bg-mist px-3 text-navy ring-1 ring-line";

export function TripForm({
  interests,
  maxItineraryDays,
}: {
  interests: readonly InterestChoice[];
  maxItineraryDays: number | null;
}) {
  const [state, action, pending] = useActionState(
    submitTripDetails,
    initialState,
  );
  const [saveState, saveAction, savePending] = useActionState(
    saveTripDetails,
    initialSaveState,
  );
  const [values, setValues] = useState(state.values);
  const [submittedValues, setSubmittedValues] = useState(state.values);
  const [originCityCode, setOriginCityCode] = useState("");
  const [destinationCityCode, setDestinationCityCode] = useState("");
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);

  if (state.values !== submittedValues) {
    setSubmittedValues(state.values);
    setValues(state.values);
  }

  if (
    originCityCode !== "" &&
    !state.originChoices.some((city) => city.cityCode === originCityCode)
  ) {
    setOriginCityCode("");
  }

  if (
    destinationCityCode !== "" &&
    !state.destinationChoices.some((city) => city.cityCode === destinationCityCode)
  ) {
    setDestinationCityCode("");
  }

  function toggleInterest(id: string) {
    setSelectedInterests((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function updateValue(field: TripFieldName, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (field === "origin") {
      setOriginCityCode("");
    }
    if (field === "destination") {
      setDestinationCityCode("");
    }
  }

  const detailsMatch = sameValues(values, state.values);
  const originChoices = detailsMatch ? state.originChoices : [];
  const destinationChoices = detailsMatch ? state.destinationChoices : [];
  const showLinks = !pending && detailsMatch && state.links.length > 0;
  const serviceMessage = !pending && detailsMatch ? state.serviceMessage : null;
  const saveMessage =
    showLinks && saveState.values && sameValues(saveState.values, state.values)
      ? saveState.message
      : null;

  return (
    <section id="plan" className="scroll-mt-24 py-16 sm:py-24">
      <Container>
        <Card>
          <h2 className="text-3xl font-semibold text-navy">פרטי הטיול</h2>
          <form action={action} className="mt-8 grid gap-5" noValidate>
            <Field
              id="destination"
              label="יעד"
              errors={
                values.destination === state.values.destination
                  ? state.errors.destination
                  : undefined
              }
            >
              <input
                id="destination"
                name="destination"
                type="text"
                autoComplete="off"
                value={values.destination}
                onChange={(event) =>
                  updateValue("destination", event.target.value)
                }
                aria-invalid={Boolean(
                  values.destination === state.values.destination &&
                    state.errors.destination?.length,
                )}
                aria-describedby={describedBy(
                  "destination",
                  values.destination === state.values.destination
                    ? state.errors.destination
                    : undefined,
                )}
                className={fieldClassName}
              />
              <CitySelect
                name="destinationCityCode"
                label="בחירת היעד"
                cities={destinationChoices}
                value={destinationCityCode}
                onChange={setDestinationCityCode}
              />
            </Field>
            <Field
              id="origin"
              label="עיר יציאה"
              errors={
                values.origin === state.values.origin ? state.errors.origin : undefined
              }
            >
              <input
                id="origin"
                name="origin"
                type="text"
                autoComplete="off"
                value={values.origin}
                onChange={(event) => updateValue("origin", event.target.value)}
                aria-invalid={Boolean(
                  values.origin === state.values.origin && state.errors.origin?.length,
                )}
                aria-describedby={describedBy(
                  "origin",
                  values.origin === state.values.origin ? state.errors.origin : undefined,
                )}
                className={fieldClassName}
              />
              <CitySelect
                name="originCityCode"
                label="בחירת עיר היציאה"
                cities={originChoices}
                value={originCityCode}
                onChange={setOriginCityCode}
              />
            </Field>
            <Field
              id="departureDate"
              label="תאריך יציאה"
              errors={state.errors.departureDate}
            >
              <input
                id="departureDate"
                name="departureDate"
                type="date"
                dir="ltr"
                value={values.departureDate}
                onChange={(event) =>
                  updateValue("departureDate", event.target.value)
                }
                aria-invalid={Boolean(state.errors.departureDate?.length)}
                aria-describedby={describedBy(
                  "departureDate",
                  state.errors.departureDate,
                )}
                className={fieldClassName}
              />
            </Field>
            <Field
              id="returnDate"
              label="תאריך חזרה"
              errors={state.errors.returnDate}
            >
              <input
                id="returnDate"
                name="returnDate"
                type="date"
                dir="ltr"
                value={values.returnDate}
                onChange={(event) =>
                  updateValue("returnDate", event.target.value)
                }
                aria-invalid={Boolean(state.errors.returnDate?.length)}
                aria-describedby={describedBy(
                  "returnDate",
                  state.errors.returnDate,
                )}
                className={fieldClassName}
              />
            </Field>
            <Field
              id="travelers"
              label="מספר נוסעים"
              errors={state.errors.travelers}
            >
              <input
                id="travelers"
                name="travelers"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                dir="ltr"
                value={values.travelers}
                onChange={(event) =>
                  updateValue("travelers", event.target.value)
                }
                aria-invalid={Boolean(state.errors.travelers?.length)}
                aria-describedby={describedBy(
                  "travelers",
                  state.errors.travelers,
                )}
                className={fieldClassName}
              />
            </Field>
            <Field id="budget" label="תקציב" errors={state.errors.budget}>
              <input
                id="budget"
                name="budget"
                type="number"
                min={1}
                step="any"
                inputMode="decimal"
                dir="ltr"
                value={values.budget}
                onChange={(event) => updateValue("budget", event.target.value)}
                aria-invalid={Boolean(state.errors.budget?.length)}
                aria-describedby={describedBy("budget", state.errors.budget)}
                className={fieldClassName}
              />
            </Field>
            <InterestPicker
              interests={interests}
              selected={selectedInterests}
              maxItineraryDays={maxItineraryDays}
              onToggle={toggleInterest}
            />
            <div>
              <Button type="submit" disabled={pending} aria-busy={pending}>
                {pending ? <SearchSpinner /> : null}
                {pending ? "מחפש טיסות..." : "בדיקת הפרטים"}
              </Button>
            </div>
            {showLinks && state.message ? (
              <p role="status" className="text-sm font-medium text-navy">
                {state.message}
              </p>
            ) : null}
            {serviceMessage ? (
              <p role="alert" className="text-sm font-medium text-red-600">
                {serviceMessage}
              </p>
            ) : null}
          </form>
          {showLinks ? (
            <form action={saveAction} className="mt-5">
              {tripFields.map((field) => (
                <input key={field} type="hidden" name={field} value={state.values[field]} />
              ))}
              <input type="hidden" name="originCityCode" value={state.originCityCode ?? ""} />
              <input
                type="hidden"
                name="destinationCityCode"
                value={state.destinationCityCode ?? ""}
              />
              <Button
                type="submit"
                variant="secondary"
                disabled={savePending}
                aria-busy={savePending}
              >
                {savePending ? <SearchSpinner /> : null}
                {savePending ? "שומר טיול..." : "שמור טיול"}
              </Button>
              {saveMessage ? (
                <p
                  role={saveState.ok ? "status" : "alert"}
                  className={`mt-3 text-sm font-medium ${saveState.ok ? "text-navy" : "text-red-600"}`}
                >
                  {saveMessage}
                </p>
              ) : null}
            </form>
          ) : null}
          {showLinks ? <FlightSearchLinks links={state.links} /> : null}
        </Card>
      </Container>
    </section>
  );
}

function InterestPicker({
  interests,
  selected,
  maxItineraryDays,
  onToggle,
}: {
  interests: readonly InterestChoice[];
  selected: readonly string[];
  maxItineraryDays: number | null;
  onToggle: (id: string) => void;
}) {
  return (
    <fieldset aria-describedby="interests-note">
      <legend className="text-sm font-medium text-navy">תחומי עניין</legend>
      <p id="interests-note" className="mt-2 text-sm leading-6 text-muted">
        {maxItineraryDays
          ? `אפשר לבחור את כל התחומים. מסלול יכול להימשך עד ${maxItineraryDays} ימים.`
          : "אפשר לבחור את כל התחומים."}
      </p>
      <div className="mt-3 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
        {interests.map((interest) => {
          const checked = selected.includes(interest.id);

          return (
            <label
              key={interest.id}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-mist px-3 py-2 ring-1 ring-line has-checked:bg-sky-soft has-checked:ring-sky-deep"
            >
              <input
                type="checkbox"
                name="interests"
                value={interest.id}
                checked={checked}
                onChange={() => onToggle(interest.id)}
                className="size-4 shrink-0 accent-navy"
              />
              <span className="text-sm font-medium leading-5 text-navy">{interest.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function Field({
  id,
  label,
  errors,
  children,
}: {
  id: TripFieldName;
  label: string;
  errors?: string[];
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </label>
      <div className="mt-2">{children}</div>
      {errors?.map((error, index) => (
        <p
          key={`${id}-${index}`}
          id={`${id}-error-${index}`}
          role="alert"
          className="mt-2 text-sm font-medium text-red-600"
        >
          {error}
        </p>
      ))}
    </div>
  );
}

function CitySelect({
  name,
  label,
  cities,
  value,
  onChange,
}: {
  name: string;
  label: string;
  cities: CityChoice[];
  value: string;
  onChange: (value: string) => void;
}) {
  if (cities.length === 0) {
    return null;
  }

  return (
    <select
      name={name}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={label}
      className={`${fieldClassName} mt-3`}
    >
      <option value="">בחרו עיר</option>
      {cities.map((city) => (
        <option key={city.cityCode} value={city.cityCode}>
          {city.name}
          {city.countryCode ? ` (${city.countryCode})` : ""}
          {` · ${city.cityCode}`}
        </option>
      ))}
    </select>
  );
}

function sameValues(current: TripFormValues, submitted: TripFormValues) {
  return (Object.keys(current) as TripFieldName[]).every(
    (field) => current[field] === submitted[field],
  );
}

function FlightSearchLinks({ links }: { links: FlightSearchLink[] }) {
  return (
    <div className="mt-8 border-t border-line pt-6">
      <h3 className="text-lg font-semibold text-navy">חיפוש טיסות</h3>
      <ul className="mt-4 grid gap-3">
        {links.map((link) => (
          <li key={link.provider}>
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-full items-center justify-between gap-4 rounded-2xl bg-paper px-4 py-4 ring-1 ring-line transition-colors hover:bg-sky-soft"
            >
              <span>
                <span dir="ltr" className="block text-start font-semibold text-navy">
                  {link.provider}
                </span>
                <span className="mt-1 block text-sm text-muted">חיפוש לפי הפרטים שנבדקו</span>
              </span>
              <ExternalIcon />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SearchSpinner() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.2" opacity="0.35" />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ExternalIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-sky-deep" fill="none" aria-hidden="true">
      <path
        d="M10 6H6.5A1.5 1.5 0 0 0 5 7.5v10A1.5 1.5 0 0 0 6.5 19h10a1.5 1.5 0 0 0 1.5-1.5V14"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M13 5h6v6M19 5l-8 8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function describedBy(id: TripFieldName, errors: string[] | undefined) {
  if (!errors?.length) {
    return undefined;
  }

  return errors.map((_, index) => `${id}-error-${index}`).join(" ");
}
