import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import type { Consulta } from "../domain/consulta-types";

export type ConsultaExpandida = Consulta & {
  paciente: { id: string; nome_completo: string; telefone: string } | null;
  servico: {
    id: string;
    nome: string;
    duracao_minutos: number;
    preco: number;
  } | null;
  fisioterapeuta: { id: string; nome_completo: string } | null;
  pacote: {
    id: string;
    quantidade_total: number;
    servico: { nome: string } | null;
  } | null;
  cobranca_status: "aberta" | "parcial" | "quitada" | "cancelada" | null;
  pacote_posicao: number | null;
};

type ConsultaBase = Consulta & Omit<ConsultaExpandida, keyof Consulta | "cobranca_status" | "pacote_posicao">;

async function anexarStatusCobranca(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  consultas: ConsultaBase[],
): Promise<Array<ConsultaBase & { cobranca_status: ConsultaExpandida["cobranca_status"] }>> {
  const ids = consultas.map((c) => c.id);
  if (ids.length === 0) return [];
  const { data } = await supabase
    .from("vw_cobrancas")
    .select("consulta_id, status")
    .in("consulta_id", ids);
  const mapa = new Map<string, ConsultaExpandida["cobranca_status"]>();
  for (const row of data ?? []) {
    if (row.consulta_id && row.status) mapa.set(row.consulta_id, row.status);
  }
  return consultas.map((c) => ({
    ...c,
    cobranca_status: mapa.get(c.id) ?? null,
  }));
}

async function anexarPosicoesDePacote(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  consultas: Array<ConsultaBase & { cobranca_status: ConsultaExpandida["cobranca_status"] }>,
): Promise<ConsultaExpandida[]> {
  const pacoteIds = Array.from(
    new Set(consultas.map((c) => c.pacote?.id).filter((x): x is string => Boolean(x))),
  );
  if (pacoteIds.length === 0) {
    return consultas.map((c) => ({ ...c, pacote_posicao: null })) as ConsultaExpandida[];
  }
  const { data } = await supabase
    .from("consultas")
    .select("id, pacote_id, inicio_em")
    .in("pacote_id", pacoteIds)
    .order("inicio_em");

  const porPacote = new Map<string, Array<{ id: string; inicio: string }>>();
  for (const s of data ?? []) {
    if (!s.pacote_id) continue;
    const arr = porPacote.get(s.pacote_id) ?? [];
    arr.push({ id: s.id, inicio: s.inicio_em });
    porPacote.set(s.pacote_id, arr);
  }
  const mapaPos = new Map<string, number>();
  for (const [, arr] of porPacote) {
    arr.forEach((s, idx) => mapaPos.set(s.id, idx + 1));
  }

  return consultas.map((c) => ({
    ...c,
    pacote_posicao: mapaPos.get(c.id) ?? null,
  })) as ConsultaExpandida[];
}

async function enriquecer(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  consultas: ConsultaBase[],
): Promise<ConsultaExpandida[]> {
  const comStatus = await anexarStatusCobranca(supabase, consultas);
  return anexarPosicoesDePacote(supabase, comStatus);
}

export type HistoricoMudanca =
  Database["public"]["Tables"]["historico_mudancas_consulta"]["Row"];

function limitesDoDiaBR(data_iso: string): { inicio: string; fim: string } {
  const inicio = new Date(`${data_iso}T00:00:00-03:00`).toISOString();
  const fim = new Date(`${data_iso}T23:59:59.999-03:00`).toISOString();
  return { inicio, fim };
}

function somarDiasISO(iso: string, dias: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const data = new Date(y, m - 1, d);
  data.setDate(data.getDate() + dias);
  return data.toISOString().slice(0, 10);
}

export function inicioDaSemanaBR(data_iso: string): string {
  const [y, m, d] = data_iso.split("-").map(Number);
  const data = new Date(y, m - 1, d);
  const diaSemana = data.getDay();
  const offset = diaSemana === 0 ? -6 : 1 - diaSemana;
  return somarDiasISO(data_iso, offset);
}

export const CONSULTA_EXPANDIDA_SELECT = `
  *,
  paciente:pacientes!consultas_paciente_id_fkey (id, nome_completo, telefone),
  servico:servicos!consultas_servico_id_fkey (id, nome, duracao_minutos, preco),
  fisioterapeuta:fisioterapeutas!consultas_fisioterapeuta_id_fkey (id, nome_completo),
  pacote:pacotes_sessao!consultas_pacote_id_fkey (
    id, quantidade_total,
    servico:servicos!pacotes_sessao_servico_id_fkey (nome)
  )
`;

export async function listarConsultasDoDia(
  data_iso: string,
): Promise<ConsultaExpandida[]> {
  const supabase = await createSupabaseServerClient();
  const { inicio, fim } = limitesDoDiaBR(data_iso);
  const { data, error } = await supabase
    .from("consultas")
    .select(CONSULTA_EXPANDIDA_SELECT)
    .gte("inicio_em", inicio)
    .lte("inicio_em", fim)
    .order("inicio_em");
  if (error) throw error;
  return enriquecer(supabase, (data ?? []) as unknown as ConsultaBase[]);
}

