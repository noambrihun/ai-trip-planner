export function ItineraryLinkButton({
  href,
  children,
}: {
  href: string;
  children: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex max-w-full items-center justify-center rounded-xl bg-paper px-3 py-1.5 text-sm font-medium text-navy ring-1 ring-line transition-colors hover:bg-sky-soft"
    >
      {children}
    </a>
  );
}
