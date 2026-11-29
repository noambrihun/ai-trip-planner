import Image from "next/image";
import { Container } from "@/components/layout/Container";
import { sampleHref } from "@/components/layout/site";
import { interests } from "@/components/home/content";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        className="pointer-events-none absolute -top-28 inset-s-[-12%] size-112 rounded-full bg-sky/25 blur-3xl"
        aria-hidden="true"
      />
      <Container className="grid items-center gap-12 py-14 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
        <div>
          <p className="text-sm font-semibold text-sky-deep">תכנון טיול בעברית</p>
          <h1 className="mt-3 max-w-xl text-[2.05rem] font-semibold leading-[1.28] text-navy sm:text-5xl sm:leading-[1.2]">
            מסלול יומי שנבנה סביב היעד, התאריכים והתקציב
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-muted">
            מזינים יעד, עיר יציאה, תאריכים, תקציב, מספר מטיילים ותחומי עניין.
            מקבלים סדר יום בעברית: בוקר, צהריים וערב, עם הערכת עלות לכל פעילות.
          </p>
          <p className="mt-4 max-w-xl text-base leading-7 text-navy">
            מחיר הטיסה נפתח באתר ההזמנות, שם הוא מתעדכן. כאן מופיעה רק הערכת שהייה.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button href={sampleHref} size="lg">
              מסלול לדוגמה
            </Button>
            <Button href="#how-it-works" variant="secondary" size="lg">
              איך זה עובד
            </Button>
          </div>
          <ul className="mt-8 flex flex-wrap gap-2" aria-label="תחומי עניין לדוגמה">
            {interests.map((interest) => (
              <li
                key={interest}
                className="rounded-full bg-sky-soft px-3 py-1 text-sm font-medium text-navy"
              >
                {interest}
              </li>
            ))}
          </ul>
        </div>

        <article className="overflow-hidden rounded-[1.75rem] bg-paper shadow-[0_24px_60px_-32px_rgba(11,31,58,0.55)] ring-1 ring-navy/10">
          <div className="relative aspect-16/10">
            <Image
              src="/images/athens.jpg"
              alt="הפרתנון באתונה, עמודי שיש על רקע שמיים בהירים"
              fill
              priority
              sizes="(min-width: 1024px) 520px, 100vw"
              className="object-cover"
            />
          </div>
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-sky-deep">דוגמה להמחשה</p>
                <p className="mt-1 text-2xl font-semibold text-navy">אתונה, ארבעה ימים</p>
              </div>
              <Badge>הערכת AI</Badge>
            </div>

            <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <div>
                <p className="text-xs text-muted">יציאה</p>
                <p className="mt-1 font-semibold">תל אביב</p>
              </div>
              <div className="h-px w-8 bg-sky sm:w-12" aria-hidden="true" />
              <div className="text-end">
                <p className="text-xs text-muted">יעד</p>
                <p className="mt-1 font-semibold">אתונה</p>
              </div>
            </div>

            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-dashed border-line pt-5 text-sm">
              <div>
                <dt className="text-muted">תאריכים</dt>
                <dd className="mt-1 font-medium">
                  <span dir="ltr">12–16</span> ביוני
                </dd>
              </div>
              <div>
                <dt className="text-muted">מטיילים</dt>
                <dd className="mt-1 font-medium">2</dd>
              </div>
              <div>
                <dt className="text-muted">טווח שהייה ליום</dt>
                <dd className="mt-1 font-medium">
                  <span dir="ltr">₪200–350</span>
                  <span className="text-muted"> לנוסע, בלי טיסה</span>
                </dd>
              </div>
              <div>
                <dt className="text-muted">טיסה</dt>
                <dd className="mt-1 font-medium">מחיר חי באתר ההזמנות</dd>
              </div>
            </dl>
          </div>
        </article>
      </Container>
    </section>
  );
}
