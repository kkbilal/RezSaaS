import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/shared/lib/cn";

type CardProps = ComponentPropsWithoutRef<"section"> & {
  interactive?: boolean;
};

export function Card({
  className,
  interactive = false,
  ...props
}: CardProps) {
  return (
    <section
      className={cn(
        "rounded-lg border border-[var(--rs-border)] bg-[var(--rs-surface)] transition-[border-color,box-shadow] duration-[var(--rs-duration-base)] ease-[var(--rs-ease-out)]",
        interactive &&
          "cursor-pointer hover:border-[color-mix(in_srgb,var(--rs-accent)_40%,transparent)] hover:shadow-[var(--rs-shadow-lift)]",
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: ComponentPropsWithoutRef<"div">) {
  return <div className={cn("space-y-2", className)} {...props} />;
}

export function CardTitle({ className, ...props }: ComponentPropsWithoutRef<"h2">) {
  return (
    <h2
      className={cn(
        "text-xl font-semibold tracking-[-0.01em] text-[var(--rs-ink)]",
        className
      )}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: ComponentPropsWithoutRef<"p">) {
  return (
    <p
      className={cn("text-sm leading-6 text-[var(--rs-muted)]", className)}
      {...props}
    />
  );
}
