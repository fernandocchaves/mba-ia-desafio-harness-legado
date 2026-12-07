// Regras de camada do front (G8, G9). O nome de cada regra é o ID do gate.
// tsPreCompilationDeps: true faz o cruiser enxergar `import type`.
module.exports = {
  forbidden: [
    {
      name: 'G8',
      comment: 'O front não importa nada de api/, nem só tipos: copie o contrato para web/src.',
      severity: 'error',
      from: {},
      to: { path: '^(\\.\\./)+api/' },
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
