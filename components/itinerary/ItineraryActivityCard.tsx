import { ItineraryLinkButton } from "@/components/itinerary/ItineraryLinkButton";
import { ItineraryPrice } from "@/components/itinerary/ItineraryPrice";
import { ItineraryRichText } from "@/components/itinerary/ItineraryRichText";
import { ShowPlaceAddress } from "@/components/itinerary/ShowPlaceAddress";
import {
  activityDisplayText,
  activitySourceLinks,
  formatActivityDuration,
  formatActivityTime,
  shouldShowPrice,
} from "@/lib/itinerary/activity-display";
import { itineraryActivityCategoryLabel } from "@/lib/itinerary/activity-categories";
import { googleMapsPlaceUrl } from "@/lib/itinerary/maps-links";
import type { ItineraryActivity } from "@/lib/validators/itinerary-response";

export function ItineraryActivityCard({
  activity,
  demo,
  tripId,
  date,
  part,
  index,
}: {
  activity: ItineraryActivity;
  demo: boolean;
  tripId?: string;
  date?: string;
  part?: "morning" | "afternoon" | "evening";
  index?: number;
}) {
  const links = activitySourceLinks(activity);
  const knownHrefs = links.map((link) => link.href);
  const duration = formatActivityDuration(activity.durationMinutes);
  const category = activity.category ? itineraryActivityCategoryLabel(activity.category) : null;
  const mapsHref =
    activity.place.matchStatus === "verified" && activity.place.placeId
      ? googleMapsPlaceUrl(activity.originalName ?? activity.title, activity.place.placeId)
      : null;

  return (
    <article className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <p className="font-medium text-navy">
          <span dir="ltr">{formatActivityTime(activity)}</span>
        </p>
        {duration ? <p className="text-muted">{duration}</p> : null}
        {category ? (
          <span className="rounded-full bg-sky-soft px-2.5 py-1 text-xs font-semibold text-navy">
            {category}
          </span>
        ) : null}
        {activity.area ? <span className="text-xs text-muted">{activity.area}</span> : null}
      </div>
      <h4 className="mt-2 text-base font-semibold text-navy">
        <ItineraryRichText text={activity.title} knownHrefs={knownHrefs} showLinks={false} />
      </h4>
      {activity.originalName ? (
        <p className="mt-1 text-sm text-muted">
          <span dir="ltr">{activity.originalName}</span>
        </p>
      ) : null}
      <ItineraryRichText
        className="mt-2 text-sm leading-6 text-muted"
        text={activity.description}
        knownHrefs={knownHrefs}
        showLinks={false}
      />
      {activity.highlight ? (
        <Detail label="למה זה מיוחד" text={activity.highlight} knownHrefs={knownHrefs} />
      ) : null}
      {activity.whatToDo ? (
        <Detail label="מה לעשות" text={activity.whatToDo} knownHrefs={knownHrefs} />
      ) : null}
      {activity.transport ? (
        <Detail label="הגעה" text={activity.transport} knownHrefs={knownHrefs} />
      ) : null}
      {activity.tip ? <Detail label="טיפ" text={activity.tip} knownHrefs={knownHrefs} /> : null}
      {shouldShowPrice(activity) ? (
        <div className="mt-4 border-t border-line pt-4">
          <ItineraryPrice price={activity.price} demo={demo} showSource={false} />
        </div>
      ) : null}
      {links.length > 0 || mapsHref ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {links.map((link) => (
            <ItineraryLinkButton key={link.href} href={link.href}>
              {demo ? "מקור לדוגמה" : "מקור האתר"}
            </ItineraryLinkButton>
          ))}
          {mapsHref ? (
            <ItineraryLinkButton href={mapsHref}>פתיחה ב-Google Maps</ItineraryLinkButton>
          ) : null}
        </div>
      ) : null}
      {mapsHref && tripId && date && part !== undefined && index !== undefined ? (
        <ShowPlaceAddress tripId={tripId} date={date} part={part} index={index} />
      ) : null}
    </article>
  );
}

function Detail({
  label,
  text,
  knownHrefs,
}: {
  label: string;
  text: string;
  knownHrefs: readonly string[];
}) {
  if (!activityDisplayText(text, knownHrefs.map((href) => ({ href })))) {
    return null;
  }

  return (
    <div className="mt-3 min-w-0 text-sm">
      <p className="font-medium text-navy">{label}</p>
      <ItineraryRichText
        className="mt-1 leading-6 text-muted"
        text={text}
        knownHrefs={knownHrefs}
        showLinks={false}
      />
    </div>
  );
}
