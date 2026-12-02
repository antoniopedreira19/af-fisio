import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { calcularTaxaComparecimento } from "@/modules/patients/domain/paciente-stats";
import { listarFechamentoDoMes } from "@/modules/payouts/server/fechamento-queries";

import { anoMesEmBR, turnosNoMes } from "../domain/fisio-stats";
import { listarTurnosDoFisioEntre } from "./fisioterapeuta-queries";

export type KpisFisio = {
  consultas_mes: number;
  taxa_90d: number | null;
  a_receber: number | null;
  turnos_mes: number;
};

function primeiroDiaDoMesBRIso(ano: number, mes: number): string {
  return `${ano}-${String(mes).padStart(2, "0")}-01T00:00:00-03:00`;
}

function ultimoDiaDoMesBRIso(ano: number, mes: number): string {
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return `${ano}-${String(mes).padStart(2, "0")}-${String(ultimo).padStart(2, "0")}T23:59:59.999-03:00`;
}

export async function carregarKpisDoFisio({
  fisio_id,
  agora,
  podeVerRepasse,
}: {
  fisio_id: string;
  agora: Date;
  podeVerRepasse: boolean;
}): Promise<KpisFisio> {
  const { ano, mes } = anoMesEmBR(agora);
  const supabase = await createSupabaseServerClient();

  const inicioMes = primeiroDiaDoMesBRIso(ano, mes);
  const fimMes = ultimoDiaDoMesBRIso(ano, mes);
  const noventa = new Date(agora.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString();

  const primeiroDiaMes = `${ano}-${String(mes).padStart(2, "0")}-01`;
  const ultimoDiaMes = new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10);

  const [consultasMesResp, consultas90dResp, turnos, fechamento] =
    await Promise.all([
      supabase
        .from("consultas")
        .select("id", { count: "exact", head: true })
        .eq("fisioterapeuta_id", fisio_id)
        .eq("status", "concluida")
        .gte("concluida_em", inicioMes)
        .lte("concluida_em", fimMes),
      supabase
        .from("consultas")
        .select("status")
        .eq("fisioterapeuta_id", fisio_id)
        .gte("inicio_em", noventa),
      listarTurnosDoFisioEntre(fisio_id, primeiroDiaMes, ultimoDiaMes),
      podeVerRepasse
        ? listarFechamentoDoMes({ fisio_id, mes, ano })
        : Promise.resolve(null),
    ]);

  if (consultasMesResp.error) throw consultasMesResp.error;
  if (consultas90dResp.error) throw consultas90dResp.error;

  const consultas_mes = consultasMesResp.count ?? 0;
  const taxa_90d = calcularTaxaComparecimento(
    (consultas90dResp.data ?? []).map((c) => ({ status: c.status as string })),
  );
  const a_receber =
    fechamento === null
      ? null
      : fechamento
          .filter((l) => l.tipo === "turno" || l.pago)
          .reduce((s, l) => s + Number(l.repasse_dono), 0);
  const turnos_mes = turnosNoMes(
    turnos.map((t) => ({ data: t.data })),
    { ano, mes },
  );

  return { consultas_mes, taxa_90d, a_receber, turnos_mes };
}
