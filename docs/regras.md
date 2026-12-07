# Regras próprias (R1, R2)

Além de G1–G10, os gates aplicam duas regras criadas para este repositório. As duas
vivem no ESLint (`no-restricted-syntax` em `api/eslint.config.mjs` e
`web/eslint.config.mjs`) com a mensagem começando por `[R1]`/`[R2]`; o agregador
(`scripts/gates.mjs`) transforma isso na linha `R1 <arquivo>`/`R2 <arquivo>`.

## R1 — nada de endereço fixo fora de `config/`

**Regra.** Em `api/src` e `web/src`, nenhum literal ou template com `localhost`,
`127.0.0.1` (e, na API, `/tmp/`). Exceção que define a regra: `api/src/config/` e
`web/src/config/`, onde ficam os padrões.

**Motivação.** O legado tinha endereços fixos espalhados: `cors({ origin: 'http://localhost:5173' })`,
`UPLOAD_DIR || '/tmp/balcao/uploads'` no serviço e `VITE_API_URL || 'http://localhost:4000'`
repetido em três arquivos do front. Com duas worktrees no ar, isso fazia o front da
cópia B falar com a API da cópia A, os anexos das duas caírem na mesma pasta e o
CORS recusar o front que não estivesse na 5173. Cada cópia só fica isolada se
todo endereço vier de `config/`, que recebe os valores de `scripts/up.sh`.

**Exemplos versionados.** `docs/regras/exemplos/R1-a-url-fixa-na-api/` (link de anexo com
`http://localhost:4000` em `api/src/services/`) e `R1-b-url-fixa-no-front/`
(`http://127.0.0.1:4000/api` em `web/src/pages/`).

## R2 — um único `PrismaClient`

**Regra.** `new PrismaClient(...)` só em `api/src/repositories/prisma.ts`.

**Motivação.** O worker de triagem criava o próprio `PrismaClient` com
`process.env.DATABASE_URL`, fora da camada de repositórios e fora de `config/`. Um
segundo cliente abre outro pool de conexões, ignora o log configurado e espalha
consultas fora dos repositórios (o worker é o único processo além da API e
ninguém revisa as consultas dele). Hoje o worker usa `ticketRepository`.

**Exemplo versionado.** `docs/regras/exemplos/R2-prisma-client-no-job/` (job em
`api/src/jobs/` com `new PrismaClient()`).

## Como aplicar os exemplos

```bash
./scripts/exemplos-regras.sh        # todos; ou: ./scripts/exemplos-regras.sh R1
```

O script copia os `*.modelo` de cada exemplo para o lugar indicado, roda
`./scripts/gates.sh`, confere que a saída tem `R1 <arquivo>`/`R2 <arquivo>` e sai ≠ 0 se
algum exemplo não for barrado. Depois desfaz tudo. O formato (`manifesto` com
`regra=` e `cita=`, arquivos `.modelo`) é o mesmo do `kit-gates/`. Para aplicar na mão:
copie o `.modelo` sem a extensão para o caminho em `arquivos/` e rode os gates.
