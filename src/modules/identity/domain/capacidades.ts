import type { Papel } from "./papeis";

/**
 * Capacidades declaradas na matriz de permissões.
 *
 * Fonte autoritativa derivada de docs/security/permissions-matrix.md
 * e docs/superpowers/specs/2026-10-06-agenda-minima-design.md.
 * Deny-by-default: capacidades não listadas aqui não são concedidas.
 */
export const CAPACIDADES = [
  "acesso.app",
  "usuarios.gerenciar",
  "pacientes.gerenciar",
  "pacientes.ler",
  "servicos.gerenciar",
  "servicos.ler",
  "fisioterapeutas.gerenciar",
  "fisioterapeutas.ler",
  "consultas.gerenciar",
  "consultas.ler.todas",
  "consultas.ler.proprias",
  "consultas.atualizar.status.proprias",
  "turnos.gerenciar",
  "turnos.ler.todos",
  "turnos.ler.proprios",
  "cobrancas.ler",
  "cobrancas.gerenciar",
  "pagamentos.ler",
  "pagamentos.gerenciar",
  "pagamentos.estornar",
  "pacotes.gerenciar",
  "prontuarios.ler.vinculados",
  "prontuarios.ler.todos",
  "prontuarios.editar.vinculados",
  "prontuarios.editar.todos",
  "prontuarios.exportar.vinculados",
  "prontuarios.exportar.todos",
  "evolucoes.gerenciar.proprias",
  "evolucoes.gerenciar.todas",
  "clinica.configurar",
  "repasses.ler.proprios",
  "repasses.ler.todos",
  "repasses.calcular",
  "repasses.fechar",
  "repasses.ajustar",
  "configuracoes_repasse.gerenciar",
] as const;

export type Capacidade = (typeof CAPACIDADES)[number];

/**
 * Mapa papel -> capacidades. Uma capacidade é concedida ao usuário se
 * ao menos um de seus papéis estiver listado como conferente.
 */
const PAPEIS_POR_CAPACIDADE: Record<Capacidade, readonly Papel[]> = {
  "acesso.app": ["recepcao", "fisioterapeuta", "gestor", "admin_tecnico"],
  "usuarios.gerenciar": ["admin_tecnico"],
  "pacientes.gerenciar": ["recepcao", "gestor", "admin_tecnico"],
  "pacientes.ler": ["recepcao", "fisioterapeuta", "gestor", "admin_tecnico"],
  "servicos.gerenciar": ["recepcao", "gestor", "admin_tecnico"],
  "servicos.ler": ["recepcao", "fisioterapeuta", "gestor", "admin_tecnico"],
  "fisioterapeutas.gerenciar": ["recepcao", "gestor", "admin_tecnico"],
  "fisioterapeutas.ler": ["recepcao", "fisioterapeuta", "gestor", "admin_tecnico"],
  "consultas.gerenciar": ["recepcao", "gestor", "admin_tecnico"],
  "consultas.ler.todas": ["recepcao", "gestor", "admin_tecnico"],
  "consultas.ler.proprias": ["fisioterapeuta"],
  "consultas.atualizar.status.proprias": ["fisioterapeuta"],
  "turnos.gerenciar": ["recepcao", "gestor", "admin_tecnico"],
  "turnos.ler.todos": ["recepcao", "gestor", "admin_tecnico"],
  "turnos.ler.proprios": ["fisioterapeuta"],
  "cobrancas.ler": ["recepcao", "gestor", "admin_tecnico"],
  "cobrancas.gerenciar": ["recepcao", "gestor", "admin_tecnico"],
  "pagamentos.ler": ["recepcao", "gestor", "admin_tecnico"],
  "pagamentos.gerenciar": ["recepcao", "gestor", "admin_tecnico"],
  "pagamentos.estornar": ["recepcao", "gestor", "admin_tecnico"],
  "pacotes.gerenciar": ["recepcao", "gestor", "admin_tecnico"],
  "prontuarios.ler.vinculados": ["fisioterapeuta"],
  "prontuarios.ler.todos": ["gestor", "admin_tecnico"],
  "prontuarios.editar.vinculados": ["fisioterapeuta"],
  "prontuarios.editar.todos": ["gestor", "admin_tecnico"],
  "prontuarios.exportar.vinculados": ["fisioterapeuta"],
  "prontuarios.exportar.todos": ["gestor", "admin_tecnico"],
  "evolucoes.gerenciar.proprias": ["fisioterapeuta"],
  "evolucoes.gerenciar.todas": ["gestor", "admin_tecnico"],
  "clinica.configurar": ["gestor", "admin_tecnico"],
  "repasses.ler.proprios": ["fisioterapeuta"],
  "repasses.ler.todos": ["gestor", "admin_tecnico"],
  "repasses.calcular": ["gestor", "admin_tecnico"],
  "repasses.fechar": ["gestor", "admin_tecnico"],
  "repasses.ajustar": ["gestor", "admin_tecnico"],
  "configuracoes_repasse.gerenciar": ["gestor", "admin_tecnico"],
};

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
