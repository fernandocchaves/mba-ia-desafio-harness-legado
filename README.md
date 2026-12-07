# Balcão

Central de chamados da empresa. Clientes abrem chamados, um worker classifica cada um
com IA (fake por padrão), atendentes respondem e resolvem, e o admin acompanha as
estatísticas. São três processos: a API (Express + Prisma + Postgres, em `api/`), o
worker de triagem (`api/src/jobs/triage-worker.ts`) e o front (React + Vite, em `web/`).

Este repositório recebeu um **harness** para agentes. Um comando sobe uma cópia
isolada, um comando roda os gates, um hook de pre-commit barra violações e há
documentação curta para agentes ([AGENTS.md](AGENTS.md)). O código do produto não
ganhou funcionalidade; só foi corrigido para passar nos gates.

## Como rodar

### Pré-requisitos

Docker (com Compose v2), Git e Node.js LTS (≥ 22). Mais nada: as dependências npm
são instaladas pelo próprio `up` com `npm ci`.

### Comandos

```bash
./scripts/up.sh      # sobe esta cópia (pode rodar de novo sem derrubar)
./scripts/down.sh    # derruba só esta cópia (--limpar apaga banco e anexos dela)
./scripts/gates.sh   # roda todos os gates
```

O `up` faz, nesta ordem:

1. Para os processos desta cópia que estiverem no ar.
2. Escolhe portas livres para API, front e banco, ou reaproveita as de antes
   (`.balcao/portas.env`).
3. Roda `npm ci` em `api/` e `web/` se for preciso.
4. Sobe o Postgres num projeto Compose só desta cópia.
5. Gera `api/.env`.
6. Aplica as migrações e roda a seed, que é idempotente.
7. Sobe API, worker e front em segundo plano e espera cada um responder.
8. Ativa o hook de pre-commit (`git config core.hooksPath .githooks`).

### O que o `up` imprime

```
Balcão no ar (cópia: /caminho/da/copia)
  API:     http://localhost:30220   (saúde: http://localhost:30220/api/health)
  Front:   http://localhost:30221
  Banco:   postgresql://balcao:balcao@127.0.0.1:30222/balcao   (projeto Compose: balcao-copia-29522)
  Anexos:  /caminho/da/copia/.balcao/uploads
  Worker:  rodando (IA: fake)
  Logs:    /caminho/da/copia/.balcao/logs/{api,worker,web}.log
Derrubar esta cópia: ./scripts/down.sh
```

As portas variam por cópia. Use as que o seu `up` imprimir.

### Várias cópias ao mesmo tempo

```bash
git worktree add ../copia-b
cd ../copia-b && ./scripts/up.sh
```

Cada cópia (clone ou worktree) tem portas, banco (container e volume), pasta de
anexos, worker e front próprios. O front de uma cópia fala só com a API dela.
`./scripts/down.sh` numa cópia não mexe nas outras.

### Testes

```bash
cd api && npm test                       # unitários (api/src/**/*.test.ts); também rodam nos gates (G3)
cd api && npm run test:integration       # repositórios contra o banco balcao_test da cópia (depois do up)
cd blackbox && npm ci && API_URL=http://localhost:<porta da API> npm test   # contrato HTTP
```

### IA

A IA fica **fake** por padrão (`AI_MODE=fake`): é determinística e não precisa de
chave. Para usar a OpenAI: `AI_MODE=openai OPENAI_API_KEY=... ./scripts/up.sh`.
Para simular falha na triagem, ponha `[falha-ia]` no título do chamado.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| Admin | `admin@balcao.dev` | `Admin@123` |
| Atendente | `agente@balcao.dev` | `Agente@123` |
| Cliente | `cliente@balcao.dev` | `Cliente@123` |

A seed também cria 3 chamados de exemplo do cliente. Rodar de novo não duplica nada.

## Gates

`./scripts/gates.sh` roda tudo em paralelo, **sem parar na primeira falha** (cerca de
3 s). A saída mostra primeiro os detalhes de cada violação (linha, mensagem,
ferramenta) e termina com a lista, uma violação por linha:

```
Violações (2):
G1 api/src/services/teste-hook.ts
G10 api/package.json left-pad
```

O formato é `<ID> <arquivo>`; para dependência sem uso, `<ID> <package.json> <nome>`.
O script sai com código ≠ 0 se houver qualquer violação ou se alguma ferramenta
quebrar. O agregador é `scripts/gates.mjs`: ele lê a saída JSON de cada ferramenta.

