export const PAPEIS = [
  "recepcao",
  "fisioterapeuta",
  "gestor",
  "admin_tecnico",
] as const;

export type Papel = (typeof PAPEIS)[number];

export function ehPapelValido(valor: unknown): valor is Papel {
  return typeof valor === "string" && (PAPEIS as readonly string[]).includes(valor);
}
