import { Slot } from "@radix-ui/react-slot";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/shared/lib/cn";

type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger"
  | "success";

type ButtonSize = "sm" | "md" | "lg";

type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  asChild?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
};

const variants: Record<ButtonVariant, string> = {
  primary:
    "rs-gradient-bg text-white shadow-[var(--rs-shadow-button)] hover:bg-[var(--rs-accent-strong)] hover:[background-image:none]",
  secondary:
    "bg-[var(--rs-surface)] text-[var(--rs-ink)] border border-[var(--rs-border)] hover:bg-[var(--rs-surface-muted)] hover:border-[var(--rs-border-strong)]",
  outline:
    "bg-transparent text-[var(--rs-accent-strong)] border border-[var(--rs-border-strong)] hover:bg-[var(--rs-accent-soft)]",
  ghost:
    "bg-transparent text-[var(--rs-muted)] hover:bg-[var(--rs-surface-muted)] hover:text-[var(--rs-ink)]",
  danger:
    "bg-[var(--status-declined-bg)] text-[var(--status-declined-fg)] border border-[color-mix(in_srgb,var(--status-declined-fg)_20%,transparent)] hover:border-[var(--status-declined-fg)]",
  success:
    "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-fg)] border border-[color-mix(in_srgb,var(--status-confirmed-fg)_20%,transparent)] hover:border-[var(--status-confirmed-fg)]"
};

const sizes: Record<ButtonSize, string> = {
  sm: "px-3 py-1.5 text-xs gap-1.5 min-h-9",
  md: "px-4 py-2 text-sm gap-2 min-h-10",
  lg: "px-5 py-2.5 text-sm gap-2 min-h-11"
};

export function Button({
  asChild = false,
  className,
  size = "md",
  variant = "primary",
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot : "button";

  return (
    <Component
      className={cn(
        "inline-flex items-center justify-center rounded-md font-medium transition-[background-color,border-color,color,transform] duration-[var(--rs-duration-fast)] ease-[var(--rs-ease-out)] active:translate-y-px",
        "focus:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-offset-2",
        "disabled:pointer-events-none disabled:opacity-40",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}
