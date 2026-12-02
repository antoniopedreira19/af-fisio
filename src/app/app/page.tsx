import { redirect } from "next/navigation";

import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import { destinoPadraoDaSessao } from "@/modules/identity/server/destino-pos-login";

export default async function AppIndexPage() {
  const sessao = await carregarSessaoAtual();
  if (!sessao) redirect("/login");
  redirect(destinoPadraoDaSessao(sessao.papeis));
}
