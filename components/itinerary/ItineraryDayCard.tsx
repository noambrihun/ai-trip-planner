import { ItineraryPrice } from "@/components/itinerary/ItineraryPrice";
import { Card } from "@/components/ui/Card";
import type { ItineraryDay, ItineraryPart } from "@/lib/validators/itinerary-response";

const parts = [
  { key: "morning", label: "בוקר" },
  { key: "afternoon", label: "צהריים" },
  { key: "evening", label: "ערב" },
] as const;

export function ItineraryDayCard({ day, demo }: { day: ItineraryDay; demo: boolean }) {
  return (
    <Card className="p-0">
      <div className="border-b border-line px-5 py-5 sm:px-6">
        <p className="text-sm font-semibold text-sky-deep">{formatDate(day.date)}</p>
        <h2 className="mt-1 text-xl font-semibold text-navy">{day.title}</h2>
        <p className="mt-2 text-sm leading-6 text-muted">{day.summary}</p>
      </div>
      <div className="grid lg:grid-cols-3">
        {parts.map((part) => (
          <PartBlock key={part.key} label={part.label} part={day[part.key]} demo={demo} />
        ))}
      </div>
    </Card>
  );
}

function PartBlock({ label, part, demo }: { label: string; part: ItineraryPart; demo: boolean }) {
  return (
    <section className="border-b border-line p-5 last:border-b-0 sm:p-6 lg:border-b-0 lg:border-e lg:last:border-e-0">
      <h3 className="text-xs font-semibold text-sky-deep">{label}</h3>
      <p className="mt-2 text-sm font-medium text-navy">
        <span dir="ltr">{part.time}</span>
      </p>
      <h4 className="mt-2 text-base font-semibold text-navy">{part.title}</h4>
      <p className="mt-2 text-sm leading-6 text-muted">{part.description}</p>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="font-medium text-navy">הגעה</dt>
          <dd className="mt-1 leading-6 text-muted">{part.transport}</dd>
        </div>
        <div>
          <dt className="font-medium text-navy">טיפ</dt>
          <dd className="mt-1 leading-6 text-muted">{part.tip}</dd>
        </div>
      </dl>
      <div className="mt-4 border-t border-line pt-4">
        <ItineraryPrice price={part.price} demo={demo} />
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
