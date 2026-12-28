import { ItineraryLinkButton } from "@/components/itinerary/ItineraryLinkButton";
import { safeDisplayHref } from "@/lib/itinerary/display-links";
import type { ItineraryPrice as Price } from "@/lib/validators/itinerary-response";

export function ItineraryPrice({
  price,
  demo,
  showSource = true,
}: {
  price: Price;
  demo: boolean;
  showSource?: boolean;
}) {
  if (price.availability === "unknown") {
    return null;
  }

  const scope = price.scope === "person" ? "לנוסע" : "לכל הקבוצה";
  const kind = price.availability === "free"
    ? demo ? "פעילות בחינם לדוגמה" : "פעילות בחינם"
    : price.kind === "found"
      ? demo ? "סכום עם מקור לדוגמה" : "מחיר שנמצא במקור"
      : demo ? "מחיר משוער לדוגמה" : "מחיר משוער";
  const sourceHref = showSource ? safeDisplayHref(price.sourceUrl) : null;

  return (
    <div className="min-w-0 text-sm">
      <p className="font-medium text-navy">
        {kind}
        <span className="text-muted">{` · ${scope}`}</span>
      </p>
      {price.availability === "priced" ? (
        <p className="mt-1 font-semibold text-navy">
          <span dir="ltr">{price.amount} {price.currency}</span>
        </p>
      ) : null}
      {sourceHref ? (
        <div className="mt-2">
          <ItineraryLinkButton href={sourceHref}>
            {demo ? "מקור לדוגמה" : "למקור"}
          </ItineraryLinkButton>
        </div>
      ) : null}
    </div>
  );
}
