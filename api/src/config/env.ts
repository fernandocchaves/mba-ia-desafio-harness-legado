import { z } from 'zod'

// Único lugar da API que lê process.env (G5). Cada cópia recebe os próprios valores
// de scripts/up.sh (porta, banco, pasta de anexos, origem do front).
const schema = z.object({
  DATABASE_URL: z.string().min(1),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  JWT_SECRET: z.string().min(1).default('dev-secret'),
  AI_MODE: z.string().default('fake'),
  OPENAI_API_KEY: z.string().optional(),
  UPLOAD_DIR: z.string().min(1).default('/tmp/balcao/uploads'),
  // Origens do front desta cópia, separadas por vírgula.
  CORS_ORIGIN: z
    .string()
    .min(1)
    .default('http://localhost:5173')
    .transform((value) => value.split(',').map((origin) => origin.trim())),
  TRIAGE_INTERVAL_MS: z.coerce.number().int().positive().default(2000),
})

export const env = schema.parse(process.env)
