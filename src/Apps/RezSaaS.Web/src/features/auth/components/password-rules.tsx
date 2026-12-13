import { Check, Circle } from "lucide-react";
import { PASSWORD_RULES } from "@/features/auth/lib/auth-errors";
import { cn } from "@/shared/lib/cn";

export function PasswordRules({ id, value }: { id?: string; value: string }) {
  return (
    <ul aria-label="Parola kuralları" className="grid gap-1.5 text-xs sm:grid-cols-2" id={id}>
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(value);
        return (
          <li
            className={cn(
              "flex items-center gap-1.5",
              met ? "text-[var(--rs-success)]" : "text-[var(--rs-muted)]"
            )}
            key={rule.id}
          >
            {met ? (
              <Check aria-hidden className="size-3.5 shrink-0" />
            ) : (
              <Circle aria-hidden className="size-3.5 shrink-0" />
            )}
            <span>
              {rule.label}
              <span className="sr-only">{met ? " (karşılandı)" : " (eksik)"}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
