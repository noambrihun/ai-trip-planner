"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Container } from "@/components/layout/Container";
import { mainNav, sampleHref, site } from "@/components/layout/site";
import { logout } from "@/app/actions/logout";
import { Button } from "@/components/ui/Button";
import { LogoMark } from "@/components/ui/LogoMark";

export function Header({
  account,
  mobileAccount,
}: {
  account: ReactNode;
  mobileAccount: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function close() {
    setOpen(false);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/90 backdrop-blur-md">
      <div className="h-1 bg-navy" />
      <Container className="flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3" onClick={close}>
          <LogoMark />
          <span className="flex flex-col leading-none">
            <span dir="ltr" className="text-sm font-semibold text-navy">
              {site.name}
            </span>
            <span className="mt-1 text-xs text-muted">{site.tagline}</span>
          </span>
        </Link>

        <nav aria-label="ניווט ראשי" className="hidden items-center gap-7 lg:flex">
          {mainNav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-muted transition-colors hover:text-navy"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          {account}
          <Button href={sampleHref}>מסלול לדוגמה</Button>
        </div>

        <button
          type="button"
          className="inline-flex size-11 items-center justify-center rounded-xl border border-line text-navy lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((value) => !value)}
        >
          <span className="sr-only">{open ? "סגירת תפריט" : "פתיחת תפריט"}</span>
          {open ? <CloseIcon /> : <MenuIcon />}
        </button>
      </Container>

      {open ? (
        <nav
          id="mobile-nav"
          aria-label="ניווט במובייל"
          className="border-t border-line bg-paper lg:hidden"
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest("a")) {
              close();
            }
          }}
        >
          <Container className="flex flex-col gap-1 py-4">
            {mainNav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={close}
                className="rounded-xl px-3 py-3 text-base font-medium text-navy hover:bg-mist"
              >
                {item.label}
              </a>
            ))}
            {mobileAccount}
            <Button href={sampleHref} className="mt-3" onClick={close}>
              מסלול לדוגמה
            </Button>
          </Container>
        </nav>
      ) : null}
    </header>
  );
}

export function AccountMenu({
  viewer,
  stacked = false,
  onNavigate,
}: {
  viewer: { username: string } | null;
  stacked?: boolean;
  onNavigate?: () => void;
}) {
  if (viewer) {
    return (
      <div className={stacked ? "mt-3 grid gap-3" : "flex items-center gap-3"}>
        <Link
          href="/my-trips"
          onClick={onNavigate}
          className={
            stacked
              ? "block rounded-xl px-3 py-3 text-base font-medium text-navy hover:bg-mist"
              : "text-sm font-medium text-muted transition-colors hover:text-navy"
          }
        >
          הטיולים שלי
        </Link>
        <span
          className={
            stacked
              ? "truncate px-3 text-sm font-medium text-navy"
              : "max-w-32 truncate text-sm font-medium text-navy"
          }
          title={viewer.username}
        >
          {viewer.username}
        </span>
        <form action={logout}>
          <Button type="submit" variant="secondary" className={stacked ? "w-full" : undefined}>
            התנתקות
          </Button>
        </form>
      </div>
    );
  }

  return (
    <div className={stacked ? "mt-3 grid gap-3" : "flex items-center gap-2"}>
      <Button href="/login" variant="secondary" className={stacked ? "w-full" : undefined} onClick={onNavigate}>
        התחברות
      </Button>
      <Button href="/register" variant="secondary" className={stacked ? "w-full" : undefined} onClick={onNavigate}>
        הרשמה
      </Button>
    </div>
  );
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden="true">
      <path
        d="M4 7h16M4 12h16M4 17h16"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden="true">
      <path
        d="M6 6l12 12M18 6L6 18"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
