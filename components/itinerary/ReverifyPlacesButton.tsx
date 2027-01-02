"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reverifyPlacesAction } from "@/app/actions/reverify-places";
import { PendingMark } from "@/components/auth/PendingMark";

export function ReverifyPlacesButton({ tripId }: { tripId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="grid gap-2">
      <button
        type="button"
        disabled={pending}
        aria-busy={pending}
        onClick={() => {
          setMessage(null);
          startTransition(async () => {
            const result = await reverifyPlacesAction(tripId);
            setMessage(result.message);
            if (result.ok) {
              router.refresh();
            }
          });
        }}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-paper px-4 text-sm font-medium text-navy ring-1 ring-line hover:bg-sky-soft disabled:opacity-70"
      >
        {pending ? <PendingMark /> : null}
        אמת מחדש מקומות שלא אומתו
      </button>
      {message ? <p className="text-sm text-muted">{message}</p> : null}
    </div>
  );
}
