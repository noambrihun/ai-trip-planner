import { ItineraryLinkButton } from "@/components/itinerary/ItineraryLinkButton";
import { cn } from "@/components/ui/cn";
import { parseDisplayLinks, safeDisplayHref } from "@/lib/itinerary/display-links";

export function ItineraryRichText({
  text,
  className,
  textClassName,
  omitHref,
  knownHrefs,
  showLinks = true,
}: {
  text: string;
  className?: string;
  textClassName?: string;
  omitHref?: string | null;
  knownHrefs?: readonly string[];
  showLinks?: boolean;
}) {
  const parsed = parseDisplayLinks(text, knownHrefs);
  const omitted = safeDisplayHref(omitHref);
  const links = parsed.links.filter((link) => link.href !== omitted);

  return (
    <div className={cn("min-w-0", className)}>
      {parsed.text ? (
        <span className={cn("wrap-break-word", textClassName)}>{parsed.text}</span>
      ) : null}
      {showLinks && links.length > 0 ? (
        <span className="mt-2 flex flex-wrap gap-2">
          {links.map((link) => (
            <ItineraryLinkButton key={link.href} href={link.href}>
              מקור האתר
            </ItineraryLinkButton>
          ))}
        </span>
      ) : null}
    </div>
  );
}
