import { Audience } from "@/components/home/Audience";
import { ClosingCta } from "@/components/home/ClosingCta";
import { FlightClarity } from "@/components/home/FlightClarity";
import { Hero } from "@/components/home/Hero";
import { HowItWorks } from "@/components/home/HowItWorks";
import { SampleItinerary } from "@/components/home/SampleItinerary";

export default function Home() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <SampleItinerary />
      <FlightClarity />
      <Audience />
      <ClosingCta />
    </>
  );
}
