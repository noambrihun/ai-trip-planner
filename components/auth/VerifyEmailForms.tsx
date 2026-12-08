"use client";

import { useActionState } from "react";
import {
  confirmVerificationLink,
  requestVerificationLink,
  sendMyVerificationLink,
  type VerifyConfirmState,
  type VerifyRequestState,
} from "@/app/actions/verify-email";
import { PendingMark } from "@/components/auth/PendingMark";
import { Button } from "@/components/ui/Button";

const fieldClassName = "h-11 w-full rounded-xl bg-mist px-3 text-navy ring-1 ring-line";

const requestInitial: VerifyRequestState = {
  message: null,
  fieldErrors: {},
  email: "",
};

const confirmInitial: VerifyConfirmState = {
  ok: false,
  message: null,
};

export function RequestVerificationForm() {
  const [state, action, pending] = useActionState(requestVerificationLink, requestInitial);
  const accepted = state.message === "אם יש חשבון עם האימייל הזה, נשלח קישור.";

  return (
    <form action={action} className="mt-8 grid gap-5" noValidate>
      <div>
        <label htmlFor="email" className="text-sm font-medium text-navy">
          אימייל
        </label>
        <input
          id="email"
          name="email"
          type="email"
          dir="ltr"
          autoComplete="email"
          defaultValue={state.email}
          aria-invalid={Boolean(state.fieldErrors.email?.length)}
          aria-describedby={state.fieldErrors.email?.length ? "email-error" : undefined}
          className={`${fieldClassName} mt-2`}
        />
        {state.fieldErrors.email?.map((error) => (
          <p key={error} id="email-error" role="alert" className="mt-2 text-sm font-medium text-red-600">
            {error}
          </p>
        ))}
      </div>
      <div>
        <Button type="submit" disabled={pending} aria-busy={pending} className="w-full sm:w-auto">
          {pending ? <PendingMark /> : null}
          {pending ? "שולחים..." : "שליחת קישור"}
        </Button>
      </div>
      {state.message ? (
        <p role={accepted ? "status" : "alert"} className={`text-sm font-medium ${accepted ? "text-navy" : "text-red-600"}`}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

export function ConfirmVerificationForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(confirmVerificationLink, confirmInitial);

  return (
    <form action={action} className="mt-8 grid gap-5">
      <input type="hidden" name="token" value={token} />
      <div>
        <Button type="submit" disabled={pending} aria-busy={pending} className="w-full sm:w-auto">
          {pending ? <PendingMark /> : null}
          {pending ? "מאמתים..." : "אימות האימייל"}
        </Button>
      </div>
      {state.message ? (
        <p role={state.ok ? "status" : "alert"} className={`text-sm font-medium ${state.ok ? "text-navy" : "text-red-600"}`}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

export function VerifyEmailNotice() {
  const [state, action, pending] = useActionState(sendMyVerificationLink, requestInitial);
  const calm = state.message === "הקישור נשלח." || state.message === "האימייל כבר מאומת.";

  return (
    <form action={action} className="mt-8 rounded-2xl bg-paper p-6 ring-1 ring-line">
      <p className="text-lg font-semibold text-navy">האימייל בחשבון עדיין לא אומת.</p>
      <p className="mt-2 text-sm leading-6 text-muted">אפשר לשלוח שוב קישור לאימות אל הכתובת של החשבון.</p>
      <div className="mt-6">
        <Button type="submit" disabled={pending} aria-busy={pending} className="w-full sm:w-auto">
          {pending ? <PendingMark /> : null}
          {pending ? "שולחים..." : "שליחת קישור לאימות"}
        </Button>
      </div>
      {state.message ? (
        <p role={calm ? "status" : "alert"} className={`mt-3 text-sm font-medium ${calm ? "text-navy" : "text-red-600"}`}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
