import type { Papel } from "./papeis";

/**
 * Capacidades declaradas na fatia vertical de acesso.
 *
 * Fonte autoritativa derivada de docs/security/permissions-matrix.md.
 * Deny-by-default: capacidades nao listadas aqui nao sao concedidas.
 */
export const CAPACIDADES = [
  "acesso.app",
  "usuarios.gerenciar",
] as const;

export type Capacidade = (typeof CAPACIDADES)[number];

/**
 * Mapa papel -> capacidades. Uma capacidade e concedida ao usuario se
 * ao menos um de seus papeis estiver listado como conferente.
 */
const PAPEIS_POR_CAPACIDADE: Record<Capacidade, readonly Papel[]> = {
  "acesso.app": ["recepcao", "fisioterapeuta", "gestor", "admin_tecnico"],
  "usuarios.gerenciar": ["admin_tecnico"],
};

/**
 * Calcula o conjunto de capacidades resultantes a partir dos papeis do usuario.
 * Uniao de capacidades, nunca intersecao.
 */
export function capacidadesDePapeis(papeis: readonly Papel[]): Set<Capacidade> {
  const resultado = new Set<Capacidade>();
  for (const capacidade of CAPACIDADES) {
    const conferentes = PAPEIS_POR_CAPACIDADE[capacidade];
    if (papeis.some((papel) => conferentes.includes(papel))) {
      resultado.add(capacidade);
    }
  }
  return resultado;
}

export function temCapacidade(
  papeis: readonly Papel[],
  capacidade: Capacidade,
): boolean {
  return capacidadesDePapeis(papeis).has(capacidade);
}
