import { Container } from "@/components/layout/Container";
import { site } from "@/components/layout/site";
import { flightProviders } from "@/components/home/content";
import { Badge } from "@/components/ui/Badge";
import { SectionHeading } from "@/components/ui/SectionHeading";

export function FlightClarity() {
  return (
    <section id="flights" className="scroll-mt-24 py-16 sm:py-24">
      <Container>
        <SectionHeading
          eyebrow="טיסות ומחירים"
          title="הערכה לחוד, ומחיר טיסה לחוד"
          description={site.priceDisclaimer}
        />

        <div className="mt-12 grid gap-5 lg:grid-cols-2">
          <article className="rounded-2xl bg-sky-soft p-6 sm:p-8">
            <Badge tone="quiet">הערכת AI</Badge>
            <h3 className="mt-5 text-2xl font-semibold text-navy">שהייה ופעילויות</h3>
            <p className="mt-3 leading-7 text-navy/80">
              הסכום ליד אטרקציה, ארוחה או נסיעה עירונית הוא אומדן. הוא עוזר להבין אם היום רגוע
              או יקר, ונשמר תמיד עם הסימון הערכת AI.
            </p>
          </article>

          <article className="rounded-2xl bg-navy p-6 text-white sm:p-8">
            <Badge tone="live">מחיר באתר ההזמנות</Badge>
            <h3 className="mt-5 text-2xl font-semibold">טיסות</h3>
            <p className="mt-3 leading-7 text-white/80">
              כדי לראות מחיר כרטיס עוברים לחיפוש אצל הספק. המחיר שם נקבע לפי תאריך, חברה ומטען,
              והוא המחיר שמוצג באותו אתר.
            </p>
          </article>
        </div>

        <ul className="mt-5 grid gap-3 sm:grid-cols-3">
          {flightProviders.map((provider) => (
            <li key={provider.name}>
              <a
                href={provider.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-full items-center justify-between gap-4 rounded-2xl bg-paper px-4 py-4 ring-1 ring-line transition-colors hover:bg-sky-soft"
              >
                <span>
                  <span dir="ltr" className="block text-start font-semibold text-navy">
                    {provider.name}
                  </span>
                  <span className="mt-1 block text-sm text-muted">{provider.note}</span>
                </span>
                <ExternalIcon />
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm leading-6 text-muted">
          כל קישור פותח את אתר הספק. החיפוש שם מציג את המחיר החי.
        </p>
      </Container>
    </section>
  );
}

function ExternalIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-sky-deep" fill="none" aria-hidden="true">
      <path
        d="M10 6H6.5A1.5 1.5 0 0 0 5 7.5v10A1.5 1.5 0 0 0 6.5 19h10a1.5 1.5 0 0 0 1.5-1.5V14"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M13 5h6v6M19 5l-8 8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
