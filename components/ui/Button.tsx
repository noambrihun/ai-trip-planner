import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

const variants = {
  primary: "bg-navy text-white hover:bg-navy-soft",
  secondary: "bg-paper text-navy ring-1 ring-line hover:bg-sky-soft",
  inverse: "bg-white text-navy hover:bg-sky-soft",
} as const;

const sizes = {
  md: "h-11 px-4 text-sm",
  lg: "h-12 px-5 text-base",
} as const;

type Variant = keyof typeof variants;
type Size = keyof typeof sizes;

type Common = {
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
};

type ButtonLinkProps = Common & {
  href: string;
  external?: boolean;
  onClick?: () => void;
};

type ButtonNativeProps = Common & {
  href?: undefined;
  type?: "button" | "submit";
  onClick?: () => void;
  disabled?: boolean;
  "aria-busy"?: boolean;
};

function isLinkButton(
  props: ButtonLinkProps | ButtonNativeProps,
): props is ButtonLinkProps {
  return typeof props.href === "string";
}

export function Button(props: ButtonLinkProps | ButtonNativeProps) {
  const className = cn(
    "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors",
    variants[props.variant ?? "primary"],
    sizes[props.size ?? "md"],
    props.className,
  );

  if (isLinkButton(props)) {
    if (props.external) {
      return (
        <a
          href={props.href}
          className={className}
          target="_blank"
          rel="noopener noreferrer"
          onClick={props.onClick}
        >
          {props.children}
        </a>
      );
    }

    return (
      <Link href={props.href} className={className} onClick={props.onClick}>
        {props.children}
      </Link>
    );
  }

  return (
    <button
      type={props.type ?? "button"}
      className={className}
      onClick={props.onClick}
      disabled={props.disabled}
      aria-busy={props["aria-busy"]}
    >
      {props.children}
    </button>
  );
}
