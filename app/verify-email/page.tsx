import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ConfirmVerificationForm, RequestVerificationForm } from "@/components/auth/VerifyEmailForms";
import { Container } from "@/components/layout/Container";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "אימות אימייל",
  description: "אימות כתובת האימייל של החשבון.",
};

export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <div className="mx-auto w-full max-w-md">
          <Card>
            <h1 className="text-3xl font-semibold text-navy">אימות אימייל</h1>
            <Suspense fallback={<p className="mt-6 text-sm text-muted">טוען את הקישור...</p>}>
              <VerifyEmailContent searchParams={searchParams} />
            </Suspense>
          </Card>
        </div>
      </Container>
    </section>
  );
}

async function VerifyEmailContent({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  await connection();
  const token = readToken(await searchParams);
  if (!token) {
    return (
      <>
        <p className="mt-3 text-sm leading-6 text-muted">
          אם החשבון קיים, אפשר לבקש קישור חדש לאימות האימייל.
        </p>
        <RequestVerificationForm />
        <p className="mt-6 text-sm text-muted">
          <Link href="/login" className="font-medium text-navy">
            חזרה להתחברות
          </Link>
        </p>
      </>
    );
  }

  return (
    <>
      <p className="mt-3 text-sm leading-6 text-muted">לוחצים כדי לאמת את האימייל של החשבון.</p>
      <ConfirmVerificationForm token={token} />
    </>
  );
}

function readToken(params: { token?: string | string[] }) {
  const value = Array.isArray(params.token) ? params.token[0] : params.token;
  return typeof value === "string" ? value : "";
}
