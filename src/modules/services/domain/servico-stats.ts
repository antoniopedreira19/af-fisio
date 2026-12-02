const STATUS_COMPUTAVEIS = new Set(["concluida", "falta", "cancelada"]);

function anoMesBR(d: Date): { ano: number; mes: number } {
  // UTC-3 fixo (sem DST desde 2019).
  const br = new Date(d.getTime() - 3 * 60 * 60 * 1000);
  return { ano: br.getUTCFullYear(), mes: br.getUTCMonth() + 1 };
}

export function tendenciaMensal(
  consultas: { concluida_em: string | null; status: string }[],
  agora: Date,
  meses = 12,
): number[] {
  const buckets = new Array<number>(meses).fill(0);
  const alvo = anoMesBR(agora);
  for (const c of consultas) {
    if (c.status !== "concluida" || !c.concluida_em) continue;
    const ym = anoMesBR(new Date(c.concluida_em));
    const delta = (alvo.ano - ym.ano) * 12 + (alvo.mes - ym.mes);
    if (delta >= 0 && delta < meses) {
      buckets[meses - 1 - delta] += 1;
    }
  }
  return buckets;
}

export function taxaDeConclusao(
  consultas: { status: string }[],
): number | null {
  const computaveis = consultas.filter((c) => STATUS_COMPUTAVEIS.has(c.status));
  if (computaveis.length === 0) return null;
  const concluidas = computaveis.filter((c) => c.status === "concluida").length;
  return concluidas / computaveis.length;
}

export function ticketMedio(
  consultas: { preco_cobrado: number; status: string }[],
): number | null {
  const concluidas = consultas.filter((c) => c.status === "concluida");
  if (concluidas.length === 0) return null;
  const soma = concluidas.reduce((s, c) => s + Number(c.preco_cobrado), 0);
  return soma / concluidas.length;
}

export function rotulosMesesRecentes(agora: Date, meses = 12): string[] {
  const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const { ano, mes } = anoMesBR(agora);
  const rotulos: string[] = [];
  for (let i = meses - 1; i >= 0; i--) {
    let m = mes - i;
    let a = ano;
    while (m < 1) {
      m += 12;
      a -= 1;
    }
    rotulos.push(`${MES[m - 1]}/${String(a).slice(2)}`);
  }
  return rotulos;
}
