import { Audience } from "@/components/home/Audience";
import { ClosingCta } from "@/components/home/ClosingCta";
import { FlightClarity } from "@/components/home/FlightClarity";
import { Hero } from "@/components/home/Hero";
import { HowItWorks } from "@/components/home/HowItWorks";
import { SampleItinerary } from "@/components/home/SampleItinerary";
import { TripForm } from "@/components/trip/TripForm";
import { itineraryInterests, readItinerarySettings } from "@/lib/ai/itinerary-settings";

export default function Home() {
  const settings = readItinerarySettings();

  return (
    <>
      <Hero />
      <TripForm
        interests={itineraryInterests}
        maxItineraryDays={settings.ok ? settings.settings.maxDays : null}
      />
      <HowItWorks />
      <SampleItinerary />
      <FlightClarity />
      <Audience />
      <ClosingCta />
    </>
  );
}
