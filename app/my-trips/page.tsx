import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Container } from "@/components/layout/Container";
import { VerifyEmailNotice } from "@/components/auth/VerifyEmailForms";
import { TripCards } from "@/components/trips/TripCards";
import { Card } from "@/components/ui/Card";
import { readCurrentUser } from "@/lib/auth/current-user";
import { listSavedItineraryTripIds } from "@/lib/db/itineraries";
import { listTripsByUserId } from "@/lib/db/trips";

export const metadata: Metadata = {
  title: "הטיולים שלי",
  description: "הטיולים שנשמרו בחשבון.",
};

export default function MyTripsPage() {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <h1 className="text-3xl font-semibold text-navy sm:text-4xl">הטיולים שלי</h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-muted">
          כאן מופיעים רק הטיולים שנשמרו בחשבון המחובר.
        </p>
        <Suspense fallback={<TripListFallback />}>
          <MyTripsContent />
        </Suspense>
      </Container>
    </section>
  );
}

async function MyTripsContent() {
  await connection();
  const viewer = await readCurrentUser();
  if (!viewer) {
    redirect("/login");
  }

  const result = await listTripsByUserId(viewer.userId);
  const savedTripIds = await listSavedItineraryTripIds(viewer.userId);
  if (!result.ok || !savedTripIds) {
    return (
      <p role="alert" className="mt-8 text-sm font-medium text-red-600">
        לא הצלחנו לטעון את הטיולים. נסו שוב מאוחר יותר.
      </p>
    );
  }

  return (
    <>
      {viewer.emailVerified ? null : <VerifyEmailNotice />}
      <TripCards trips={result.trips} savedTripIds={savedTripIds} />
    </>
  );
}

function TripListFallback() {
  return (
    <Card className="mt-8">
      <p className="text-sm text-muted">טוען את הטיולים...</p>
    </Card>
  );
}
