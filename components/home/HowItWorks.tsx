import { Container } from "@/components/layout/Container";
import { steps } from "@/components/home/content";
import { Card } from "@/components/ui/Card";
import { SectionHeading } from "@/components/ui/SectionHeading";

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 py-16 sm:py-24">
      <Container>
        <SectionHeading
          eyebrow="איך זה עובד"
          title="שלושה צעדים ממסלול עד חיפוש טיסה"
          description="קודם מבינים את היום ואת תקציב השהייה. אחר כך עוברים לאתר שבו מחיר הטיסה מתעדכן."
        />
        <ol className="mt-12 grid gap-5 lg:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title}>
              <Card className="h-full">
                <span className="inline-flex size-10 items-center justify-center rounded-xl bg-sky-soft text-sm font-semibold text-navy">
                  {index + 1}
                </span>
                <h3 className="mt-5 text-xl font-semibold text-navy">{step.title}</h3>
                <p className="mt-3 leading-7 text-muted">{step.text}</p>
              </Card>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
