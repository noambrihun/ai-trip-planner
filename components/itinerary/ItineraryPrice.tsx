import type { ItineraryPrice as Price } from "@/lib/validators/itinerary-response";

export function ItineraryPrice({ price }: { price: Price }) {
  if (price.availability === "unknown") {
    return <p className="text-sm font-medium text-muted">מחיר לא ידוע</p>;
  }

  const scope = price.scope === "person" ? "לנוסע" : "לכל הקבוצה";
  const kind = price.availability === "free"
    ? "פעילות בחינם לדוגמה"
    : price.kind === "found"
      ? "סכום עם מקור לדוגמה"
      : "מחיר משוער לדוגמה";

  return (
    <div className="text-sm">
      <p className="font-medium text-navy">
        {kind}
        <span className="text-muted">{` · ${scope}`}</span>
      </p>
      {price.availability === "priced" ? (
        <p className="mt-1 font-semibold text-navy">
          <span dir="ltr">{price.amount} {price.currency}</span>
        </p>
      ) : null}
      {price.sourceUrl ? (
        <a
          href={price.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex text-sm font-medium text-sky-deep underline-offset-4 hover:underline"
        >
          מקור לדוגמה
        </a>
      ) : null}
    </div>
  );
}
