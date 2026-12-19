import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { TripCard } from "@/lib/db/trips";

const dateFormat = new Intl.DateTimeFormat("he-IL", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jerusalem",
});

const numberFormat = new Intl.NumberFormat("he-IL", { maximumFractionDigits: 2 });

export function TripCards({
  trips,
  savedTripIds,
}: {
  trips: TripCard[];
  savedTripIds: readonly string[];
}) {
  if (trips.length === 0) {
    return (
      <Card className="mt-8">
        <p className="text-lg font-semibold text-navy">עדיין אין טיולים שמורים.</p>
        <p className="mt-2 text-sm leading-6 text-muted">
          טיול שנשמר מהטופס אחרי ההתחברות יופיע כאן.
        </p>
        <div className="mt-6">
          <Button href="/#plan">תכנון טיול</Button>
        </div>
      </Card>
    );
  }

  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-2">
      {trips.map((trip) => (
        <li key={trip.id}>
          <Card className="h-full">
            <h2 className="text-xl font-semibold text-navy">{trip.destination}</h2>
            <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-muted">יעד</dt>
                <dd className="mt-1 font-medium text-navy">{trip.destination}</dd>
              </div>
              <div>
                <dt className="text-muted">עיר יציאה</dt>
                <dd className="mt-1 font-medium text-navy">{trip.origin}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-muted">תאריכים</dt>
                <dd className="mt-1 font-medium text-navy">
                  {dateFormat.format(trip.departureDate)}
                  <span aria-hidden="true"> – </span>
                  {dateFormat.format(trip.returnDate)}
                </dd>
              </div>
              <div>
                <dt className="text-muted">תקציב</dt>
                <dd className="mt-1 font-medium text-navy">
                  <span dir="ltr">₪{numberFormat.format(trip.budget)}</span>
                </dd>
              </div>
              <div>
                <dt className="text-muted">מטיילים</dt>
                <dd className="mt-1 font-medium text-navy">
                  <span dir="ltr">{trip.travelers}</span>
                </dd>
              </div>
            </dl>
            <div className="mt-5">
              {savedTripIds.includes(trip.id) ? (
                <Button href={`/my-trips/${trip.id}`} variant="secondary">
                  למסלול השמור
                </Button>
              ) : (
                <Button href={`/my-trips/${trip.id}`}>יצירת מסלול</Button>
              )}
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
