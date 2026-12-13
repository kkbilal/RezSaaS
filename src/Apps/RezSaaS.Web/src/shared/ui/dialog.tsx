"use client";

import { Dialog as DialogPrimitive } from "radix-ui";
import {
  createContext,
  useCallback,
  useContext,
  type ComponentPropsWithoutRef,
  type ReactNode
} from "react";
import { cn } from "@/shared/lib/cn";

/*
  Platform operasyon dialoglari icin modal katmani. Radix Dialog primitifleri uzerine
  kurulu: focus trap, ilk alana focus, kapaninca focus'u tetikleyen elemana iade,
  Escape, arka sayfanin inert olmasi ve scroll kilidi Radix'ten gelir.

  Kullanim (degismedi): cagiran bileseni kosullu render eder;
    {open ? <DialogOverlay onEscapeKeyDown={close}><DialogFormPanel ...>...</DialogFormPanel></DialogOverlay> : null}
*/

type DialogHandlers = {
  onEscapeKeyDown?: () => void;
  onClose?: () => void;
};

const DialogHandlersContext = createContext<DialogHandlers>({});

type DialogOverlayProps = DialogHandlers & {
  children: ReactNode;
  className?: string;
};

type DialogPanelProps = ComponentPropsWithoutRef<"section"> & {
  descriptionId?: string;
  titleId?: string;
};

type DialogFormPanelProps = Omit<ComponentPropsWithoutRef<"form">, "title"> & {
  descriptionId?: string;
  titleId?: string;
  title?: ReactNode;
  submitLabel?: string;
  loading?: boolean;
  onClose?: () => void;
};

const panelClassName =
  "fade-up relative my-auto w-full max-w-2xl rounded-2xl border border-[var(--rs-border)] bg-[var(--rs-surface)] p-6 shadow-[var(--rs-shadow-lift)] outline-none";

function ignoreOpenChange() {
  // Acik/kapali durumunu cagiran bilesen yonetir (kosullu render).
}

export function DialogOverlay({ children, className, onEscapeKeyDown, onClose }: DialogOverlayProps) {
  return (
    <DialogHandlersContext.Provider value={{ onEscapeKeyDown, onClose }}>
      <DialogPrimitive.Root modal onOpenChange={ignoreOpenChange} open>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay
            className={cn(
              "fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-[rgba(28,25,23,0.45)] p-4",
              className
            )}
          >
            {children}
          </DialogPrimitive.Overlay>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </DialogHandlersContext.Provider>
  );
}

/**
 * Radix'in dialog'a verdigi aria-labelledby kimligini panel icindeki ilk basliga
 * baglar (cagiranlar basligi duz <h2> olarak yazar). titleId verilmisse o kullanilir.
 */
function useLabelledByHeading(titleId: string | undefined) {
  return useCallback(
    (node: HTMLElement | null) => {
      if (!node) {
        return;
      }
      if (titleId) {
        node.setAttribute("aria-labelledby", titleId);
        return;
      }
      const generatedId = node.getAttribute("aria-labelledby");
      const heading = node.querySelector<HTMLElement>("h1, h2, h3");
      if (!heading || !generatedId) {
        return;
      }
      if (heading.id) {
        node.setAttribute("aria-labelledby", heading.id);
      } else {
        heading.id = generatedId;
      }
    },
    [titleId]
  );
}

function useContentHandlers(onCloseOverride?: () => void) {
  const { onEscapeKeyDown, onClose } = useContext(DialogHandlersContext);
  const close = onClose ?? onCloseOverride;

  return {
    onEscapeKeyDown(event: KeyboardEvent) {
      if (!onEscapeKeyDown && !close) {
        event.preventDefault();
        return;
      }
      onEscapeKeyDown?.();
      close?.();
    },
    onPointerDownOutside(event: Event) {
      // Disari tiklama yalniz acik onClose verilmisse kapatir; form verisi kaybolmasin.
      if (!onClose) {
        event.preventDefault();
        return;
      }
      onClose();
    }
  };
}

export function DialogPanel({ children, className, descriptionId, titleId, ...props }: DialogPanelProps) {
  const handlers = useContentHandlers();
  const labelRef = useLabelledByHeading(titleId);

  return (
    <DialogPrimitive.Content asChild {...handlers}>
      <section
        aria-describedby={descriptionId}
        className={cn(panelClassName, className)}
        ref={labelRef}
        {...props}
      >
        {children}
      </section>
    </DialogPrimitive.Content>
  );
}

export function DialogFormPanel({
  children,
  className,
  descriptionId,
  titleId,
  title,
  submitLabel = "Kaydet",
  loading = false,
  onClose,
  ...props
}: DialogFormPanelProps) {
  const handlers = useContentHandlers(onClose);
  const labelRef = useLabelledByHeading(titleId);

  return (
    <DialogPrimitive.Content asChild {...handlers}>
      <form
        aria-describedby={descriptionId}
        className={cn(panelClassName, className)}
        ref={labelRef}
        {...props}
      >
        {title && <h2 id={titleId} className="text-xl font-semibold text-[var(--rs-ink)]">{title}</h2>}
        <div className="mt-5">{children}</div>
        {(onClose || submitLabel) && (
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="h-10 rounded-md border border-[var(--rs-border)] bg-[var(--rs-surface)] px-5 text-sm font-medium text-[var(--rs-ink)] hover:border-[var(--rs-border-strong)] hover:bg-[var(--rs-surface-muted)] focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-55"
              >
                İptal
              </button>
            )}
            {submitLabel && (
              <button
                type="submit"
                aria-busy={loading || undefined}
                disabled={loading}
                className="h-10 rounded-md bg-[var(--rs-accent)] px-5 text-sm font-medium text-white shadow-[var(--rs-shadow-button)] hover:bg-[var(--rs-accent-strong)] focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-55"
              >
                {loading ? "Kaydediliyor..." : submitLabel}
              </button>
            )}
          </div>
        )}
      </form>
    </DialogPrimitive.Content>
  );
}
