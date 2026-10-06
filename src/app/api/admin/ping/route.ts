import { NextResponse } from "next/server";

import {
  autorizar,
  carregarSessaoAtual,
} from "@/modules/identity/server/carregar-sessao";
import { registrarEventoAuditoria } from "@/modules/identity/server/auditoria";

export async function POST() {
  const resultado = await autorizar("usuarios.gerenciar");

  if (!resultado.ok) {
    if (resultado.motivo === "sem_sessao") {
      return NextResponse.json(
        { erro: "nao_autenticado" },
        { status: 401 },
      );
    }

    const atual = await carregarSessaoAtual();
    await registrarEventoAuditoria("acesso.negado", atual?.usuarioId ?? null, {
      rota: "/api/admin/ping",
      capacidade: "usuarios.gerenciar",
    });

    return NextResponse.json(
      { erro: "sem_permissao" },
      { status: 403 },
    );
  }

  return NextResponse.json({
    pong: true,
    usuario_id: resultado.sessao.usuarioId,
  });
}
