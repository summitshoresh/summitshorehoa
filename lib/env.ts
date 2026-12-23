import "server-only";
import { z } from "zod";

// An empty line in the env file means "not configured".
const optional = z.string().trim().optional().transform((value) => value || undefined);

const schema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1),
  SITE_URL: z.url().transform((url) => url.replace(/\/+$/, "")),
  RESEND_API_KEY: optional,
  EMAIL_FROM: optional,
  HOA_TIME_ZONE: z.string().min(1).default("UTC"),
});

let cached: z.infer<typeof schema> | undefined;

/** Validated on first use, so a build does not need production secrets. */
export function env() {
  if (!cached) {
    const result = schema.safeParse(process.env);
    if (!result.success) {
      const names = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))].join(", ");
      throw new Error(`Missing or invalid environment variables: ${names}. See .env.example.`);
    }
    cached = result.data;
  }
  return cached;
}
