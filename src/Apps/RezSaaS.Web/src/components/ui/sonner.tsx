"use client"

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

const Toaster = ({ ...props }: ToasterProps) => {
  // Tema zorunlu acik (globals.css): OS dark tercihinde toast'lar koyu boyanmasin.
  return (
    <Sonner
      theme="light"
      position="top-right"
      duration={5000}
      richColors
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--rs-radius)",
          "--success-bg": "var(--status-confirmed-bg)",
          "--success-text": "var(--status-confirmed-fg)",
          "--success-border": "color-mix(in srgb, var(--status-confirmed-fg) 20%, transparent)",
          "--error-bg": "var(--status-declined-bg)",
          "--error-text": "var(--status-declined-fg)",
          "--error-border": "color-mix(in srgb, var(--status-declined-fg) 20%, transparent)",
          "--warning-bg": "var(--status-pending-bg)",
          "--warning-text": "var(--status-pending-fg)",
          "--warning-border": "color-mix(in srgb, var(--status-pending-fg) 20%, transparent)",
          "--info-bg": "var(--status-completed-bg)",
          "--info-text": "var(--status-completed-fg)",
          "--info-border": "color-mix(in srgb, var(--status-completed-fg) 20%, transparent)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
