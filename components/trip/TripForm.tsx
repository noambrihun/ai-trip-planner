"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import {
  submitTripDetails,
  type TripFormState,
  type TripFormValues,
} from "@/app/actions/validate-trip";
import { Container } from "@/components/layout/Container";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { TripFieldName } from "@/lib/validators/trip-form";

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
  values: emptyValues,
};

const fieldClassName =
  "h-11 w-full rounded-xl bg-mist px-3 text-navy ring-1 ring-line";

export function TripForm() {
  const [state, action, pending] = useActionState(
    submitTripDetails,
    initialState,
  );
  const [values, setValues] = useState(state.values);

  useEffect(() => {
    setValues(state.values);
  }, [state.values]);

  function updateValue(field: TripFieldName, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  return (
    <section id="plan" className="scroll-mt-24 py-16 sm:py-24">
      <Container>
        <Card>
          <h2 className="text-3xl font-semibold text-navy">פרטי הטיול</h2>
          <form action={action} className="mt-8 grid gap-5" noValidate>
            <Field
              id="destination"
              label="יעד"
              errors={state.errors.destination}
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
                aria-invalid={Boolean(state.errors.destination?.length)}
                aria-describedby={describedBy(
                  "destination",
                  state.errors.destination,
                )}
                className={fieldClassName}
              />
            </Field>
            <Field id="origin" label="עיר יציאה" errors={state.errors.origin}>
              <input
                id="origin"
                name="origin"
                type="text"
                autoComplete="off"
                value={values.origin}
                onChange={(event) => updateValue("origin", event.target.value)}
                aria-invalid={Boolean(state.errors.origin?.length)}
                aria-describedby={describedBy("origin", state.errors.origin)}
                className={fieldClassName}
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
            <div>
              <Button type="submit" disabled={pending}>
                בדיקת הפרטים
              </Button>
            </div>
            {state.message ? (
              <p role="status" className="text-sm font-medium text-navy">
                {state.message}
              </p>
            ) : null}
          </form>
        </Card>
      </Container>
    </section>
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

function describedBy(id: TripFieldName, errors: string[] | undefined) {
  if (!errors?.length) {
    return undefined;
  }

  return errors.map((_, index) => `${id}-error-${index}`).join(" ");
}
