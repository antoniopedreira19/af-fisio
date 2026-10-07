import { z } from "zod";

import { TURNOS } from "./turno";

const turnoEscalaBase = z.object({
  fisioterapeuta_id: z.string().uuid("Selecione um fisioterapeuta."),
  data: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data no formato AAAA-MM-DD."),
  turno: z.enum(TURNOS),
});

export const turnoEscalaSchemaCriar = turnoEscalaBase.extend({
  idempotency_key: z.string().uuid(),
});

export const turnoEscalaSchemaRemover = z.object({
  id: z.string().uuid(),
});

export const copiarSemanaSchema = z.object({
  idempotency_key: z.string().uuid(),
  semana_origem: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data no formato AAAA-MM-DD (segunda-feira)."),
  semana_destino: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data no formato AAAA-MM-DD (segunda-feira)."),
});

export type DadosTurnoCriar = z.infer<typeof turnoEscalaSchemaCriar>;
export type DadosCopiarSemana = z.infer<typeof copiarSemanaSchema>;
