import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Paciente } from "../domain/paciente-types";

export async function listarPacientes(
  opcoes: {
    busca?: string;
    incluirArquivados?: boolean;
    limite?: number;
  } = {},
): Promise<Paciente[]> {
  const { busca, incluirArquivados = false, limite = 100 } = opcoes;
  const supabase = await createSupabaseServerClient();

  let query = supabase
    .from("pacientes")
    .select("*")
    .order("nome_completo", { ascending: true })
    .limit(limite);

  if (!incluirArquivados) {
    query = query.eq("ativo", true);
  }

  if (busca && busca.trim()) {
    const termo = `%${busca.trim()}%`;
    const digitos = busca.replace(/\D+/g, "");
    const ors = [`nome_completo.ilike.${termo}`, `telefone.ilike.${termo}`];
    if (digitos.length >= 3) {
      ors.push(`cpf.ilike.%${digitos}%`);
    }
    query = query.or(ors.join(","));
  }

  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function buscarPacientePorId(id: string): Promise<Paciente | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("pacientes")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function buscarPacientesParaAutocomplete(
  q: string,
  limite = 20,
): Promise<Paciente[]> {
  if (!q.trim()) return [];
  const normalizado = q.trim();
  const normalizadoDigitos = normalizado.replace(/\D+/g, "");

  const supabase = await createSupabaseServerClient();
  const ors: string[] = [`nome_completo.ilike.%${normalizado}%`];
  if (normalizadoDigitos.length >= 3) {
    ors.push(`telefone.ilike.%${normalizadoDigitos}%`);
    if (normalizadoDigitos.length === 11) {
      ors.push(`cpf.eq.${normalizadoDigitos}`);
    }
  }

  const { data, error } = await supabase
    .from("pacientes")
    .select("*")
    .or(ors.join(","))
    .eq("ativo", true)
    .limit(limite);
  if (error) throw error;
  return data ?? [];
}
