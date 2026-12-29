import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { GenerateItineraryForm } from "@/components/itinerary/GenerateItineraryForm";
import { ItineraryView } from "@/components/itinerary/ItineraryView";
import { Container } from "@/components/layout/Container";
import { Button } from "@/components/ui/Button";
import { itineraryInterests, readItinerarySettings } from "@/lib/ai/itinerary-settings";
import { readCurrentUser } from "@/lib/auth/current-user";
import { readItineraryForUser } from "@/lib/db/itineraries";

export const maxDuration = 180;

export const metadata: Metadata = {
  title: "מסלול שמור",
  description: "מסלול שנשמר לטיול בחשבון.",
};

export default function SavedItineraryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <h1 className="text-3xl font-semibold text-navy sm:text-4xl">מסלול הטיול</h1>
        <div className="mt-8">
          <Suspense fallback={<ItineraryView status="loading" demo={false} />}>
            <SavedItineraryContent params={params} />
          </Suspense>
        </div>
      </Container>
    </section>
  );
}

async function SavedItineraryContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const viewer = await readCurrentUser();
  if (!viewer) {
    redirect("/login");
  }

  const { id } = await params;
  const result = await readItineraryForUser(id, viewer.userId);
  if (!result.ok) {
    return <ItineraryView status="error" message="לא הצלחנו לטעון את המסלול. נסו שוב מאוחר יותר." demo={false} />;
  }

  if (!result.trip) {
    return (
      <div>
        <ItineraryView status="error" message="הטיול לא נמצא." demo={false} />
        <div className="mt-6">
          <Button href="/my-trips" variant="secondary">
            חזרה לטיולים שלי
          </Button>
        </div>
      </div>
    );
  }

  if (!result.itinerary) {
    const settings = readItinerarySettings();
    return (
      <GenerateItineraryForm
        tripId={id}
        destination={result.trip.destination}
        origin={result.trip.origin}
        interests={itineraryInterests}
        maxItineraryDays={settings.ok ? settings.settings.maxDays : null}
      />
    );
  }

  return (
    <ItineraryView
      status="ready"
      header={result.trip}
      itinerary={result.itinerary}
      demo={false}
      tripId={id}
    />
  );
}
