import {
  CAMPOS_OBRIGATORIOS_CONFIG,
  type ConfiguracaoClinica,
} from "./configuracao-types";

export function camposObrigatoriosPresentes(
  config: ConfiguracaoClinica,
): boolean {
  return CAMPOS_OBRIGATORIOS_CONFIG.every((campo) => {
    const valor = config[campo];
    return typeof valor === "string" && valor.trim().length > 0;
  });
}