| ID | Invariante | Ferramenta | Configuração |
|---|---|---|---|
| G1 | Zero erros de tipo em `api/` e `web/` | `tsc --noEmit` | `{api,web}/tsconfig.json` |
| G2 | Lint sem erro e sem aviso (variável e import sem uso, `any` explícito) | ESLint 10 + typescript-eslint | `{api,web}/eslint.config.mjs` |
| G3 | Testes unitários da API passam | Vitest | `api/vitest.config.mts` |
| G4 | `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/` | dependency-cruiser | `api/.dependency-cruiser.cjs` |
| G5 | `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` | ESLint (`no-restricted-syntax`) | `{api,web}/eslint.config.mjs` |
| G6 | `api/src/services/` não importa express, multer nem `api/src/http/`, nem só tipos | dependency-cruiser | `api/.dependency-cruiser.cjs` |
| G7 | `openai` só em `api/src/integrations/` | dependency-cruiser | `api/.dependency-cruiser.cjs` |
| G8 | `web/` não importa nada de `api/`, nem só tipos | dependency-cruiser | `web/.dependency-cruiser.cjs` |
| G9 | Sem import circular em `api/src` e `web/src` | dependency-cruiser | `{api,web}/.dependency-cruiser.cjs` |
| G10 | Sem arquivo, export (inclusive tipo) ou dependência declarada sem uso | knip | `{api,web}/knip.json` |
| R1 | Sem endereço fixo (`localhost`, `127.0.0.1`, `/tmp/`) fora de `config/` | ESLint (`no-restricted-syntax`) | `{api,web}/eslint.config.mjs` |
| R2 | `new PrismaClient` só em `api/src/repositories/prisma.ts` | ESLint (`no-restricted-syntax`) | `api/eslint.config.mjs` |

Algumas escolhas por trás da tabela:

- **`import type`.** O dependency-cruiser roda com `tsPreCompilationDeps: true` para
  ver imports só de tipo, que o TypeScript apaga.
- **Regras no ESLint.** As regras que vivem no ESLint (G5, R1, R2) põem o ID no
  começo da mensagem (`[G5] ...`), e o agregador usa esse ID na linha.
- **Supressões.** O ESLint roda com `noInlineConfig` e `ban-ts-comment`. Além disso,
  o agregador procura `eslint-disable`, `@ts-ignore`, `@ts-expect-error` e
  `@ts-nocheck` em `api/src` e `web/src` e reporta cada ocorrência como G2.
- **Exceções.** Nenhum arquivo é excluído dos checks. As únicas exceções são as que
  definem uma regra: `config/` para G5/R1 e `repositories/prisma.ts` para R2.
- **Hook.** `.githooks/pre-commit` roda `./scripts/gates.sh` completo, que inclui
  tipos e lint. O `up` ativa o hook, então ele vale em qualquer clone novo depois do
  primeiro `up`.
- **Kit.** Para conferir com o kit do corretor:
  `bash kit-gates/verificar.sh "$(pwd)" ./scripts/gates.sh` (precisa do `git status`
  limpo). O resultado atual é 19/19 barradas.

### Regras próprias e como aplicar os exemplos

R1 e R2 estão em [docs/regras.md](docs/regras.md), com a motivação de cada uma. Os
exemplos de violação ficam versionados em `docs/regras/exemplos/`, no mesmo formato
do kit: `manifesto` + arquivos `.modelo`. Para aplicar:

```bash
./scripts/exemplos-regras.sh       # aplica cada exemplo, roda os gates, confere "R1/R2 <arquivo>" e desfaz
./scripts/exemplos-regras.sh R2    # só uma regra
```

Para aplicar na mão, copie o `.modelo` sem a extensão para o caminho que ele tem
dentro de `arquivos/` (por exemplo,
`docs/regras/exemplos/R2-prisma-client-no-job/arquivos/api/src/jobs/limpeza-de-anexos.ts.modelo`
→ `api/src/jobs/limpeza-de-anexos.ts`) e rode `./scripts/gates.sh`.

## Decisões

### Isolamento de cópias

- **Identidade.** A identidade de uma cópia é a pasta raiz dela. Dessa pasta saem o
  nome do projeto Compose (`balcao-<pasta>-<hash>`) e uma base de portas, então
  cópias diferentes começam em blocos diferentes. O `up` testa se as portas estão
  livres e guarda a escolha em `.balcao/portas.env`. Assim, o segundo `up`
  reaproveita as mesmas portas e o mesmo banco.
