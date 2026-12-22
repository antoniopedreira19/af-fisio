import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function carregarLogoClinica(
  path: string | null,
): Promise<ArrayBuffer | null> {
  if (!path || path.trim().length === 0) return null;

  const supabase = await createSupabaseServerClient();
  const { data } = supabase.storage.from("branding").getPublicUrl(path);
  const url = data?.publicUrl;
  if (!url) return null;

  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}
