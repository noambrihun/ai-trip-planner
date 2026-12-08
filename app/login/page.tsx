import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/auth/LoginForm";
import { Container } from "@/components/layout/Container";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "התחברות",
  description: "כניסה לחשבון במתכנן הטיולים.",
};

export default function LoginPage() {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <div className="mx-auto w-full max-w-md">
          <Card>
            <h1 className="text-3xl font-semibold text-navy">התחברות</h1>
            <p className="mt-3 text-sm leading-6 text-muted">
              נכנסים עם האימייל והסיסמה של החשבון.
            </p>
            <LoginForm />
            <p className="mt-6 text-sm text-muted">
              <Link href="/forgot-password" className="font-medium text-navy">
                שכחתי סיסמה
              </Link>
            </p>
            <p className="mt-3 text-sm text-muted">
              אין עדיין חשבון?{" "}
              <Link href="/register" className="font-medium text-navy">
                הרשמה
              </Link>
            </p>
          </Card>
        </div>
      </Container>
    </section>
  );
}
