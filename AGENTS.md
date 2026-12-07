# AGENTS.md — Balcão

Central de chamados: API Express + Prisma (`api/`), worker de triagem (processo separado) e front React + Vite (`web/`).
Este arquivo é um índice. Detalhes: [README.md](README.md), [docs/regras.md](docs/regras.md), [docs/incidentes.md](docs/incidentes.md).

## Comandos (da raiz; só Docker, Git e Node LTS)

| Ação | Comando |
|---|---|
| Subir esta cópia | `./scripts/up.sh` — Postgres próprio, migrações, seed idempotente, API, worker e front em portas livres; imprime API, front, banco e pasta de anexos. Pode rodar de novo sem down. Ativa o hook de pre-commit. |
| Derrubar esta cópia | `./scripts/down.sh` (`--limpar` apaga banco e anexos desta cópia) |
| Gates | `./scripts/gates.sh` — G1–G10 + R1, R2; termina com `<ID> <arquivo>` por violação e sai ≠ 0 se houver alguma |
| Exemplos das regras próprias | `./scripts/exemplos-regras.sh` |
| Testes unitários | `cd api && npm test` (`api/src/**/*.test.ts`) |
| Integração | `cd api && npm run test:integration` (depois do up; usa `balcao_test` da cópia) |
| Caixa-preta (contrato HTTP) | `cd blackbox && npm ci && API_URL=<API impressa pelo up> npm test` |

Portas, URLs e pastas da cópia: `.balcao/portas.env`, logs em `.balcao/logs/`, anexos em `.balcao/uploads/`, `api/.env` gerado pelo up.

## Contas da seed (não mude)

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| agent | `agente@balcao.dev` | `Agente@123` |
| customer | `cliente@balcao.dev` | `Cliente@123` |

## Regras de camada (os gates conferem)

- `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/` (G4): use os serviços de `api/src/services/index.ts`.
- `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` (G5).
- `api/src/services/` não importa express, multer nem `api/src/http/`, nem como tipo (G6). Erros de negócio: `api/src/domain/errors.ts`.
- `openai` só em `api/src/integrations/` (G7). `web/` não importa nada de `api/` (G8). Sem ciclos (G9). Sem arquivo, export ou dependência sem uso (G10).
- Sem endereço fixo (`localhost`, `127.0.0.1`, `/tmp/`) fora de `config/` (R1). `new PrismaClient` só em `api/src/repositories/prisma.ts` (R2).
- Tipos sem erro (G1), lint sem erro nem aviso, sem `any` (G2), testes unitários passando (G3).

## Não faça

- Não use `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck` nem exclua arquivos dos checks: corrija o código.
- Não mate processo por nome ou porta (`pkill`, `kill -9`): pode ser de outra cópia. Use `./scripts/down.sh`.
- Não rode `docker compose up` direto nem fixe portas: o up escolhe portas livres por cópia.
- Não mude o comportamento HTTP (`blackbox/` é o contrato), as contas da seed nem a IA fake padrão (`AI_MODE=fake`).
- Não mova os caminhos fixos: `api/src/main.ts`, `api/src/{config,domain,http,services,repositories,integrations}/`, `api/src/jobs/triage-worker.ts`, `web/src/main.tsx`.

## Onde está o quê

- Gates: `scripts/gates.mjs` (agregador), `{api,web}/eslint.config.mjs`, `{api,web}/.dependency-cruiser.cjs`, `{api,web}/knip.json`.
- Ambiente: `scripts/up.sh`, `scripts/down.sh`, `scripts/lib.sh`, `docker-compose.yml`, `api/prisma/seed.ts`.
- Hook: `.githooks/pre-commit` (roda `./scripts/gates.sh`).
- Composição dos serviços: `api/src/services/index.ts`. Contrato de tipos do front: `web/src/api/tickets.ts`.
