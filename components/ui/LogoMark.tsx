import { cn } from "@/components/ui/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-10 items-center justify-center rounded-xl bg-navy text-sky",
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" className="size-6" fill="none">
        <path
          d="M7 23c5.5-1.5 7.5-7 9.5-13"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="22.5" cy="8.5" r="2.4" fill="currentColor" />
        <circle cx="7.5" cy="23.5" r="1.7" fill="#ffffff" />
      </svg>
    </span>
  );
}
