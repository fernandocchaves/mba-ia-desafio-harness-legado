import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { defineConfig } from 'vitest/config'

// O banco de teste vem do api/.env que scripts/up.sh gera para esta cópia
// (DATABASE_URL_TEST = balcao_test do Postgres da cópia). Rode o up antes.
const arquivo = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {}

export default defineConfig({
  test: {
    include: ['test/integration/**/*.test.ts'],
    fileParallelism: false,
    env: {
      DATABASE_URL: arquivo.DATABASE_URL_TEST ?? '',
    },
  },
})
