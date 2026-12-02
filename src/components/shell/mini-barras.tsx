export function MiniBarras({
  valores,
  titulos,
}: {
  valores: number[];
  titulos: string[];
}) {
  const max = Math.max(1, ...valores);
  return (
    <div className="flex h-16 items-end gap-1" role="img" aria-label="Tendência mensal">
      {valores.map((v, i) => {
        const altura = Math.max(2, (v / max) * 100);
        return (
          <div
            key={i}
            className="flex-1 rounded-sm bg-primary/70"
            style={{ height: `${altura}%` }}
            title={`${titulos[i] ?? ""}: ${v}`}
            aria-label={`${titulos[i] ?? ""}: ${v}`}
          />
        );
      })}
    </div>
  );
}
