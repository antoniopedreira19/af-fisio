import { NextResponse } from "next/server";

import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";

export async function GET() {
  const sessao = await carregarSessaoAtual();

  if (!sessao) {
    return NextResponse.json(
      { erro: "nao_autenticado" },
      { status: 401 },
    );
  }

  return NextResponse.json({
    usuario_id: sessao.usuarioId,
    email: sessao.email,
    papeis: sessao.papeis,
    capacidades: Array.from(sessao.capacidades),
  });
}
