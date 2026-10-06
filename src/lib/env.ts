import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

let cached: PublicEnv | null = null;

/**
 * Resolve e valida as variaveis de ambiente publicas na primeira chamada.
 *
 * Lazy porque o Next.js importa modulos de rota em tempo de build. Validar
 * no import quebraria `next build` em ambientes sem `.env.local` (ex.: CI
 * ainda sem secrets configurados).
 */
export function getPublicEnv(): PublicEnv {
  if (cached) return cached;

  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });

  if (!parsed.success) {
    const missing = parsed.error.issues
      .map((issue) => issue.path.join("."))
      .join(", ");
    throw new Error(
      `Variaveis de ambiente invalidas ou ausentes: ${missing}. ` +
        "Verifique o arquivo .env.local.",
    );
  }

  cached = parsed.data;
  return cached;
}