export async function listarConsultasDaSemana(
  data_iso: string,
): Promise<ConsultaExpandida[]> {
  const supabase = await createSupabaseServerClient();
  const inicioISO = inicioDaSemanaBR(data_iso);
  const fimISO = somarDiasISO(inicioISO, 5);
  const inicio = new Date(`${inicioISO}T00:00:00-03:00`).toISOString();
  const fim = new Date(`${fimISO}T23:59:59.999-03:00`).toISOString();
  const { data, error } = await supabase
    .from("consultas")
    .select(CONSULTA_EXPANDIDA_SELECT)
    .gte("inicio_em", inicio)
    .lte("inicio_em", fim)
    .order("inicio_em");
  if (error) throw error;
  return enriquecer(supabase, (data ?? []) as unknown as ConsultaBase[]);
}

export type StatusConsulta =
  Database["public"]["Enums"]["status_consulta"];
export type StatusPagamento =
  Database["public"]["Enums"]["status_cobranca"];

export type FiltroConsultas = {
  de?: string;
  ate?: string;
  paciente?: string;
  status?: ReadonlyArray<StatusConsulta>;
  pagamento?: ReadonlyArray<StatusPagamento>;
  fisioterapeuta_id?: string;
  pagina?: number;
  por_pagina?: number;
};

export type ResultadoConsultasPaginadas = {
  itens: ConsultaExpandida[];
  total: number;
  pagina: number;
  por_pagina: number;
  total_paginas: number;
};

export async function listarConsultasPaginadas(
  filtro: FiltroConsultas,
): Promise<ResultadoConsultasPaginadas> {
  const supabase = await createSupabaseServerClient();
  const pagina = Math.max(1, filtro.pagina ?? 1);
  const por_pagina = Math.max(1, Math.min(200, filtro.por_pagina ?? 50));

  let idsPermitidos: string[] | null = null;
  if (filtro.pagamento && filtro.pagamento.length > 0) {
    const { data: cobr } = await supabase
      .from("vw_cobrancas")
      .select("consulta_id")
      .in("status", filtro.pagamento as StatusPagamento[]);
    idsPermitidos = Array.from(
      new Set(
        (cobr ?? [])
          .map((r) => r.consulta_id)
          .filter((x): x is string => Boolean(x)),
      ),
    );
    if (idsPermitidos.length === 0) {
      return { itens: [], total: 0, pagina, por_pagina, total_paginas: 0 };
    }
  }

  const temBuscaPaciente = Boolean(filtro.paciente?.trim());
  const select = temBuscaPaciente
    ? `
      *,
      paciente:pacientes!consultas_paciente_id_fkey!inner (id, nome_completo, telefone),
      servico:servicos!consultas_servico_id_fkey (id, nome, duracao_minutos, preco),
      fisioterapeuta:fisioterapeutas!consultas_fisioterapeuta_id_fkey (id, nome_completo),
      pacote:pacotes_sessao!consultas_pacote_id_fkey (
        id, quantidade_total,
        servico:servicos!pacotes_sessao_servico_id_fkey (nome)
      )
    `
    : CONSULTA_EXPANDIDA_SELECT;

  let query = supabase
    .from("consultas")
    .select(select, { count: "exact" });

  if (filtro.de) {
    query = query.gte(
      "inicio_em",
      new Date(`${filtro.de}T00:00:00-03:00`).toISOString(),
    );
  }
  if (filtro.ate) {
    query = query.lte(
      "inicio_em",
      new Date(`${filtro.ate}T23:59:59.999-03:00`).toISOString(),
    );
  }
  if (filtro.status && filtro.status.length > 0) {
    query = query.in("status", filtro.status as StatusConsulta[]);
  }
  if (filtro.fisioterapeuta_id) {
    query = query.eq("fisioterapeuta_id", filtro.fisioterapeuta_id);
  }
  if (temBuscaPaciente) {
    query = query.ilike(
      "paciente.nome_completo",
      `%${filtro.paciente!.trim()}%`,
    );
  }
  if (idsPermitidos) {
    query = query.in("id", idsPermitidos);
  }

  const inicio = (pagina - 1) * por_pagina;
  const fim = inicio + por_pagina - 1;

  const { data, error, count } = await query
    .order("inicio_em", { ascending: false })
    .range(inicio, fim);
  if (error) throw error;

  const itens = await enriquecer(
    supabase,
    (data ?? []) as unknown as ConsultaBase[],
  );
  const total = count ?? itens.length;
  return {
    itens,
    total,
    pagina,
    por_pagina,
    total_paginas: Math.max(1, Math.ceil(total / por_pagina)),
  };
}

export async function buscarConsultaPorId(
  id: string,
): Promise<ConsultaExpandida | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("consultas")
    .select(CONSULTA_EXPANDIDA_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [enriched] = await enriquecer(supabase, [data as unknown as ConsultaBase]);
  return enriched ?? null;
}

export async function listarHistoricoConsulta(
  consulta_id: string,
): Promise<HistoricoMudanca[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("historico_mudancas_consulta")
    .select("*")
    .eq("consulta_id", consulta_id)
    .order("alterado_em", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function listarConsultasDoPaciente(
  paciente_id: string,
  limite = 50,
): Promise<ConsultaExpandida[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("consultas")
    .select(CONSULTA_EXPANDIDA_SELECT)
    .eq("paciente_id", paciente_id)
    .order("inicio_em", { ascending: false })
    .limit(limite);
  if (error) throw error;
  return enriquecer(supabase, (data ?? []) as unknown as ConsultaBase[]);
}
