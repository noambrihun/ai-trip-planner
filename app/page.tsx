import { Audience } from "@/components/home/Audience";
import { ClosingCta } from "@/components/home/ClosingCta";
import { FlightClarity } from "@/components/home/FlightClarity";
import { Hero } from "@/components/home/Hero";
import { HowItWorks } from "@/components/home/HowItWorks";
import { SampleItinerary } from "@/components/home/SampleItinerary";
import { TripForm } from "@/components/trip/TripForm";

export default function Home() {
  return (
    <>
      <Hero />
      <TripForm />
      <HowItWorks />
      <SampleItinerary />
      <FlightClarity />
      <Audience />
      <ClosingCta />
    </>
  );
}