- **Banco.** Cada cópia tem um container Postgres e um volume próprios. O banco
  `balcao_test`, dos testes de integração, fica no mesmo container.
- **Anexos.** Ficam em `.balcao/uploads/` dentro da cópia, em vez do `/tmp/balcao/uploads`
  compartilhado. A API recebe a pasta por `UPLOAD_DIR`.
- **Front e CORS.** O Vite sobe na porta da cópia com `VITE_API_URL` apontando para
  a API da cópia. A API aceita como origem só o front da própria cópia
  (`CORS_ORIGIN`, lista separada por vírgula).
- **Processos.** API, worker e front sobem cada um no próprio grupo de processos,
  com o PID em `.balcao/pids/`. O `down` só mata PIDs registrados cuja linha de
  comando contém a pasta da cópia. Ele nunca mata processo pelo nome nem pela porta.
- **Ambiente da API.** O `api/.env` é gerado pelo `up` e não é versionado. Assim,
  `npm run dev`/`npm run worker` dentro de `api/` também usam o banco da cópia.

### Como as violações existentes foram corrigidas

A linha de base tinha 60 violações. Todas foram corrigidas no código, sem nenhuma
supressão (commit `524a57d`):

- **G4.** As rotas não tocam mais em repositórios nem no Prisma. Saúde, estatísticas,
  `/auth/me` e a sugestão de resposta ganharam serviços (`HealthService`,
  `StatsService`, `AuthService.getProfile`, `SuggestionService`).
  `api/src/services/index.ts` faz a composição com os repositórios Prisma. Os
  testes montam os serviços com fakes.
- **G5.** Toda configuração da API (porta, JWT, IA, uploads, CORS, intervalo do
  worker) é validada com zod em `api/src/config/env.ts`. O front lê `VITE_API_URL`
  só em `web/src/config/env.ts`; antes eram três cópias.
- **G6.** `HttpError` foi para `api/src/domain/errors.ts`, e `api/src/http/errors.ts`
  só o trata. `AttachmentService.upload` recebe o usuário e o arquivo
  (`UploadedFile`), não a `Request` do express.
- **G7.** A rota de sugestão chamava a OpenAI direto. Agora usa
  `integrations/ai-client.suggestReply`. Com IA fake, a resposta é idêntica.
- **G8.** Os tipos que o front importava de `api/src/domain` foram copiados para
  `web/src/api/tickets.ts`, que é o contrato HTTP visto pelo front.
- **G9.** O ciclo `ticket-service` ↔ `notification-service` foi quebrado movendo
  `formatTicketRef` para o domínio.
- **G10.** Saíram o arquivo morto `api/src/utils/legacy-sla.ts`,
  `calculateSlaDeadline`, `formatCurrency`, os exports sem uso, `lodash` (api) e
  `axios` (web).
- **G2.**
  - Os `any` viraram tipos de domínio (`Reply`, `Attachment`, `TicketWithDetails`).
  - A `Request` do express ganhou `user?: CurrentUser`, lido por `currentUser(req)`.
  - O `errorHandler` recebe `unknown`.
  - Os testes usam fakes tipados.
- **R2.** O worker usa `ticketRepository` em vez de criar outro `PrismaClient` com
  `process.env`.

A caixa-preta (51 testes) passa antes e depois da refatoração, nas duas cópias. Os
testes de integração (7) também passam.

### O que mudou na documentação para agentes

O `CLAUDE.md` antigo mentia e induzia a erros. Ele descrevia pastas que não existem
(`controllers/`, `middlewares/`, `tests/`, `store/`) e o comando `npm run migrate`,
que não existe. Mandava usar `any`, `kill -9` no dono da porta e
`docker compose down -v` quando a seed falhasse. Também proibia mudar as portas
4000, 5173 e 5432, o que impede duas cópias.

Agora o `CLAUDE.md` só aponta para o [AGENTS.md](AGENTS.md). O AGENTS.md tem menos
de 60 linhas e funciona como índice:

- comandos de up, down, gates e testes;
- contas da seed;
- regras de camada;
- o que não fazer;
- onde está cada coisa.

Cada comando e caminho citado nele existe. O detalhe fica neste README e em `docs/`.

## Incidentes

Os erros reais que o agente cometeu durante a instalação do harness, e a mudança que
impede cada um de se repetir, estão em [docs/incidentes.md](docs/incidentes.md).
