import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
});

const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedPublic: PublicEnv | null = null;
let cachedServer: ServerEnv | null = null;

/**
 * Resolve e valida as variaveis de ambiente publicas na primeira chamada.
 *
 * Lazy porque o Next.js importa modulos de rota em tempo de build. Validar
 * no import quebraria `next build` em ambientes sem `.env.local` (ex.: CI
 * ainda sem secrets configurados).
 */
export function getPublicEnv(): PublicEnv {
  if (cachedPublic) return cachedPublic;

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

  cachedPublic = parsed.data;
  return cachedPublic;
}

/**
 * Resolve e valida secrets server-side. Nao exportar para o cliente.
 * Usado apenas em Server Actions / Route Handlers.
 */
export function getServerEnv(): ServerEnv {
  if (cachedServer) return cachedServer;

  const parsed = serverEnvSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });

  if (!parsed.success) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY ausente. Configure no .env.local e na Vercel.",
    );
  }

  cachedServer = parsed.data;
  return cachedServer;
}
