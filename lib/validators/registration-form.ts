import * as z from "zod";

export const registrationFields = ["username", "email", "password"] as const;

export type RegistrationField = (typeof registrationFields)[number];

export type RegistrationErrors = Partial<Record<RegistrationField, string[]>>;

export type RegistrationInput = {
  username: string;
  email: string;
  password: string;
};

const usernameMessage = "שם המשתמש חייב להכיל 2 עד 40 תווים.";
const usernameCharactersMessage = "שם המשתמש יכול להכיל אותיות, מספרים ורווחים.";
const emailMessage = "יש להזין אימייל תקין.";
const emailLengthMessage = "האימייל ארוך מדי.";
const passwordMessage = "הסיסמה חייבת להכיל 8 עד 128 תווים.";

const usernamePattern = /^[\p{L}\p{N}][\p{L}\p{N} .'-]*$/u;

export const registrationSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, { error: usernameMessage })
    .max(40, { error: usernameMessage })
    .regex(usernamePattern, { error: usernameCharactersMessage }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, { error: emailLengthMessage })
    .pipe(z.email({ error: emailMessage })),
  password: z.string().min(8, { error: passwordMessage }).max(128, { error: passwordMessage }),
});

export function registrationFieldErrors(error: z.ZodError): RegistrationErrors {
  const errors: RegistrationErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (!isRegistrationField(field)) {
      continue;
    }

    const current = errors[field] ?? [];
    if (!current.includes(issue.message)) {
      errors[field] = [...current, issue.message];
    }
  }

  return errors;
}

function isRegistrationField(value: PropertyKey): value is RegistrationField {
  return registrationFields.some((field) => field === value);
}
