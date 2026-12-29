"use client";

import { useState } from "react";
import { showPlaceAddress } from "@/app/actions/show-place-address";

export function ShowPlaceAddress({
  tripId,
  date,
  part,
  index,
}: {
  tripId: string;
  date: string;
  part: "morning" | "afternoon" | "evening";
  index: number;
}) {
  const [address, setAddress] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onClick() {
    setPending(true);
    setMessage(null);
    const result = await showPlaceAddress({ tripId, date, part, index });
    setPending(false);
    if (result.address) {
      setAddress(result.address);
      return;
    }
    setMessage(result.message);
  }

  return (
    <div className="mt-3 min-w-0 text-sm">
      {address ? (
        <div className="rounded-xl bg-paper p-3 ring-1 ring-line">
          <p className="font-medium text-navy">כתובת</p>
          <p className="mt-1 leading-6 text-muted">{address}</p>
          <p className="mt-2 text-xs text-muted">Google Maps</p>
        </div>
      ) : (
        <button
          type="button"
          onClick={onClick}
          disabled={pending}
          className="inline-flex items-center justify-center rounded-xl bg-paper px-3 py-1.5 text-sm font-medium text-navy ring-1 ring-line transition-colors hover:bg-sky-soft disabled:opacity-60"
        >
          {pending ? "טוען כתובת..." : "הצג כתובת"}
        </button>
      )}
      {message ? <p className="mt-2 text-sm text-muted">{message}</p> : null}
    </div>
  );
}
