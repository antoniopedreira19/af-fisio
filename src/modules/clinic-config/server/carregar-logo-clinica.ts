import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export type FormatoLogo = "png" | "jpg" | "webp";

export type LogoCarregada = {
  bytes: ArrayBuffer;
  formato: FormatoLogo;
};

export function formatoDoPath(p: string): FormatoLogo | null {
  const lower = p.toLowerCase();
  if (lower.endsWith(".png")) return "png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "jpg";
  if (lower.endsWith(".webp")) return "webp";
  return null;
}

async function carregarLogoFallback(): Promise<LogoCarregada | null> {
  // Fallback: a logo da sidebar (`public/logo-af.jpg`) quando a clínica
  // não configurou uma logo própria no Storage.
  try {
    const caminho = path.join(process.cwd(), "public", "logo-af.jpg");
    const buf = await readFile(caminho);
    const copia = new ArrayBuffer(buf.byteLength);
    new Uint8Array(copia).set(buf);
    return { bytes: copia, formato: "jpg" };
  } catch {
    return null;
  }
}

export async function carregarLogoClinica(
  storagePath: string | null,
): Promise<LogoCarregada | null> {
  if (!storagePath || storagePath.trim().length === 0) {
    return carregarLogoFallback();
  }
  const formato = formatoDoPath(storagePath);
  if (!formato) return carregarLogoFallback();

  const supabase = await createSupabaseServerClient();
  const { data } = supabase.storage.from("branding").getPublicUrl(storagePath);
  const url = data?.publicUrl;
  if (!url) return carregarLogoFallback();

  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return carregarLogoFallback();
    return { bytes: await res.arrayBuffer(), formato };
  } catch {
    return carregarLogoFallback();
  }
}
