export type DiaSemana = "seg" | "ter" | "qua" | "qui" | "sex" | "sab" | "dom";

export const DIAS_SEMANA: readonly DiaSemana[] = [
  "seg",
  "ter",
  "qua",
  "qui",
  "sex",
  "sab",
  "dom",
] as const;

// JS Date.getDay(): 0=dom, 1=seg, ..., 6=sab
const INDICE_JS: Record<DiaSemana, number> = {
  dom: 0,
  seg: 1,
  ter: 2,
  qua: 3,
  qui: 4,
  sex: 5,
  sab: 6,
};

export function gerarDatasRecorrentes(input: {
  diasSemana: readonly DiaSemana[];
  horario: string; // "HH:MM"
  inicio: string; // "YYYY-MM-DD"
  quantidade: number;
}): string[] {
  const { diasSemana, horario, inicio, quantidade } = input;
  if (diasSemana.length === 0 || quantidade <= 0) return [];

  const diasAlvo = new Set(diasSemana.map((d) => INDICE_JS[d]));
  const [y, m, d] = inicio.split("-").map(Number);
  const cursor = new Date(y, m - 1, d);
  const resultado: string[] = [];

  while (resultado.length < quantidade) {
    if (diasAlvo.has(cursor.getDay())) {
      const yyyy = cursor.getFullYear().toString().padStart(4, "0");
      const mm = (cursor.getMonth() + 1).toString().padStart(2, "0");
      const dd = cursor.getDate().toString().padStart(2, "0");
      resultado.push(`${yyyy}-${mm}-${dd}T${horario}`);
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return resultado;
}
