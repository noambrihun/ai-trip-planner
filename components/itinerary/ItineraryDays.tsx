"use client";

import { useState } from "react";
import { ItineraryDayCard } from "@/components/itinerary/ItineraryDayCard";
import { ItineraryMapModal } from "@/components/itinerary/ItineraryMapModal";
import type { ItineraryDay } from "@/lib/validators/itinerary-response";

export function ItineraryDays({
  days,
  demo,
  tripId,
  destination,
}: {
  days: ItineraryDay[];
  demo: boolean;
  tripId?: string;
  destination: string;
}) {
  const [mapDate, setMapDate] = useState<string | null>(null);

  return (
    <>
      <ol className="grid gap-4">
        {days.map((day) => (
          <li key={day.date}>
            <ItineraryDayCard
              day={day}
              demo={demo}
              tripId={tripId}
              onShowMap={tripId && !demo ? () => setMapDate(day.date) : undefined}
            />
          </li>
        ))}
      </ol>
      {mapDate && tripId ? (
        <ItineraryMapModal
          tripId={tripId}
          destination={destination}
          initialDate={mapDate}
          days={days.map((day, index) => ({ date: day.date, label: `יום ${index + 1}` }))}
          onClose={() => setMapDate(null)}
        />
      ) : null}
    </>
  );
}
