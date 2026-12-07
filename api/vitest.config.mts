import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // Testes unitários não abrem conexão; o valor só satisfaz a validação de src/config/env.
    env: { DATABASE_URL: 'postgresql://testes-unitarios-sem-banco/balcao', AI_MODE: 'fake' },
  },
})
