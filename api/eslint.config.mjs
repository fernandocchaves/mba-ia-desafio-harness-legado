// Lint da API. Regras de camada que o ESLint vê melhor que o dependency-cruiser
// (acesso a variáveis de ambiente, endereços fixos, PrismaClient único) ficam aqui
// com a mensagem começando pelo ID do gate, para o agregador (scripts/gates.mjs)
// listar a violação com o ID certo. Todo o resto sai como G2.
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import globals from 'globals'

const envForaDoConfig = [
  "MemberExpression[object.name='process'][property.name='env']",
  "MemberExpression[object.name='process'][property.value='env']",
  "VariableDeclarator[init.name='process'] > ObjectPattern",
  "MemberExpression[object.type='MetaProperty'][property.name='env']",
  "MemberExpression[object.type='MetaProperty'][property.value='env']",
].map((selector) => ({
  selector,
  message: '[G5] Variável de ambiente (process.env/import.meta.env) só pode ser lida em api/src/config/. Importe `env` de src/config/env.',
}))

const enderecoFixo = [
  {
    selector: 'Literal[value=/localhost|127\\.0\\.0\\.1|\\/tmp\\//]',
    message: '[R1] Endereço fixo (localhost, 127.0.0.1 ou /tmp/). Leia de src/config/env para cada cópia ter o seu.',
  },
  {
    selector: 'TemplateElement[value.raw=/localhost|127\\.0\\.0\\.1|\\/tmp\\//]',
    message: '[R1] Endereço fixo (localhost, 127.0.0.1 ou /tmp/). Leia de src/config/env para cada cópia ter o seu.',
  },
]

const prismaClientNovo = {
  selector: "NewExpression[callee.name='PrismaClient']",
  message: '[R2] Só api/src/repositories/prisma.ts cria PrismaClient. Use os repositórios.',
}

export default tseslint.config(
  { ignores: ['node_modules/**', 'dist/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    linterOptions: { reportUnusedDisableDirectives: 'error', noInlineConfig: true },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'all', caughtErrorsIgnorePattern: '^_' }],
      '@typescript-eslint/ban-ts-comment': ['error', { 'ts-ignore': true, 'ts-expect-error': true, 'ts-nocheck': true }],
    },
  },
  {
    // G5 vale para a API inteira (configs, prisma/, test/), não só para src/.
    files: ['**/*.{ts,mts,cts,js,mjs}'],
    ignores: ['src/**', 'eslint.config.mjs'],
    rules: { 'no-restricted-syntax': ['error', ...envForaDoConfig] },
  },
  {
    files: ['src/**/*.ts'],
    rules: { 'no-restricted-syntax': ['error', ...envForaDoConfig, ...enderecoFixo, prismaClientNovo] },
  },
  {
    // Exceções que definem as regras: config lê o ambiente; prisma.ts é o PrismaClient único.
    files: ['src/config/**/*.ts'],
    rules: { 'no-restricted-syntax': ['error', prismaClientNovo] },
  },
  {
    files: ['src/repositories/prisma.ts'],
    rules: { 'no-restricted-syntax': ['error', ...envForaDoConfig, ...enderecoFixo] },
  },
)
