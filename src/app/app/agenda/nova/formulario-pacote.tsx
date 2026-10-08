export function FormularioPacote(_: {
  pacientes: Array<{ id: string; nome: string; telefone: string }>;
  servicos: Array<{ id: string; nome: string; duracao: number; preco: number }>;
  fisios: Array<{ id: string; nome: string }>;
}) {
  return (
    <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
      Formulário de pacote em breve.
    </div>
  );
}
