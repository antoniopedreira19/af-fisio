import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export type FormatoLogo = "png" | "jpg" | "webp";

export type LogoCarregada = {
  bytes: ArrayBuffer;
  formato: FormatoLogo;
};

export function formatoDoPath(path: string): FormatoLogo | null {
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "jpg";
  if (lower.endsWith(".webp")) return "webp";
  return null;
}

export async function carregarLogoClinica(
  path: string | null,
): Promise<LogoCarregada | null> {
  if (!path || path.trim().length === 0) return null;
  const formato = formatoDoPath(path);
  if (!formato) return null;

  const supabase = await createSupabaseServerClient();
  const { data } = supabase.storage.from("branding").getPublicUrl(path);
  const url = data?.publicUrl;
  if (!url) return null;

  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return { bytes: await res.arrayBuffer(), formato };
  } catch {
    return null;
  }
}
