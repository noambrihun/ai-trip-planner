import { Container } from "@/components/layout/Container";
import { sampleDays } from "@/components/home/content";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";

export function SampleItinerary() {
  return (
    <section id="sample" className="scroll-mt-24 bg-paper py-16 sm:py-24">
      <Container>
        <SectionHeading
          eyebrow="מסלול לדוגמה"
          title="כך נראה יום באתונה"
          description="הדוגמה ממחישה את התצוגה. כל סכום כאן הוא הערכת שהייה לנוסע, והטיסה נשארת מחוץ לחשבון הזה."
        />

        <article className="mt-12 overflow-hidden rounded-[1.75rem] bg-mist ring-1 ring-line">
          <div className="border-b border-line px-6 py-6 sm:px-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-sky-deep">אתונה מתוך תל אביב</p>
                <h3 className="mt-1 text-2xl font-semibold text-navy">ארבעה ימים, שניים מטיילים</h3>
              </div>
              <Badge>הערכת AI</Badge>
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-muted">יציאה</dt>
                <dd className="mt-1 font-medium text-navy">תל אביב</dd>
              </div>
              <div>
                <dt className="text-muted">יעד</dt>
                <dd className="mt-1 font-medium text-navy">אתונה</dd>
              </div>
              <div>
                <dt className="text-muted">תאריכים</dt>
                <dd className="mt-1 font-medium text-navy">
                  <span dir="ltr">12–16</span> ביוני
                </dd>
              </div>
              <div>
                <dt className="text-muted">מטיילים</dt>
                <dd className="mt-1 font-medium text-navy">2</dd>
              </div>
            </dl>
          </div>

          <ol className="grid lg:grid-cols-3">
            {sampleDays.map((day) => (
              <li
                key={day.title}
                className="border-b border-line p-6 last:border-b-0 sm:p-8 lg:border-b-0 lg:border-e lg:last:border-e-0"
              >
                <h4 className="text-lg font-semibold text-navy">{day.title}</h4>
                <p className="mt-1 text-sm text-muted">{day.place}</p>
                <ul className="mt-6 space-y-5">
                  {day.activities.map((activity) => (
                    <li key={activity.name} className="border-t border-line pt-5 first:border-t-0 first:pt-0">
                      <p className="text-xs font-semibold text-sky-deep">{activity.part}</p>
                      <p className="mt-2 font-semibold text-navy">{activity.name}</p>
                      <p className="mt-1 text-sm leading-6 text-muted">{activity.detail}</p>
                      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                        <span className="text-muted">{activity.duration}</span>
                        <span className="text-line" aria-hidden="true">
                          |
                        </span>
                        <span>
                          <span className="text-muted">הערכה </span>
                          <span dir="ltr" className="font-semibold text-navy">
                            {activity.estimate}
                          </span>
                        </span>
                      </p>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>

          <div className="border-t border-line px-6 py-5 sm:px-8">
            <p className="text-sm font-semibold text-navy">היום הרביעי</p>
            <p className="mt-1 text-sm leading-6 text-muted">
              בוקר איטי ויציאה לשדה, בלי אתר נוסף. המסלול משאיר מרווח לפני הטיסה.
            </p>
          </div>
        </article>
        <div className="mt-8">
          <Button href="/itinerary-demo" variant="secondary">
            תצוגת הדגמה המלאה
          </Button>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
            המסך הזמני מציג נתוני הדגמה בלבד, לא מחירים שנבדקו ולא מסלול שנוצר בבינה מלאכותית.
          </p>
        </div>
      </Container>
    </section>
  );
}
