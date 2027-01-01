import type { RouteTravelMode } from "@/lib/google-maps/route-types";

export function RouteModeIcon({ mode }: { mode: RouteTravelMode }) {
  if (mode === "WALK") {
    return (
      <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" aria-hidden="true">
        <circle cx="13" cy="5" r="2" stroke="currentColor" strokeWidth="1.8" />
        <path
          d="M8 21.5 10.2 14 8 12.2 10.5 9.5 14 11l2.2 3.2M10.2 14l3.3 2.2L15 21.5"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (mode === "DRIVE") {
    return (
      <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" aria-hidden="true">
        <path
          d="M4.5 14.5 6.2 9.8A2 2 0 0 1 8.1 8.5h7.8a2 2 0 0 1 1.9 1.3l1.7 4.7"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M4 14.5h16v3.2a1.3 1.3 0 0 1-1.3 1.3H5.3A1.3 1.3 0 0 1 4 17.7v-3.2Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="7.5" cy="17.2" r="1.1" fill="currentColor" />
        <circle cx="16.5" cy="17.2" r="1.1" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" aria-hidden="true">
      <rect x="5" y="4.5" width="14" height="12" rx="2.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5 12.5h14M9 16.5v2.2M15 16.5v2.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="9" cy="14.6" r="0.9" fill="currentColor" />
      <circle cx="15" cy="14.6" r="0.9" fill="currentColor" />
    </svg>
  );
}
