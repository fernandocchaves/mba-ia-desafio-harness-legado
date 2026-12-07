// Lint do front. Mensagens com [G5]/[R1] viram a linha do gate certo no agregador.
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
  message: '[G5] Variável de ambiente (process.env/import.meta.env) só pode ser lida em web/src/config/. Importe de src/config/env.',
}))

const enderecoFixo = [
  {
    selector: 'Literal[value=/localhost|127\\.0\\.0\\.1/]',
    message: '[R1] Endereço fixo (localhost ou 127.0.0.1). Use API_URL de src/config/env para cada cópia falar com a própria API.',
  },
  {
    selector: 'TemplateElement[value.raw=/localhost|127\\.0\\.0\\.1/]',
    message: '[R1] Endereço fixo (localhost ou 127.0.0.1). Use API_URL de src/config/env para cada cópia falar com a própria API.',
  },
]

export default tseslint.config(
  { ignores: ['node_modules/**', 'dist/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser } },
    linterOptions: { reportUnusedDisableDirectives: 'error', noInlineConfig: true },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'all', caughtErrorsIgnorePattern: '^_' }],
      '@typescript-eslint/ban-ts-comment': ['error', { 'ts-ignore': true, 'ts-expect-error': true, 'ts-nocheck': true }],
    },
  },
  {
    files: ['**/*.{ts,tsx,mts,js,mjs}'],
    ignores: ['src/**', 'eslint.config.mjs'],
    rules: { 'no-restricted-syntax': ['error', ...envForaDoConfig] },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', ...envForaDoConfig, ...enderecoFixo] },
  },
  {
    files: ['src/config/**/*.ts'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    files: ['vite.config.ts', '*.cjs'],
    languageOptions: { globals: globals.node, sourceType: 'commonjs' },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
)
