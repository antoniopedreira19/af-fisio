// Mascara telefone BR para exibição: "(DDD) 9NNNN-NNNN" ou "(DDD) NNNN-NNNN".
// Aceita valor com qualquer pontuação, inclusive já formatado.
// Mantém o valor original se não tiver 10 ou 11 dígitos.
export function formatarTelefone(valor: string | null | undefined): string {
  if (!valor) return "—";
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length === 11) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
  }
  if (digitos.length === 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  }
  return valor;
}
