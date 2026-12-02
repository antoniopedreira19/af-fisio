// Busca endereço por CEP via ViaCEP.
// Sem chave, HTTPS, CORS liberado. Documentação: https://viacep.com.br/

export type EnderecoCep = {
  logradouro: string;
  bairro: string;
  cidade: string;
  uf: string;
};

export function normalizarCep(valor: string): string {
  return valor.replace(/\D/g, "").slice(0, 8);
}

export function formatarCep(valor: string): string {
  const d = normalizarCep(valor);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

export function cepCompleto(valor: string): boolean {
  return normalizarCep(valor).length === 8;
}

type ViaCepResposta = {
  cep?: string;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
  erro?: boolean | string;
};

export class CepNaoEncontradoError extends Error {
  constructor() {
    super("CEP não encontrado.");
    this.name = "CepNaoEncontradoError";
  }
}

export async function buscarCep(
  cep: string,
  signal?: AbortSignal,
): Promise<EnderecoCep> {
  const digitos = normalizarCep(cep);
  if (digitos.length !== 8) {
    throw new Error("CEP deve ter 8 dígitos.");
  }
  const resp = await fetch(`https://viacep.com.br/ws/${digitos}/json/`, {
    signal,
    cache: "force-cache",
  });
  if (!resp.ok) throw new Error(`ViaCEP respondeu ${resp.status}`);
  const dados = (await resp.json()) as ViaCepResposta;
  if (dados.erro) throw new CepNaoEncontradoError();
  return {
    logradouro: dados.logradouro ?? "",
    bairro: dados.bairro ?? "",
    cidade: dados.localidade ?? "",
    uf: dados.uf ?? "",
  };
}
