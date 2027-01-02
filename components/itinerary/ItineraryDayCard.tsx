import { ItineraryActivityCard } from "@/components/itinerary/ItineraryActivityCard";
import { ItineraryRichText } from "@/components/itinerary/ItineraryRichText";
import { RouteLegControls } from "@/components/itinerary/RouteLegControls";
import { ShowDayMapButton } from "@/components/itinerary/ShowDayMapButton";
import { Card } from "@/components/ui/Card";
import { readTransitButtonState } from "@/lib/itinerary/route-display";
import {
  flattenItineraryDay,
  listEligibleRouteOrigins,
  routeOriginKey,
} from "@/lib/itinerary/route-legs";
import type { ItineraryDay } from "@/lib/validators/itinerary-response";

const parts = [
  { key: "morning", label: "בוקר" },
  { key: "afternoon", label: "צהריים" },
  { key: "evening", label: "ערב" },
] as const;

export function ItineraryDayCard({
  day,
  demo,
  tripId,
  onShowMap,
}: {
  day: ItineraryDay;
  demo: boolean;
  tripId?: string;
  onShowMap?: () => void;
}) {
  const flattened = flattenItineraryDay(day);
  const eligibleOrigins = new Set(listEligibleRouteOrigins(day).map((origin) => routeOriginKey(origin)));
  const now = tripId ? new Date() : null;

  return (
    <Card className="min-w-0 overflow-hidden p-0">
      <div className="min-w-0 border-b border-line px-5 py-5 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-sky-deep">{formatDate(day.date)}</p>
            <h2 className="mt-1 text-xl font-semibold text-navy">
              <ItineraryRichText text={day.title} />
            </h2>
          </div>
          {onShowMap ? <ShowDayMapButton onClick={onShowMap} /> : null}
        </div>
        <ItineraryRichText className="mt-2 text-sm leading-6 text-muted" text={day.summary} />
      </div>
      <div className="grid gap-0">
        {parts.map((part) => {
          const activities = flattened.filter((item) => item.part === part.key);
          if (activities.length === 0) {
            return null;
          }

          return (
            <section
              key={part.key}
              className="min-w-0 border-b border-line px-5 py-5 last:border-b-0 sm:px-6"
            >
              <h3 className="text-xs font-semibold text-sky-deep">{part.label}</h3>
              <div className="mt-3 grid gap-3">
                {activities.map((item) => {
                  const originIndex = flattened.findIndex(
                    (candidate) => candidate.part === item.part && candidate.index === item.index,
                  );
                  const destination = originIndex >= 0 ? flattened[originIndex + 1] : undefined;

                  return (
                    <div
                      key={`${item.part}-${item.index}-${item.activity.startTime}-${item.activity.title}`}
                      className="grid gap-3"
                    >
                      <ItineraryActivityCard
                        activity={item.activity}
                        demo={demo}
                        tripId={tripId}
                        date={item.date}
                        part={item.part}
                        index={item.index}
                      />
                      {tripId && now && destination && eligibleOrigins.has(routeOriginKey(item)) ? (
                        <RouteLegForOrigin
                          tripId={tripId}
                          item={item}
                          destinationStartTime={destination.activity.startTime}
                          now={now}
                        />
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </Card>
  );
}

function RouteLegForOrigin({
  tripId,
  item,
  destinationStartTime,
  now,
}: {
  tripId: string;
  item: ReturnType<typeof flattenItineraryDay>[number];
  destinationStartTime: string;
  now: Date;
}) {
  const transit = readTransitButtonState(item.date, item.activity, now);

  return (
    <RouteLegControls
      tripId={tripId}
      date={item.date}
      part={item.part}
      index={item.index}
      transitEnabled={transit.enabled}
      transitMessage={transit.enabled ? null : transit.message}
      originStartTime={item.activity.startTime}
      originEndTime={item.activity.endTime}
      originDurationMinutes={item.activity.durationMinutes}
      destinationStartTime={destinationStartTime}
    />
  );
}

function formatDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("he-IL", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}
