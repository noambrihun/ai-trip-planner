import * as z from "zod";

const emailMessage = "יש להזין אימייל תקין.";
const emailLengthMessage = "האימייל ארוך מדי.";
const passwordMessage = "הסיסמה חייבת להכיל 8 עד 128 תווים.";
const confirmMessage = "הסיסמאות אינן תואמות.";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, { error: emailLengthMessage })
  .pipe(z.email({ error: emailMessage }));

export const recoveryEmailSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    password: z.string().min(8, { error: passwordMessage }).max(128, { error: passwordMessage }),
    confirmPassword: z.string(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        message: confirmMessage,
        path: ["confirmPassword"],
      });
    }
  });

export type RecoveryEmailErrors = { email?: string[] };
export type ResetPasswordErrors = { password?: string[]; confirmPassword?: string[] };

export function recoveryEmailErrors(error: z.ZodError): RecoveryEmailErrors {
  const errors: RecoveryEmailErrors = {};
  for (const issue of error.issues) {
    if (issue.path[0] !== "email") {
      continue;
    }
    const current = errors.email ?? [];
    if (!current.includes(issue.message)) {
      errors.email = [...current, issue.message];
    }
  }
  return errors;
}

export function resetPasswordErrors(error: z.ZodError): ResetPasswordErrors {
  const errors: ResetPasswordErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (field !== "password" && field !== "confirmPassword") {
      continue;
    }
    const current = errors[field] ?? [];
    if (!current.includes(issue.message)) {
      errors[field] = [...current, issue.message];
    }
  }
  return errors;
}
