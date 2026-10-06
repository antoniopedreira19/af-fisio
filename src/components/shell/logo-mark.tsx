export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={
        "grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary text-xs font-black text-primary-foreground " +
        (className ?? "")
      }
      aria-hidden="true"
    >
      AF
    </span>
  );
}
