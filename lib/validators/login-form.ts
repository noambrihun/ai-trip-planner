import * as z from "zod";

export const loginFields = ["email", "password"] as const;

export type LoginField = (typeof loginFields)[number];

export type LoginErrors = Partial<Record<LoginField, string[]>>;

const emailMessage = "יש להזין אימייל תקין.";
const emailLengthMessage = "האימייל ארוך מדי.";
const passwordMessage = "יש להזין סיסמה.";
const passwordLengthMessage = "הסיסמה ארוכה מדי.";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, { error: emailLengthMessage })
    .pipe(z.email({ error: emailMessage })),
  password: z.string().min(1, { error: passwordMessage }).max(128, { error: passwordLengthMessage }),
});

export function loginFieldErrors(error: z.ZodError): LoginErrors {
  const errors: LoginErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (field !== "email" && field !== "password") {
      continue;
    }

    const current = errors[field] ?? [];
    if (!current.includes(issue.message)) {
      errors[field] = [...current, issue.message];
    }
  }

  return errors;
}
