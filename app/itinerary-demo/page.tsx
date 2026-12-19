import type { Metadata } from "next";
import { Suspense } from "react";
import { ItineraryView } from "@/components/itinerary/ItineraryView";
import { Container } from "@/components/layout/Container";
import { demoTrip, readDemoItinerary } from "@/lib/ai/itinerary-demo";

export const metadata: Metadata = {
  title: "תצוגת הדגמה",
  description: "מסך זמני להדגמת מבנה המסלול. הנתונים אינם בדיקה מול אתרים אמיתיים.",
};

const demoErrorMessage = "זו הדגמה של מצב שגיאה. לא נוצר כאן מסלול אמיתי.";

export default function ItineraryDemoPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[] }>;
}) {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <h1 className="text-3xl font-semibold text-navy sm:text-4xl">תצוגת מסלול</h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-muted">
          זהו מסך הדגמה זמני עד לחיבור יצירת המסלול. הנתונים כאן לא נבדקו מול אתרים אמיתיים ולא הגיעו מבינה מלאכותית.
        </p>
        <div className="mt-8">
          <Suspense fallback={<ItineraryView status="loading" demo />}>
            <DemoContent searchParams={searchParams} />
          </Suspense>
        </div>
      </Container>
    </section>
  );
}

async function DemoContent({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[] }>;
}) {
  const params = await searchParams;
  const view = Array.isArray(params.view) ? params.view[0] : params.view;

  if (view === "loading") {
    return <ItineraryView status="loading" demo />;
  }

  if (view === "error") {
    return <ItineraryView status="error" message={demoErrorMessage} demo />;
  }

  const result = readDemoItinerary();
  if (!result.ok) {
    return <ItineraryView status="error" message={result.message} demo />;
  }

  return <ItineraryView status="ready" header={demoTrip} itinerary={result.itinerary} demo />;
}
