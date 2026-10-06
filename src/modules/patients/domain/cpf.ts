export function normalizarCpf(valor: string): string {
  return valor.replace(/\D+/g, "");
}

export function cpfValido(cpf: string): boolean {
  const digitos = normalizarCpf(cpf);
  if (digitos.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digitos)) return false;

  const calcularDigito = (base: string): number => {
    let soma = 0;
    for (let i = 0; i < base.length; i += 1) {
      soma += Number(base[i]) * (base.length + 1 - i);
    }
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };

  const d1 = calcularDigito(digitos.slice(0, 9));
  if (d1 !== Number(digitos[9])) return false;

  const d2 = calcularDigito(digitos.slice(0, 10));
  if (d2 !== Number(digitos[10])) return false;

  return true;
}
