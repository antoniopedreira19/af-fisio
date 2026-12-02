import type { Papel } from "../domain/papeis";

/**
 * Rota padrão para onde o usuário é levado logo após autenticar e ao acessar /app.
 *
 * - Fisioterapeuta vai direto para a agenda (visão do dia dele).
 * - Os demais papéis (recepção, gestor, admin técnico) vão para o dashboard operacional.
 * - Usuário sem papel válido cai no /app/sem-permissao.
 */
export function destinoPadraoDaSessao(papeis: readonly Papel[]): string {
  if (papeis.length === 0) return "/app/sem-permissao";

  const apenasFisio =
    papeis.length === 1 && papeis[0] === "fisioterapeuta";
  if (apenasFisio) return "/app/agenda";

  const temPapelAdministrativo = papeis.some(
    (p) => p === "recepcao" || p === "gestor" || p === "admin_tecnico",
  );
  if (temPapelAdministrativo) return "/app/dashboard";

  return "/app/agenda";
}
