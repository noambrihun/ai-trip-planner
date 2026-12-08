import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { Container } from "@/components/layout/Container";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "שכחתי סיסמה",
  description: "בקשת קישור לבחירת סיסמה חדשה.",
};

export default function ForgotPasswordPage() {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <div className="mx-auto w-full max-w-md">
          <Card>
            <h1 className="text-3xl font-semibold text-navy">שכחתי סיסמה</h1>
            <p className="mt-3 text-sm leading-6 text-muted">
              מזינים את האימייל של החשבון. אם הוא קיים אצלנו, נשלח קישור לבחירת סיסמה חדשה.
            </p>
            <ForgotPasswordForm />
            <p className="mt-6 text-sm text-muted">
              <Link href="/login" className="font-medium text-navy">
                חזרה להתחברות
              </Link>
            </p>
          </Card>
        </div>
      </Container>
    </section>
  );
}
