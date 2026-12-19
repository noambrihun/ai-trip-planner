"use client";

import { useActionState, useState } from "react";
import {
  generateTripItinerary,
  type GenerateItineraryState,
} from "@/app/actions/generate-itinerary";
import { PendingMark } from "@/components/auth/PendingMark";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

type InterestChoice = {
  id: string;
  label: string;
};

const initialState: GenerateItineraryState = {
  message: null,
  fieldErrors: {},
  interests: [],
};

export function GenerateItineraryForm({
  tripId,
  destination,
  origin,
  interests,
  maxItineraryDays,
}: {
  tripId: string;
  destination: string;
  origin: string;
  interests: readonly InterestChoice[];
  maxItineraryDays: number | null;
}) {
  const [state, action, pending] = useActionState(generateTripItinerary, initialState);
  const [selected, setSelected] = useState<string[]>(state.interests);

  return (
    <Card>
      <p className="text-sm font-semibold text-sky-deep">
        {destination}
        {" מתוך "}
        {origin}
      </p>
      <h2 className="mt-1 text-2xl font-semibold text-navy">יצירת מסלול</h2>
      <p className="mt-3 text-sm leading-6 text-muted">
        בחרו תחומי עניין ואז צרו מסלול לטיול השמור. אם כבר יש מסלול, הוא יוצג בלי יצירה חדשה.
      </p>
      <form action={action} className="mt-6 grid gap-5">
        <input type="hidden" name="tripId" value={tripId} />
        <fieldset aria-describedby="generate-interests-note" disabled={pending}>
          <legend className="text-sm font-medium text-navy">תחומי עניין</legend>
          <p id="generate-interests-note" className="mt-2 text-sm leading-6 text-muted">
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
                    onChange={() =>
                      setSelected((current) =>
                        current.includes(interest.id)
                          ? current.filter((id) => id !== interest.id)
                          : [...current, interest.id],
                      )
                    }
                    className="size-4 shrink-0 accent-navy"
                  />
                  <span className="text-sm font-medium leading-5 text-navy">{interest.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        {state.fieldErrors.interests?.map((error) => (
          <p key={error} role="alert" className="text-sm font-medium text-red-600">
            {error}
          </p>
        ))}
        {state.message ? (
          <p role="alert" className="text-sm font-medium text-red-600">
            {state.message}
          </p>
        ) : null}
        {pending ? (
          <p className="text-sm text-muted">יוצרים את המסלול. זה עשוי לקחת עד שתי דקות.</p>
        ) : null}
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending ? <PendingMark /> : null}
            {pending ? "יוצרים..." : "יצירת מסלול"}
          </Button>
          <Button href="/my-trips" variant="secondary">
            חזרה לטיולים שלי
          </Button>
        </div>
      </form>
    </Card>
  );
}
