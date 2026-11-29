import { Container } from "@/components/layout/Container";
import { sampleHref } from "@/components/layout/site";
import { Button } from "@/components/ui/Button";

export function ClosingCta() {
  return (
    <section className="py-16 sm:py-24" aria-labelledby="closing-title">
      <Container>
        <div className="rounded-[1.75rem] bg-navy px-6 py-12 text-white sm:px-12 sm:py-16">
          <p className="text-sm font-semibold text-sky">לפני שסוגרים כרטיס</p>
          <h2
            id="closing-title"
            className="mt-3 max-w-xl text-3xl font-semibold leading-snug sm:text-4xl"
          >
            קודם רואים את היום, אחר כך בודקים מחיר טיסה
          </h2>
          <p className="mt-4 max-w-xl text-lg leading-8 text-white/80">
            המסלול מסדר את השהייה ואת הערכת העלות. מחיר הכרטיס נשאר באתר ההזמנות.
          </p>
          <div className="mt-8">
            <Button href={sampleHref} variant="inverse" size="lg">
              למסלול הדוגמה
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
