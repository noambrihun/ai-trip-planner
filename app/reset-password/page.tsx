import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { Container } from "@/components/layout/Container";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "סיסמה חדשה",
  description: "בחירת סיסמה חדשה לחשבון.",
};

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <div className="mx-auto w-full max-w-md">
          <Card>
            <h1 className="text-3xl font-semibold text-navy">סיסמה חדשה</h1>
            <Suspense fallback={<p className="mt-6 text-sm text-muted">טוען את הקישור...</p>}>
              <ResetPasswordContent searchParams={searchParams} />
            </Suspense>
          </Card>
        </div>
      </Container>
    </section>
  );
}

async function ResetPasswordContent({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  await connection();
  const token = readToken(await searchParams);
  if (!token) {
    return (
      <>
        <p role="alert" className="mt-6 text-sm font-medium text-red-600">
          הקישור לא תקין או שפג תוקפו.
        </p>
        <p className="mt-6 text-sm text-muted">
          <Link href="/forgot-password" className="font-medium text-navy">
            בקשת קישור חדש
          </Link>
        </p>
      </>
    );
  }

  return (
    <>
      <p className="mt-3 text-sm leading-6 text-muted">בוחרים סיסמה חדשה לחשבון.</p>
      <ResetPasswordForm token={token} />
    </>
  );
}

function readToken(params: { token?: string | string[] }) {
  const value = Array.isArray(params.token) ? params.token[0] : params.token;
  return typeof value === "string" ? value : "";
}
