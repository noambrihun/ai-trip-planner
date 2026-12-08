import type { CreateUserResult } from "@/lib/db/users";
import type { RegistrationErrors } from "@/lib/validators/registration-form";

export const registrationSuccessMessage = "ההרשמה הושלמה.";
const invalidMessage = "לא ניתן להשלים את ההרשמה עם הפרטים שהוזנו.";
const databaseMessage = "ההרשמה נכשלה. נסו שוב מאוחר יותר.";

export type RegistrationAccountState = {
  ok: boolean;
  message: string;
  fieldErrors: RegistrationErrors;
};

export function registrationAccountState(created: CreateUserResult): RegistrationAccountState {
  if (!created.ok && created.code === "invalid") {
    return { ok: false, message: invalidMessage, fieldErrors: created.fieldErrors };
  }
  if (!created.ok && created.code === "duplicate") {
    return { ok: true, message: registrationSuccessMessage, fieldErrors: {} };
  }
  if (!created.ok) {
    return { ok: false, message: databaseMessage, fieldErrors: {} };
  }
  return { ok: true, message: registrationSuccessMessage, fieldErrors: {} };
}
