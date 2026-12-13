import { CircleAlert, CircleCheck, Info } from "lucide-react";
import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

type FormNoticeProps = {
  children: ReactNode;
  title?: string;
  tone: "error" | "info" | "success";
};

// Renk tek sinyal değil: her bildirim ikon + başlık/metin taşır.
export function FormNotice({ children, title, tone }: FormNoticeProps) {
  if (tone === "error") {
    return (
      <Alert role="alert" variant="destructive">
        <CircleAlert aria-hidden />
        {title ? <AlertTitle>{title}</AlertTitle> : null}
        <AlertDescription className="text-destructive/90">{children}</AlertDescription>
      </Alert>
    );
  }

  const Icon = tone === "success" ? CircleCheck : Info;

  return (
    <Alert
      className={tone === "success" ? "text-[var(--rs-success)]" : undefined}
      role="status"
    >
      <Icon aria-hidden />
      {title ? <AlertTitle className="text-foreground">{title}</AlertTitle> : null}
      <AlertDescription className="text-foreground">{children}</AlertDescription>
    </Alert>
  );
}
