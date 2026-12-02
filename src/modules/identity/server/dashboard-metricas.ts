import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export type MetricasDashboard = {
  hoje: {
    data_iso: string;
    consultas_total: number;
    consultas_concluidas: number;
    consultas_pendentes: number;
    consultas_canceladas_ou_falta: number;
    consultas_sem_fisio: number;
    proxima: {
      inicio_em: string;
      paciente_nome: string | null;
      servico_nome: string | null;
      fisioterapeuta_nome: string | null;
      status: string;
    } | null;
  };
  pacientes: {
    total: number;
    novos_30d: number;
  };
  equipe: {
    fisioterapeutas_ativos: number;
    servicos_ativos: number;
  };
  financeiro: {
    recebido_mes: number;
    saldo_aberto: number;
    cobrancas_abertas_qtd: number;
  };
};

type ConsultaHoje = {
  id: string;
  inicio_em: string;
  status: string;
  fisioterapeuta_id: string | null;
  paciente: { nome_completo: string } | { nome_completo: string }[] | null;
  servico: { nome: string } | { nome: string }[] | null;
  fisioterapeuta: { nome_completo: string } | { nome_completo: string }[] | null;
};

function hojeIsoBR(): string {
  const agora = new Date();
  const offsetMs = agora.getTimezoneOffset() * 60 * 1000;
  const brMs = agora.getTime() - 3 * 60 * 60 * 1000 - offsetMs;
  return new Date(brMs).toISOString().slice(0, 10);
}

function limitesDoDiaBR(data_iso: string): { inicio: string; fim: string } {
  const inicio = new Date(`${data_iso}T00:00:00-03:00`).toISOString();
  const fim = new Date(`${data_iso}T23:59:59.999-03:00`).toISOString();
  return { inicio, fim };
}

function inicioDoMesBR(): string {
  const agora = new Date();
  const brNow = new Date(agora.getTime() - 3 * 60 * 60 * 1000);
  const ano = brNow.getUTCFullYear();
  const mes = brNow.getUTCMonth() + 1;
  return new Date(`${ano}-${String(mes).padStart(2, "0")}-01T00:00:00-03:00`).toISOString();
}

function trintaDiasAtrasIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString();
}

function primeiro<T>(v: T | T[] | null): T | null {
  if (v == null) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

export async function carregarMetricasDashboard(): Promise<MetricasDashboard> {
  const supabase = await createSupabaseServerClient();
  const dataHoje = hojeIsoBR();
  const { inicio: inicioHoje, fim: fimHoje } = limitesDoDiaBR(dataHoje);
  const inicioMes = inicioDoMesBR();
  const trintaDias = trintaDiasAtrasIso();

  const [
    consultasHojeResp,
    totalPacientesResp,
    novosPacientesResp,
    fisiosAtivosResp,
    servicosAtivosResp,
    pagamentosMesResp,
    cobrancasAbertasResp,
  ] = await Promise.all([
    supabase
      .from("consultas")
      .select(
        `id, inicio_em, status, fisioterapeuta_id,
         paciente:pacientes!consultas_paciente_id_fkey (nome_completo),
         servico:servicos!consultas_servico_id_fkey (nome),
         fisioterapeuta:fisioterapeutas!consultas_fisioterapeuta_id_fkey (nome_completo)`,
      )
      .gte("inicio_em", inicioHoje)
      .lte("inicio_em", fimHoje)
      .order("inicio_em"),
    supabase.from("pacientes").select("id", { count: "exact", head: true }),
    supabase
      .from("pacientes")
      .select("id", { count: "exact", head: true })
      .gte("criado_em", trintaDias),
    supabase
      .from("fisioterapeutas")
      .select("id", { count: "exact", head: true })
      .eq("ativo", true),
    supabase
      .from("servicos")
      .select("id", { count: "exact", head: true })
      .eq("ativo", true),
    supabase
      .from("pagamentos")
      .select("valor_total")
      .eq("status", "ativo")
      .gte("recebido_em", inicioMes),
    supabase
      .from("vw_cobrancas")
      .select("valor, valor_alocado, status")
      .in("status", ["aberta", "parcial"]),
  ]);

  if (consultasHojeResp.error) throw consultasHojeResp.error;
  if (totalPacientesResp.error) throw totalPacientesResp.error;
  if (novosPacientesResp.error) throw novosPacientesResp.error;
  if (fisiosAtivosResp.error) throw fisiosAtivosResp.error;
  if (servicosAtivosResp.error) throw servicosAtivosResp.error;
  if (pagamentosMesResp.error) throw pagamentosMesResp.error;
  if (cobrancasAbertasResp.error) throw cobrancasAbertasResp.error;

  const consultasHoje = (consultasHojeResp.data ?? []) as unknown as ConsultaHoje[];
  const agoraIso = new Date().toISOString();
  const futurasPendentes = consultasHoje
    .filter(
      (c) =>
        c.inicio_em >= agoraIso &&
        (c.status === "agendada" || c.status === "confirmada"),
    )
    .sort((a, b) => a.inicio_em.localeCompare(b.inicio_em));
  const proximaBruta = futurasPendentes[0] ?? null;
  const pacienteProx = primeiro(proximaBruta?.paciente ?? null);
  const servicoProx = primeiro(proximaBruta?.servico ?? null);
  const fisioProx = primeiro(proximaBruta?.fisioterapeuta ?? null);

  const recebido_mes = (pagamentosMesResp.data ?? []).reduce(
    (s, p) => s + Number(p.valor_total ?? 0),
    0,
  );
  const saldo_aberto = (cobrancasAbertasResp.data ?? []).reduce(
    (s, c) => s + (Number(c.valor ?? 0) - Number(c.valor_alocado ?? 0)),
    0,
  );

  return {
    hoje: {
      data_iso: dataHoje,
      consultas_total: consultasHoje.length,
      consultas_concluidas: consultasHoje.filter((c) => c.status === "concluida").length,
      consultas_pendentes: consultasHoje.filter(
        (c) => c.status === "agendada" || c.status === "confirmada",
      ).length,
      consultas_canceladas_ou_falta: consultasHoje.filter(
        (c) => c.status === "cancelada" || c.status === "falta",
      ).length,
      consultas_sem_fisio: consultasHoje.filter((c) => !c.fisioterapeuta_id).length,
      proxima: proximaBruta
        ? {
            inicio_em: proximaBruta.inicio_em,
            paciente_nome: pacienteProx?.nome_completo ?? null,
            servico_nome: servicoProx?.nome ?? null,
            fisioterapeuta_nome: fisioProx?.nome_completo ?? null,
            status: proximaBruta.status,
          }
        : null,
    },
    pacientes: {
      total: totalPacientesResp.count ?? 0,
      novos_30d: novosPacientesResp.count ?? 0,
    },
    equipe: {
      fisioterapeutas_ativos: fisiosAtivosResp.count ?? 0,
      servicos_ativos: servicosAtivosResp.count ?? 0,
    },
    financeiro: {
      recebido_mes,
      saldo_aberto,
      cobrancas_abertas_qtd: (cobrancasAbertasResp.data ?? []).length,
    },
  };
}
