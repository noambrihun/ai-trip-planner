import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

const tones = {
  estimate: "bg-sky-soft text-navy",
  live: "bg-white/15 text-white ring-1 ring-white/25",
  quiet: "bg-paper text-navy ring-1 ring-line",
} as const;

export function Badge({
  tone = "estimate",
  children,
  className,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
