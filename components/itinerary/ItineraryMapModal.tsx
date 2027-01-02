"use client";

import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadMapPlacesAction } from "@/app/actions/load-map-places";
import { ItineraryMapCanvas } from "@/components/itinerary/ItineraryMapCanvas";
import { PendingMark } from "@/components/auth/PendingMark";
import { readMapsJsSettings } from "@/lib/google-maps/maps-js-settings";
import {
  loadMapDayOnce,
  markMapLoadCounted,
  readCachedMapDay,
  readMapDaySession,
  readMapLoadCounted,
  releaseMapDaySession,
  retainMapDaySession,
} from "@/lib/itinerary/map-day-cache";
import { googleMapsSearchUrl } from "@/lib/itinerary/maps-links";
import {
  missingMapPlacesMessage,
  type MapDayPlaces,
  type MapPlaceCandidate,
  type MapPlaceMarker,
} from "@/lib/itinerary/map-places";

const emptyMarkers: MapPlaceMarker[] = [];

export function ItineraryMapModal({
  tripId,
  destination,
  days,
  initialDate,
  onClose,
}: {
  tripId: string;
  destination: string;
  days: Array<{ date: string; label: string }>;
  initialDate: string;
  onClose: () => void;
}) {
  const settings = readMapsJsSettings();
  const [date, setDate] = useState(initialDate);
  const [day, setDay] = useState<MapDayPlaces | null>(null);
  const [missingMessage, setMissingMessage] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(true);
  const [selectedVisit, setSelectedVisit] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  const handleMapError = useCallback(() => {
    setMapError("לא ניתן לטעון את המפה כרגע.");
  }, []);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const markers = day?.markers ?? emptyMarkers;
  const hasMarkers = markers.length > 0;
  const selectedMarker = useMemo(
    () => markers.find((marker) => marker.visitNumber === selectedVisit) ?? markers[0] ?? null,
    [markers, selectedVisit],
  );
  const visibleError = message ?? (hasMarkers ? mapError : null);

  useEffect(() => {
    retainMapDaySession();
    const previousOverflow = document.body.style.overflow;
    const scrollY = window.scrollY;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCloseRef.current();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
      window.scrollTo(0, scrollY);
      releaseMapDaySession();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const cache = readMapDaySession() ?? retainMapDaySession();

    async function loadDay() {
      const cached = readCachedMapDay(cache, date);
      if (cached) {
        setDay(cached);
        setMissingMessage(missingMapPlacesMessage(cached.missingCount, cached.totalCount));
        setSelectedVisit(cached.markers[0]?.visitNumber ?? null);
        setPending(false);
        setMessage(null);
        setMapError(null);
        return;
      }

      setPending(true);
      setMessage(null);
      setMapError(null);
      try {
        const loaded = await loadMapDayOnce(cache, date, async () => {
          const result = await loadMapPlacesAction({
            tripId,
            date,
            countMapLoad: !readMapLoadCounted(),
          });
          if (!result.day) {
            throw new Error(result.message ?? "לא ניתן לטעון את המפה כרגע.");
          }
          setMissingMessage(result.missingMessage);
          return result.day;
        });

        if (cancelled) {
          return;
        }
        if (loaded) {
          markMapLoadCounted();
        }
        setDay(loaded);
        setSelectedVisit(loaded?.markers[0]?.visitNumber ?? null);
        setPending(false);
      } catch (error) {
        if (!cancelled) {
          setDay(null);
          setMessage(error instanceof Error ? error.message : "לא ניתן לטעון את המפה כרגע.");
          setPending(false);
        }
      }
    }

    startTransition(() => {
      void loadDay();
    });
    return () => {
      cancelled = true;
    };
  }, [date, tripId]);

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-navy/55 p-0 sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="itinerary-map-title"
        className={`flex min-h-0 w-full flex-col overflow-hidden bg-paper shadow-xl ${
          expanded ? "h-full max-w-none rounded-none" : "h-dvh sm:h-[min(90vh,760px)] sm:max-w-5xl sm:rounded-3xl"
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 id="itinerary-map-title" className="flex items-center gap-2 text-lg font-semibold text-navy">
              <MapTitleIcon />
              {destination}
            </h2>
            <p className="text-sm text-muted">{formatMapDate(date)}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setExpanded((current) => !current)}
              className="hidden min-h-11 min-w-11 items-center justify-center rounded-xl bg-mist text-navy ring-1 ring-line sm:inline-flex"
              aria-label={expanded ? "יציאה ממסך מלא" : "הגדלה למסך מלא"}
            >
              {expanded ? "⤡" : "⤢"}
            </button>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-mist text-navy ring-1 ring-line"
              aria-label="סגירת המפה"
            >
              ×
            </button>
          </div>
        </div>
        <div className="flex gap-2 overflow-x-auto px-4 py-3 sm:px-5">
          {days.map((item) => {
            const selected = item.date === date;
            return (
              <button
                key={item.date}
                type="button"
                onClick={() => setDate(item.date)}
                aria-pressed={selected}
                className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium ${
                  selected ? "bg-navy text-white" : "bg-paper text-navy ring-1 ring-line"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <div className="relative min-h-0 flex-1 bg-mist">
          {settings && day && hasMarkers ? (
            <ItineraryMapCanvas
              apiKey={settings.apiKey}
              mapId={settings.mapId}
              markers={markers}
              selectedVisit={selectedMarker?.visitNumber ?? null}
              onSelect={setSelectedVisit}
              onError={handleMapError}
            />
          ) : null}
          {day && !hasMarkers && !pending ? (
            <EmptyMapDay destination={destination} activities={day.activities} />
          ) : null}
          {!settings ? (
            <p role="alert" className="p-4 text-sm text-red-600">
              לא ניתן לטעון את המפה כרגע.
            </p>
          ) : null}
          {pending ? (
            <div className="absolute inset-0 flex items-center justify-center bg-paper/70">
              <p role="status" className="inline-flex items-center gap-2 text-sm text-navy">
                <PendingMark />
                טוען את המפה...
              </p>
            </div>
          ) : null}
        </div>
        {missingMessage && hasMarkers ? (
          <p className="px-4 py-2 text-sm text-muted sm:px-5">{missingMessage}</p>
        ) : null}
        {visibleError ? (
          <p role="alert" className="px-4 py-2 text-sm font-medium text-red-600 sm:px-5">
            {visibleError}
          </p>
        ) : null}
        {selectedMarker ? <SelectedPlaceCard marker={selectedMarker} /> : null}
      </div>
    </div>
  );
}

function EmptyMapDay({
  destination,
  activities,
}: {
  destination: string;
  activities: MapPlaceCandidate[];
}) {
  return (
    <div className="flex h-full items-center justify-center overflow-y-auto p-4 sm:p-6">
      <div className="w-full max-w-lg rounded-3xl bg-paper p-5 text-center shadow-sm ring-1 ring-line sm:p-6">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-sky-soft text-sky-deep">
          <MapTitleIcon />
        </div>
        <h3 className="mt-4 text-lg font-semibold text-navy">אין מיקומים מאומתים להצגה במפה</h3>
        <p className="mt-2 text-sm leading-6 text-muted">
          לא ניתן להציג סימונים ליום זה, כי המקומות עדיין לא אומתו. אפשר לחפש כל פעילות ידנית ב־Google Maps.
        </p>
        <ul className="mt-5 grid gap-3 text-start">
          {activities.map((activity) => {
            const query = [activity.originalName ?? activity.title, activity.area, destination]
              .filter(Boolean)
              .join(", ");
            return (
              <li key={`${activity.visitNumber}-${activity.title}`} className="rounded-2xl bg-mist px-4 py-3">
                <p className="font-medium text-navy">{activity.title}</p>
                <p className="mt-1 text-sm text-muted">
                  <span dir="ltr">{activity.timeLabel}</span>
                </p>
                <a
                  href={googleMapsSearchUrl(query)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-sky-deep"
                >
                  חיפוש ב־Google Maps
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function SelectedPlaceCard({ marker }: { marker: MapPlaceMarker }) {
  return (
    <div className="border-t border-line px-4 py-3 sm:hidden">
      <p className="font-medium text-navy">{marker.title}</p>
      <p className="mt-1 text-sm text-muted">
        <span dir="ltr">{marker.timeLabel}</span>
      </p>
    </div>
  );
}

function MapTitleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-sky-deep" fill="none" aria-hidden="true">
      <path
        d="M9 4.5 4.5 6.2v13.1L9 17.6l6 2.1 4.5-1.7V4.9L15 6.6 9 4.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M9 4.5v13.1M15 6.6v13.1" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function formatMapDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("he-IL", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}
