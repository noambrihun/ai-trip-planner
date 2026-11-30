import * as z from "zod";

export const tripFields = [
  "destination",
  "origin",
  "departureDate",
  "returnDate",
  "travelers",
  "budget",
] as const;

export type TripFieldName = (typeof tripFields)[number];

export type TripFormErrors = Partial<Record<TripFieldName, string[]>>;

export type ValidTripForm = {
  destination: string;
  origin: string;
  departureDate: Date;
  returnDate: Date;
  travelers: number;
  budget: number;
};

export type TripFormValidation =
  | { ok: true; data: ValidTripForm }
  | { ok: false; errors: TripFormErrors };

const destinationMessage = "יש להזין יעד";
const originMessage = "יש להזין עיר יציאה";
const departureInvalidMessage = "יש להזין תאריך יציאה תקין";
const returnInvalidMessage = "יש להזין תאריך חזרה תקין";
const departurePastMessage = "תאריך היציאה לא יכול להיות בעבר";
const returnOrderMessage = "תאריך החזרה חייב להיות לפחות יום אחרי תאריך היציאה";
const travelersMessage = "מספר הנוסעים חייב להיות מספר שלם של 1 לפחות";
const budgetMessage = "התקציב חייב להיות מספר של 1 לפחות";

const requiredText = (message: string) =>
  z.string().trim().min(1, { error: message });

function parseCalendarDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

function startOfTodayInIsrael(): Date {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [year, month, day] = today.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function calendarDate(invalidMessage: string) {
  return z.string().trim().transform((value, ctx) => {
    const date = parseCalendarDate(value);
    if (!date) {
      ctx.addIssue(invalidMessage);
      return z.NEVER;
    }
    return date;
  });
}

function numberFromForm(message: string, integer: boolean) {
  return z.union([z.string(), z.number()]).transform((value, ctx) => {
    const numeric =
      typeof value === "number" ? value : Number(value.trim());

    const valid =
      Number.isFinite(numeric) &&
      numeric >= 1 &&
      (!integer || Number.isInteger(numeric));

    if (!valid) {
      ctx.addIssue(message);
      return z.NEVER;
    }

    return numeric;
  });
}

function isAtLeastOneDayAfter(later: Date, earlier: Date): boolean {
  const minimum = new Date(earlier);
  minimum.setDate(minimum.getDate() + 1);
  return later >= minimum;
}

export const tripFormSchema = z
  .object({
    destination: requiredText(destinationMessage),
    origin: requiredText(originMessage),
    departureDate: calendarDate(departureInvalidMessage),
    returnDate: calendarDate(returnInvalidMessage),
    travelers: numberFromForm(travelersMessage, true),
    budget: numberFromForm(budgetMessage, false),
  })
  .superRefine((data, ctx) => {
    if (!(data.departureDate instanceof Date)) {
      return;
    }

    if (data.departureDate < startOfTodayInIsrael()) {
      ctx.addIssue({
        code: "custom",
        message: departurePastMessage,
        path: ["departureDate"],
      });
    }

    if (!(data.returnDate instanceof Date)) {
      return;
    }

    if (!isAtLeastOneDayAfter(data.returnDate, data.departureDate)) {
      ctx.addIssue({
        code: "custom",
        message: returnOrderMessage,
        path: ["returnDate"],
      });
    }
  }, { when: () => true });

function readFormValue(formData: FormData, name: TripFieldName): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function isTripField(value: PropertyKey): value is TripFieldName {
  return tripFields.some((field) => field === value);
}

export function validateTripForm(formData: FormData): TripFormValidation {
  const parsed = tripFormSchema.safeParse({
    destination: readFormValue(formData, "destination"),
    origin: readFormValue(formData, "origin"),
    departureDate: readFormValue(formData, "departureDate"),
    returnDate: readFormValue(formData, "returnDate"),
    travelers: readFormValue(formData, "travelers"),
    budget: readFormValue(formData, "budget"),
  });

  if (parsed.success) {
    return { ok: true, data: parsed.data };
  }

  const errors: TripFormErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (field === undefined || !isTripField(field)) {
      continue;
    }

    const current = errors[field] ?? [];
    if (!current.includes(issue.message)) {
      errors[field] = [...current, issue.message];
    }
  }

  return { ok: false, errors };
}
