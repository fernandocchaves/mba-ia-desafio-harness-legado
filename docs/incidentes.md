# Registro de incidentes

Erros reais que o agente (Claude Code) cometeu ao trabalhar neste repositório
durante a instalação do harness, com a mudança que impede a repetição. Cada
entrada aponta para um commit existente que alterou o harness.

## 1. `docker compose up -d` falhou: porta 5432 ocupada

- **O que aconteceu.** No reconhecimento, o agente seguiu o README antigo e rodou
  `docker compose up -d`. O Postgres não subiu:
  `Bind for 127.0.0.1:5432 failed: port is already allocated`. Outro projeto da
  máquina já usava a 5432. O CLAUDE.md antigo mandava "nunca mude as portas
  4000, 5173 e 5432" e resolver EADDRINUSE com `kill -9` no dono da porta. Com
  duas worktrees, as duas cópias disputariam a mesma porta e a mesma API.
- **Mudança no harness.** `docker-compose.yml` publica o banco em
  `${BALCAO_DB_PORT}`. `scripts/up.sh` escolhe um bloco de portas livres por cópia
  (API, front, banco), grava a escolha em `.balcao/portas.env` e usa um projeto
  Compose com nome derivado da pasta. O AGENTS.md proíbe `docker compose up`
  direto e portas fixas. A regra R1 barra `localhost`/`127.0.0.1`/`/tmp/` fixos
  fora de `config/`.
- **Commits.** `f871cfa` (compose com porta variável), `cf3ebfb` (`scripts/up.sh`).

## 2. Seed rodada duas vezes quebrou: `Unique constraint failed`

- **O que aconteceu.** No banco de linha de base, o agente rodou a seed duas vezes
  (como o up faria numa re-execução). A segunda falhou com
  `Unique constraint failed on the fields: (`email`)`. O CLAUDE.md antigo
  "resolvia" isso com `docker compose down -v`, apagando o banco.
- **Mudança no harness.** `api/prisma/seed.ts` ficou idempotente: usuários por
  `upsert` no e-mail, chamados de exemplo só criados se não existir um com o mesmo
  título para o mesmo cliente. `scripts/up.sh` roda a seed em toda subida. Rodar
  o up duas vezes seguidas é o primeiro passo do fluxo do avaliador.
- **Commit.** `cf3ebfb`.

## 3. Tentativa de parar a API com `pkill -f "src/main.ts"`

- **O que aconteceu.** Para derrubar o ambiente de linha de base, o agente rodou
  `pkill -f "src/main.ts"; pkill -f "triage-worker.ts"`. O padrão casa com a API
  e o worker de **qualquer** cópia do Balcão (e de outros projetos com `src/main.ts`)
  na máquina. O classificador de ações do Claude Code bloqueou o comando, e o
  agente teve de achar os PIDs à mão.
- **Mudança no harness.** `scripts/up.sh` sobe API, worker e front cada um no
  próprio grupo de processos e grava os PIDs em `.balcao/pids/`.
  `scripts/down.sh` (via `scripts/lib.sh`) só mata um PID se ele estiver vivo e se
  a linha de comando dele contiver a pasta da cópia, e mata o grupo inteiro (tsx/vite
  e filhos). O AGENTS.md proíbe matar processo por nome ou porta.
- **Commit.** `cf3ebfb`.

## 4. Gate com falso negativo: G6/G7 não viam pacotes do `node_modules`

- **O que aconteceu.** A primeira configuração do dependency-cruiser tinha
  `exclude: '^(node_modules|dist)/'`. Isso tira os pacotes externos do grafo.
  `routes/tickets.ts` importava `openai` e `attachment-service.ts` importava o
  tipo `Request` do express, e mesmo assim nada de G7 nem de G6 aparecia. Os
  gates passariam com as violações no código. O agente percebeu porque a lista
  não tinha nenhuma linha G7, mesmo com `import OpenAI` visível numa rota.
- **Mudança no harness.** O `exclude` passou a ser só `^dist/`, nos dois pacotes.
  Antes do commit, o agente sondou cada regra com uma violação plantada:
  `import type` de express, de multer e de `@prisma/client`, e `import('openai')`
  dinâmico. A regra vale para todo gate novo: ver o gate falhar antes de confiar
  que ele passa (o `kit-gates/` e `./scripts/exemplos-regras.sh` fazem isso).
- **Commit.** `f871cfa` (configs `{api,web}/.dependency-cruiser.cjs` já corrigidas).

## 5. G8 e G5 passavam com variações da violação

- **O que aconteceu.** Ao sondar violações diferentes das do kit, o agente
  achou dois buracos. Um import de `../../../api/...` para um arquivo que
  não existe não casava com `^\.\./api/` e passava no G8. No G5, a regra só
  olhava `process.env` literal: passavam `process['env']`, `const { env } = process`,
  `process.env` dentro de `web/` e o config de testes de integração lendo `process.env`.
- **Mudança no harness.** G8 casa `^(\.\./)+api/` (resolvido ou não). G5 cobre
  acesso computado, desestruturação e `import.meta.env` nos dois pacotes, e vale
  para `api/` e `web/` inteiros (configs, `prisma/`, `test/`), não só para `src/`.
  `api/vitest.integration.config.mts` passou a ler o `api/.env` gerado pelo up.
- **Commit.** `892c626`.

## 6. Primeiro `up` de uma worktree caiu: Postgres "shutting down"

- **O que aconteceu.** No ensaio do fluxo do avaliador num clone limpo, o `up` da
  `copia-b` saiu com erro:
  `psql: ... FATAL: the database system is shutting down`. No primeiro boot, a
  imagem do Postgres roda o initdb num servidor temporário que escuta só no socket
  e depois é derrubado. O healthcheck (`pg_isready` pelo socket) deu "healthy"
  nesse intervalo, e o `psql` que cria o `balcao_test` pegou o banco desligando. Na
  `copia-a` o mesmo script tinha passado por sorte de tempo. Era uma condição de
  corrida que só aparece em volume novo.
- **Mudança no harness.** O healthcheck do `docker-compose.yml` usa
  `pg_isready -h 127.0.0.1`: o servidor temporário não escuta em TCP, então o banco
  só fica "healthy" no boot definitivo. O `up` também espera um `SELECT 1` por TCP
  antes de criar o `balcao_test`. O ensaio completo (clone limpo → up duas vezes →
  worktree → up) passou a fazer parte da validação de cada mudança no ambiente.
- **Commit.** `d3b8a27`.
