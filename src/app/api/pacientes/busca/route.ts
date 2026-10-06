import { NextResponse } from "next/server";

import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { buscarPacientesParaAutocomplete } from "@/modules/patients/server/paciente-queries";

export async function GET(request: Request) {
  const resultado = await autorizar("pacientes.ler");
  if (!resultado.ok) {
    const status = resultado.motivo === "sem_sessao" ? 401 : 403;
    return NextResponse.json({ erro: resultado.motivo }, { status });
  }

  const url = new URL(request.url);
  const q = url.searchParams.get("q") ?? "";
  const pacientes = await buscarPacientesParaAutocomplete(q, 20);

  return NextResponse.json({
    pacientes: pacientes.map((p) => ({
      id: p.id,
      nome_completo: p.nome_completo,
      telefone: p.telefone,
      cpf: p.cpf,
    })),
  });
}
