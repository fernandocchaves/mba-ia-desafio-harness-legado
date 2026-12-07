// Regras de camada da API (G4, G6, G7, G9). O nome de cada regra é o ID do gate:
// scripts/gates.mjs lê a saída JSON e imprime "<ID> api/<arquivo>".
// tsPreCompilationDeps: true faz o cruiser enxergar `import type`, que o TypeScript apaga.
const express = '(^|/)node_modules/(@types/)?(express|express-serve-static-core|multer)(/|$)|^(express|multer)$'

module.exports = {
  forbidden: [
    {
      name: 'G4',
      comment: 'Rotas (src/http) não falam com o banco: usam serviços, nunca @prisma/client nem repositórios.',
      severity: 'error',
      from: { path: '^src/http/' },
      to: { path: ['^src/repositories/', '(^|/)node_modules/(@prisma/client|\\.prisma)(/|$)', '^@prisma/client$'] },
    },
    {
      name: 'G6',
      comment: 'Serviços não conhecem HTTP: nada de express, multer ou src/http, nem só como tipo.',
      severity: 'error',
      from: { path: '^src/services/' },
      to: { path: ['^src/http/', express] },
    },
    {
      name: 'G7',
      comment: 'O SDK da OpenAI só entra por src/integrations/.',
      severity: 'error',
      from: { pathNot: '^src/integrations/' },
      to: { path: ['(^|/)node_modules/openai(/|$)', '^openai$'] },
    },
    {
      name: 'G9',
      comment: 'Sem import circular.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    exclude: { path: '^dist/' },
  },
}
