"use client";

import { useActionState } from "react";
import { requestPasswordResetLink, type ForgotPasswordState } from "@/app/actions/forgot-password";
import { PendingMark } from "@/components/auth/PendingMark";
import { Button } from "@/components/ui/Button";

const fieldClassName = "h-11 w-full rounded-xl bg-mist px-3 text-navy ring-1 ring-line";

const initialState: ForgotPasswordState = {
  message: null,
  fieldErrors: {},
  email: "",
};

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordResetLink, initialState);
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
