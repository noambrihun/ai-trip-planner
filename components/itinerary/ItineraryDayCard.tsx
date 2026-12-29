import { ItineraryActivityCard } from "@/components/itinerary/ItineraryActivityCard";
import { ItineraryRichText } from "@/components/itinerary/ItineraryRichText";
import { Card } from "@/components/ui/Card";
import type { ItineraryActivity, ItineraryDay } from "@/lib/validators/itinerary-response";

const parts = [
  { key: "morning", label: "בוקר" },
  { key: "afternoon", label: "צהריים" },
  { key: "evening", label: "ערב" },
] as const;

export function ItineraryDayCard({
  day,
  demo,
  tripId,
}: {
  day: ItineraryDay;
  demo: boolean;
  tripId?: string;
}) {
  return (
    <Card className="min-w-0 overflow-hidden p-0">
      <div className="min-w-0 border-b border-line px-5 py-5 sm:px-6">
        <p className="text-sm font-semibold text-sky-deep">{formatDate(day.date)}</p>
        <h2 className="mt-1 text-xl font-semibold text-navy">
          <ItineraryRichText text={day.title} />
        </h2>
        <ItineraryRichText className="mt-2 text-sm leading-6 text-muted" text={day.summary} />
      </div>
      <div className="grid gap-0">
        {parts.map((part) => (
          <PartBlock
            key={part.key}
            label={part.label}
            part={part.key}
            date={day.date}
            activities={day[part.key]}
            demo={demo}
            tripId={tripId}
          />
        ))}
      </div>
    </Card>
  );
}

function PartBlock({
  label,
  part,
  date,
  activities,
  demo,
  tripId,
}: {
  label: string;
  part: "morning" | "afternoon" | "evening";
  date: string;
  activities: ItineraryActivity[];
  demo: boolean;
  tripId?: string;
}) {
  if (activities.length === 0) {
    return null;
  }

  return (
    <section className="min-w-0 border-b border-line px-5 py-5 last:border-b-0 sm:px-6">
      <h3 className="text-xs font-semibold text-sky-deep">{label}</h3>
      <div className="mt-3 grid gap-3">
        {activities.map((activity, index) => (
          <ItineraryActivityCard
            key={`${activity.startTime}-${activity.title}-${index}`}
            activity={activity}
            demo={demo}
            tripId={tripId}
            date={date}
            part={part}
            index={index}
          />
        ))}
      </div>
    </section>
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
