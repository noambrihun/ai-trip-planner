"use client";

import { useActionState } from "react";
import { loginAccount, type LoginState } from "@/app/actions/login";
import { Button } from "@/components/ui/Button";

const fieldClassName = "h-11 w-full rounded-xl bg-mist px-3 text-navy ring-1 ring-line";

const initialState: LoginState = {
  message: null,
  fieldErrors: {},
  email: "",
};

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAccount, initialState);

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
        <label htmlFor="password" className="text-sm font-medium text-navy">
          סיסמה
        </label>
        <input
          id="password"
          name="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          aria-invalid={Boolean(state.fieldErrors.password?.length)}
          aria-describedby={state.fieldErrors.password?.length ? "password-error" : undefined}
          className={`${fieldClassName} mt-2`}
        />
        {state.fieldErrors.password?.map((error) => (
          <p
            key={error}
            id="password-error"
            role="alert"
            className="mt-2 text-sm font-medium text-red-600"
          >
            {error}
          </p>
        ))}
      </div>
      <div>
        <Button type="submit" disabled={pending} aria-busy={pending} className="w-full sm:w-auto">
          {pending ? <Spinner /> : null}
          {pending ? "מתחברים..." : "התחברות"}
        </Button>
      </div>
      {state.message ? (
        <p role="alert" className="text-sm font-medium text-red-600">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

function Spinner() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.2" opacity="0.35" />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
