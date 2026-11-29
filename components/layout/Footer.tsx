import { Container } from "@/components/layout/Container";
import { footerNav, site } from "@/components/layout/site";
import { LogoMark } from "@/components/ui/LogoMark";

export function Footer() {
  return (
    <footer className="border-t border-line bg-paper">
      <Container className="grid gap-10 py-12 md:grid-cols-2 lg:grid-cols-[1.4fr_0.8fr_1.1fr]">
        <div>
          <div className="flex items-center gap-3">
            <LogoMark />
            <div className="leading-none">
              <p dir="ltr" className="text-sm font-semibold text-navy">
                {site.name}
              </p>
              <p className="mt-1 text-xs text-muted">{site.tagline}</p>
            </div>
          </div>
          <p className="mt-5 max-w-sm text-sm leading-7 text-muted">{site.description}</p>
        </div>

        <nav aria-label="ניווט תחתון">
          <p className="text-sm font-semibold text-navy">בעמוד</p>
          <ul className="mt-4 space-y-3">
            {footerNav.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  className="text-sm text-muted transition-colors hover:text-navy"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="text-sm font-semibold text-navy">על המחירים</p>
          <p className="mt-4 text-sm leading-7 text-muted">{site.priceDisclaimer}</p>
        </div>
      </Container>

      <div className="border-t border-line">
        <Container className="py-4 text-sm text-muted">
          <span dir="ltr">© 2026 {site.name}</span>
        </Container>
      </div>
    </footer>
  );
}
