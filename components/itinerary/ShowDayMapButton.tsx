"use client";

export function ShowDayMapButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-paper px-3 text-sm font-medium text-navy ring-1 ring-line transition-colors hover:bg-sky-soft"
    >
      <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" aria-hidden="true">
        <path
          d="M9 4.5 4.5 6.2v13.1L9 17.6l6 2.1 4.5-1.7V4.9L15 6.6 9 4.5Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M9 4.5v13.1M15 6.6v13.1" stroke="currentColor" strokeWidth="1.8" />
      </svg>
      הצג במפה
    </button>
  );
}
