import type { Papel } from "../domain/papeis";
import type { Capacidade } from "../domain/capacidades";

export type SessaoAutenticada = {
  usuarioId: string;
  email: string | null;
  papeis: readonly Papel[];
  capacidades: ReadonlySet<Capacidade>;
  precisaTrocarSenha: boolean;
};

export type ResultadoAutorizacao =
  | { ok: true; sessao: SessaoAutenticada }
  | { ok: false; motivo: "sem_sessao" | "sem_papel" | "sem_capacidade" };

export class ErroAutorizacao extends Error {
  constructor(
    public readonly motivo: "sem_sessao" | "sem_papel" | "sem_capacidade",
  ) {
    super(`Autorizacao negada: ${motivo}`);
    this.name = "ErroAutorizacao";
  }
}
