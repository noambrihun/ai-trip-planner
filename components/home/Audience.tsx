import { Container } from "@/components/layout/Container";
import { audiences } from "@/components/home/content";
import { Card } from "@/components/ui/Card";
import { SectionHeading } from "@/components/ui/SectionHeading";

export function Audience() {
  return (
    <section id="fit" className="scroll-mt-24 bg-paper py-16 sm:py-24">
      <Container className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
        <SectionHeading
          eyebrow="למי זה מתאים"
          title="לטיול שצריך סדר יום"
          description="מתאים לחופשה קצרה בעיר, לזוג או למשפחה, ולמי שרוצה להבין את קצב ההוצאות לפני שיוצאים."
        />
        <ul className="grid gap-4 sm:grid-cols-2">
          {audiences.map((item) => (
            <li key={item.title}>
              <Card className="h-full">
                <h3 className="text-lg font-semibold text-navy">{item.title}</h3>
                <p className="mt-2 leading-7 text-muted">{item.text}</p>
              </Card>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
