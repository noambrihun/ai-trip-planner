"use client";

import { useActionState } from "react";
import { chooseNewPassword, type ResetPasswordState } from "@/app/actions/reset-password";
import { PendingMark } from "@/components/auth/PendingMark";
import { Button } from "@/components/ui/Button";

const fieldClassName = "h-11 w-full rounded-xl bg-mist px-3 text-navy ring-1 ring-line";

const initialState: ResetPasswordState = {
  ok: false,
  message: null,
  fieldErrors: {},
};

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(chooseNewPassword, initialState);

  return (
    <form action={action} className="mt-8 grid gap-5" noValidate>
      <input type="hidden" name="token" value={token} />
      <div>
        <label htmlFor="password" className="text-sm font-medium text-navy">
          סיסמה חדשה
        </label>
        <input
          id="password"
          name="password"
          type="password"
          dir="ltr"
          autoComplete="new-password"
          aria-invalid={Boolean(state.fieldErrors.password?.length)}
          aria-describedby={state.fieldErrors.password?.length ? "password-error" : undefined}
          className={`${fieldClassName} mt-2`}
        />
        {state.fieldErrors.password?.map((error) => (
          <p key={error} id="password-error" role="alert" className="mt-2 text-sm font-medium text-red-600">
            {error}
          </p>
        ))}
      </div>
      <div>
        <label htmlFor="confirmPassword" className="text-sm font-medium text-navy">
          אימות סיסמה
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          dir="ltr"
          autoComplete="new-password"
          aria-invalid={Boolean(state.fieldErrors.confirmPassword?.length)}
          aria-describedby={
            state.fieldErrors.confirmPassword?.length ? "confirm-password-error" : undefined
          }
          className={`${fieldClassName} mt-2`}
        />
        {state.fieldErrors.confirmPassword?.map((error) => (
          <p
            key={error}
            id="confirm-password-error"
            role="alert"
            className="mt-2 text-sm font-medium text-red-600"
          >
            {error}
          </p>
        ))}
      </div>
      <div>
        <Button type="submit" disabled={pending} aria-busy={pending} className="w-full sm:w-auto">
          {pending ? <PendingMark /> : null}
          {pending ? "שומרים..." : "שמירת סיסמה"}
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
