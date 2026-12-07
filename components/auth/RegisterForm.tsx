"use client";

import { useActionState } from "react";
import { registerAccount, type RegisterState } from "@/app/actions/register";
import { Button } from "@/components/ui/Button";

const fieldClassName = "h-11 w-full rounded-xl bg-mist px-3 text-navy ring-1 ring-line";

const initialState: RegisterState = {
  ok: null,
  message: null,
  fieldErrors: {},
  values: { username: "", email: "" },
};

export function RegisterForm() {
  const [state, action, pending] = useActionState(registerAccount, initialState);

  return (
    <form action={action} className="mt-8 grid gap-5" noValidate>
      <Field
        id="username"
        label="שם משתמש"
        errors={state.fieldErrors.username}
        value={state.values.username}
      />
      <Field
        id="email"
        label="אימייל"
        type="email"
        dir="ltr"
        errors={state.fieldErrors.email}
        value={state.values.email}
      />
      <PasswordField errors={state.fieldErrors.password} />
      <div>
        <Button type="submit" disabled={pending} aria-busy={pending} className="w-full sm:w-auto">
          {pending ? <Spinner /> : null}
          {pending ? "נרשמים..." : "הרשמה"}
        </Button>
      </div>
      {state.message ? (
        <p
          role={state.ok ? "status" : "alert"}
          className={`text-sm font-medium ${state.ok ? "text-navy" : "text-red-600"}`}
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

function Field({
  id,
  label,
  errors,
  value,
  type = "text",
  dir,
}: {
  id: "username" | "email";
  label: string;
  errors?: string[];
  value: string;
  type?: "text" | "email";
  dir?: "ltr";
}) {
  const errorId = errors?.length ? `${id}-error` : undefined;
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        dir={dir}
        autoComplete={id === "email" ? "email" : "username"}
        defaultValue={value}
        aria-invalid={Boolean(errors?.length)}
        aria-describedby={errorId}
        className={`${fieldClassName} mt-2`}
      />
      {errors?.map((error) => (
        <p key={error} id={errorId} role="alert" className="mt-2 text-sm font-medium text-red-600">
          {error}
        </p>
      ))}
    </div>
  );
}

function PasswordField({ errors }: { errors?: string[] }) {
  const errorId = errors?.length ? "password-error" : undefined;
  return (
    <div>
      <label htmlFor="password" className="text-sm font-medium text-navy">
        סיסמה
      </label>
      <input
        id="password"
        name="password"
        type="password"
        dir="ltr"
        autoComplete="new-password"
        aria-invalid={Boolean(errors?.length)}
        aria-describedby={errorId}
        className={`${fieldClassName} mt-2`}
      />
      {errors?.map((error) => (
        <p key={error} id={errorId} role="alert" className="mt-2 text-sm font-medium text-red-600">
          {error}
        </p>
      ))}
    </div>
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
