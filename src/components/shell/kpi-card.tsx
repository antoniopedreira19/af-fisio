export function KpiCard({
  rotulo,
  valor,
  legenda,
}: {
  rotulo: string;
  valor: string;
  legenda?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">
        {rotulo}
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{valor}</div>
      {legenda ? (
        <div className="mt-1 text-xs text-muted-foreground">{legenda}</div>
      ) : null}
    </div>
  );
}
