import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { Container } from "@/components/layout/Container";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "הרשמה",
  description: "פתיחת חשבון במתכנן הטיולים.",
};

export default function RegisterPage() {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <div className="mx-auto w-full max-w-md">
          <Card>
            <h1 className="text-3xl font-semibold text-navy">הרשמה</h1>
            <p className="mt-3 text-sm leading-6 text-muted">
              פותחים חשבון עם שם, אימייל וסיסמה. הסיסמה נשמרת מוצפנת.
            </p>
            <RegisterForm />
          </Card>
        </div>
      </Container>
    </section>
  );
}
