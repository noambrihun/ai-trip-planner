import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

export function Card({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("rounded-2xl bg-paper p-6 ring-1 ring-line", className)}>
      {children}
    </div>
  );
}
