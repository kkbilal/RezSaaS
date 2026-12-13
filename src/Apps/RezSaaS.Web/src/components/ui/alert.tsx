import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/shared/lib/cn"

const alertVariants = cva(
  "relative grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-lg border border-l-[3px] px-4 py-3 text-sm has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr] has-[>svg]:gap-x-3 [&>svg]:size-4 [&>svg]:translate-y-0.5 [&>svg]:text-current",
  {
    variants: {
      variant: {
        default: "bg-card text-card-foreground border-l-input",
        // Statu ciftleri (V2/V18): yumusak zemin + koyu metin, sol 3px kenar.
        info: "border-[color-mix(in_srgb,var(--status-completed-fg)_20%,transparent)] border-l-[var(--status-completed-fg)] bg-[var(--status-completed-bg)] text-[var(--status-completed-fg)] *:data-[slot=alert-description]:text-[var(--status-completed-fg)]",
        success: "border-[color-mix(in_srgb,var(--status-confirmed-fg)_20%,transparent)] border-l-[var(--status-confirmed-fg)] bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-fg)] *:data-[slot=alert-description]:text-[var(--status-confirmed-fg)]",
        warning: "border-[color-mix(in_srgb,var(--status-pending-fg)_20%,transparent)] border-l-[var(--status-pending-fg)] bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)] *:data-[slot=alert-description]:text-[var(--status-pending-fg)]",
        destructive:
          "border-[color-mix(in_srgb,var(--status-declined-fg)_20%,transparent)] border-l-[var(--status-declined-fg)] bg-[var(--status-declined-bg)] text-[var(--status-declined-fg)] *:data-[slot=alert-description]:text-[var(--status-declined-fg)] [&>svg]:text-current",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "col-start-2 line-clamp-1 min-h-4 font-medium tracking-tight",
        className
      )}
      {...props}
    />
  )
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "col-start-2 grid justify-items-start gap-1 text-sm text-muted-foreground [&_p]:leading-relaxed",
        className
      )}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription }
