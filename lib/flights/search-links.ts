import type { ValidTripForm } from "@/lib/validators/trip-form";

export type FlightSearchLink = {
  provider: "Google Flights" | "KAYAK" | "Skyscanner";
  href: string;
};

const airportCode = /^[A-Za-z]{3}$/;

function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatSkyscannerDate(date: Date): string {
  return formatIsoDate(date).slice(2).replaceAll("-", "");
}

function buildGoogleFlightsLink(trip: ValidTripForm, departure: string, ret: string): FlightSearchLink {
  const query = `Flights from ${trip.origin} to ${trip.destination} on ${departure} through ${ret} ${trip.travelers} passengers`;

  return {
    provider: "Google Flights",
    href: `https://www.google.com/travel/flights?q=${encodeURIComponent(query)}`,
  };
}

function buildKayakLink(
  origin: string,
  destination: string,
  departure: string,
  ret: string,
  travelers: number,
): FlightSearchLink {
  return {
    provider: "KAYAK",
    href: `https://www.kayak.com/flights/${origin}-${destination}/${departure}/${ret}/${travelers}adults`,
  };
}

function buildSkyscannerLink(
  origin: string,
  destination: string,
  departure: Date,
  ret: Date,
  travelers: number,
): FlightSearchLink {
  const departCode = formatSkyscannerDate(departure);
  const returnCode = formatSkyscannerDate(ret);

  return {
    provider: "Skyscanner",
    href: `https://www.skyscanner.net/transport/flights/${origin.toLowerCase()}/${destination.toLowerCase()}/${departCode}/${returnCode}/?adultsv2=${travelers}&rtn=1`,
  };
}

export function buildFlightSearchLinks(trip: ValidTripForm): FlightSearchLink[] {
  const departure = formatIsoDate(trip.departureDate);
  const ret = formatIsoDate(trip.returnDate);
  const links = [buildGoogleFlightsLink(trip, departure, ret)];
  const origin = trip.origin;
  const destination = trip.destination;

  if (airportCode.test(origin) && airportCode.test(destination)) {
    const originCode = origin.toUpperCase();
    const destinationCode = destination.toUpperCase();
    links.push(
      buildKayakLink(originCode, destinationCode, departure, ret, trip.travelers),
      buildSkyscannerLink(
        originCode,
        destinationCode,
        trip.departureDate,
        trip.returnDate,
        trip.travelers,
      ),
    );
  }

  return links;
}
