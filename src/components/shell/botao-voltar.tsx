import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { cn } from "@/lib/utils";

export function BotaoVoltar({
  href,
  rotulo = "Voltar",
  className,
}: {
  href: string;
  rotulo?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={rotulo}
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-foreground",
        className,
      )}
    >
      <ArrowLeft className="size-4" />
      <span className="sr-only">{rotulo}</span>
    </Link>
  );
}
