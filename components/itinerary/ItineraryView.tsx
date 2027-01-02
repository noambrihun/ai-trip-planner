import { ItineraryDays } from "@/components/itinerary/ItineraryDays";
import { ItineraryRichText } from "@/components/itinerary/ItineraryRichText";
import { ReverifyPlacesButton } from "@/components/itinerary/ReverifyPlacesButton";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import type { ValidatedItinerary } from "@/lib/validators/itinerary-response";

export type ItineraryHeader = {
  destination: string;
  origin: string;
  departureDate: Date;
  returnDate: Date;
  travelers: number;
  budget: number;
};

export function ItineraryView({
  status,
  message,
  header,
  itinerary,
  demo,
  tripId,
}: {
  status: "loading" | "error" | "ready";
  message?: string;
  header?: ItineraryHeader;
  itinerary?: ValidatedItinerary;
  demo: boolean;
  tripId?: string;
}) {
  if (status === "loading") {
    return (
      <Card>
        <p className="text-sm text-muted">טוען את המסלול...</p>
      </Card>
    );
  }

  if (status === "error" || !header || !itinerary) {
    return (
      <p role="alert" className="text-sm font-medium text-red-600">
        {message ?? "לא הצלחנו להציג את מסלול ההדגמה."}
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-sky-deep">
              {header.destination}
              {" מתוך "}
              {header.origin}
            </p>
            <h2 className="mt-1 text-2xl font-semibold text-navy">
              {demo ? "פרטי ההדגמה" : "פרטי הטיול"}
            </h2>
          </div>
          {demo ? <Badge>נתוני הדגמה</Badge> : null}
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <Fact label="יעד" value={header.destination} />
          <Fact label="תאריכים" value={`${formatDate(header.departureDate)} – ${formatDate(header.returnDate)}`} />
          <Fact label="מטיילים" value={String(header.travelers)} ltr />
          <Fact label="תקציב" value={`₪${header.budget}`} ltr />
        </dl>
        <ItineraryRichText className="mt-5 text-sm leading-6 text-muted" text={itinerary.tripSummary} />
        {itinerary.tripNotes ? (
          <ItineraryRichText className="mt-3 text-sm leading-6 text-muted" text={itinerary.tripNotes} />
        ) : null}
        {tripId && !demo ? (
          <div className="mt-5">
            <ReverifyPlacesButton tripId={tripId} />
          </div>
        ) : null}
      </Card>
      <ItineraryDays
        days={itinerary.days}
        demo={demo}
        tripId={tripId}
        destination={header.destination}
      />
    </div>
  );
}

function Fact({ label, value, ltr = false }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div className={label === "תאריכים" ? "col-span-2 sm:col-span-1" : undefined}>
      <dt className="text-muted">{label}</dt>
      <dd className="mt-1 font-medium text-navy">
        {ltr ? <span dir="ltr">{value}</span> : value}
      </dd>
    </div>
  );
}

function formatDate(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const iso = `${date.getFullYear()}-${month}-${day}`;
  const [year, monthNumber, dayNumber] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("he-IL", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthNumber - 1, dayNumber)));
}
