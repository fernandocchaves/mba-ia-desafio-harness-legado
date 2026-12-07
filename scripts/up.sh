#!/usr/bin/env bash
# Sobe ESTA cópia do Balcão (clone ou worktree): Postgres próprio, migrações, seed
# idempotente, API, worker de triagem e front, cada um com porta livre própria.
# Pode rodar de novo sem down: reaproveita portas e banco e reinicia os processos.
# Também ativa o hook de pre-commit (git config core.hooksPath .githooks).
set -euo pipefail
source "$(dirname "$0")/lib.sh"
cd "$RAIZ"

falha() { echo "up: $*" >&2; exit 1; }
for cmd in docker node npm git; do command -v "$cmd" >/dev/null || falha "precisa de '$cmd' no PATH"; done
docker info >/dev/null 2>&1 || falha "o Docker não está respondendo"

mkdir -p "$ESTADO/pids" "$ESTADO/logs" "$ESTADO/uploads"
UPLOAD_DIR="$ESTADO/uploads"

# 1. Para os processos desta cópia que estiverem no ar (re-execução sem down).
para_processos

# 2. Portas: reaproveita as já escolhidas por esta cópia; senão procura um bloco livre
#    a partir de uma base derivada da pasta (cópias diferentes começam em bases diferentes).
porta_livre() {
  node -e '
    const net = require("net");
    const s = net.createServer().once("error", () => process.exit(1));
    s.listen({ port: Number(process.argv[1]) }, () => s.close(() => process.exit(0)));
  ' "$1"
}
if [ -f "$ESTADO/portas.env" ]; then
  source "$ESTADO/portas.env"
fi
DB_RODANDO=$(compose ps -q db 2>/dev/null || true)
portas_ok() {
  porta_livre "$API_PORT" && porta_livre "$WEB_PORT" && { [ -n "$DB_RODANDO" ] || porta_livre "$DB_PORT"; }
}
if [ -z "${API_PORT:-}" ] || ! portas_ok; then
  [ -n "$DB_RODANDO" ] && [ -n "${DB_PORT:-}" ] && MANTER_DB=$DB_PORT || MANTER_DB=""
  base=$((20000 + (HASH % 1500) * 10))
  for tentativa in $(seq 0 200); do
    b=$((base + tentativa * 10))
    [ "$b" -gt 64000 ] && b=$((20000 + (b % 44000)))
    API_PORT=$b; WEB_PORT=$((b + 1)); DB_PORT=${MANTER_DB:-$((b + 2))}
    portas_ok && break
  done
  portas_ok || falha "não achei portas livres"
  printf 'API_PORT=%s\nWEB_PORT=%s\nDB_PORT=%s\n' "$API_PORT" "$WEB_PORT" "$DB_PORT" > "$ESTADO/portas.env"
fi
API_URL="http://localhost:$API_PORT"
WEB_URL="http://localhost:$WEB_PORT"
DATABASE_URL="postgresql://balcao:balcao@127.0.0.1:$DB_PORT/balcao"
DATABASE_URL_TEST="postgresql://balcao:balcao@127.0.0.1:$DB_PORT/balcao_test"

# 3. Dependências (npm ci só quando falta node_modules ou o lockfile mudou).
for p in api web; do
  if [ ! -d "$p/node_modules" ] || [ "$p/package-lock.json" -nt "$p/node_modules/.package-lock.json" ]; then
    echo "up: npm ci em $p/ ..."
    (cd "$p" && npm ci --no-audit --no-fund --loglevel=error)
  fi
done

# 4. Banco desta cópia (projeto Compose próprio, porta própria, volume próprio).
echo "up: Postgres ($PROJETO) na porta $DB_PORT ..."
compose up -d --wait db >"$ESTADO/logs/compose.log" 2>&1 || { cat "$ESTADO/logs/compose.log" >&2; falha "Postgres não subiu"; }
psql_db() { compose exec -T db psql -h 127.0.0.1 -U balcao -d balcao "$@"; }
for i in $(seq 1 30); do psql_db -tAc "SELECT 1" >/dev/null 2>&1 && break; sleep 1; done
psql_db -tAc "SELECT 1 FROM pg_database WHERE datname='balcao_test'" | grep -q 1 \
  || psql_db -qc "CREATE DATABASE balcao_test" >/dev/null

# 5. .env da API gerado para esta cópia (não versionado). A IA fica fake por padrão.
cat > api/.env <<EOF
# Gerado por scripts/up.sh para esta cópia ($RAIZ). Não edite: rode o up de novo.
DATABASE_URL=$DATABASE_URL
DATABASE_URL_TEST=$DATABASE_URL_TEST
JWT_SECRET=${JWT_SECRET:-dev-secret}
AI_MODE=${AI_MODE:-fake}
OPENAI_API_KEY=${OPENAI_API_KEY:-}
UPLOAD_DIR=$UPLOAD_DIR
PORT=$API_PORT
CORS_ORIGIN=$WEB_URL,http://127.0.0.1:$WEB_PORT
TRIAGE_INTERVAL_MS=${TRIAGE_INTERVAL_MS:-2000}
EOF

# 6. Prisma: cliente, migrações (banco da cópia e balcao_test) e seed (idempotente).
(
  cd api
  npx --no-install prisma generate >/dev/null
  DATABASE_URL=$DATABASE_URL npx --no-install prisma migrate deploy >/dev/null
  DATABASE_URL=$DATABASE_URL_TEST npx --no-install prisma migrate deploy >/dev/null  # banco dos testes de integração
  node_modules/.bin/tsx --env-file=.env prisma/seed.ts
)

# 7. Processos: cada um no próprio grupo (set -m) para o down parar só o que é desta cópia.
set -m
inicia() {
  local nome=$1 pasta=$2; shift 2
  (cd "$RAIZ/$pasta" && exec nohup "$@" >"$ESTADO/logs/$nome.log" 2>&1 </dev/null) &
  echo $! > "$ESTADO/pids/$nome.pid"
}
inicia api api "$RAIZ/api/node_modules/.bin/tsx" --env-file=.env src/main.ts
inicia worker api "$RAIZ/api/node_modules/.bin/tsx" --env-file=.env src/jobs/triage-worker.ts
inicia web web env "VITE_API_URL=$API_URL" "$RAIZ/web/node_modules/.bin/vite" --port "$WEB_PORT" --strictPort
set +m

espera() {
  local nome=$1 url=$2 i
  for i in $(seq 1 60); do
    if node -e 'fetch(process.argv[1]).then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))' "$url"; then return 0; fi
    pid_da_copia "$nome" >/dev/null || { tail -20 "$ESTADO/logs/$nome.log" >&2; falha "$nome caiu (log: $ESTADO/logs/$nome.log)"; }
    sleep 0.5
  done
  tail -20 "$ESTADO/logs/$nome.log" >&2
  falha "$nome não respondeu em $url"
}
espera api "$API_URL/api/health"
espera web "$WEB_URL/"
sleep 1
pid_da_copia worker >/dev/null || { tail -20 "$ESTADO/logs/worker.log" >&2; falha "worker caiu"; }

# 8. Hook de pre-commit versionado em .githooks/ (roda os gates de tipos e lint).
git config core.hooksPath .githooks

cat <<EOF

Balcão no ar (cópia: $RAIZ)
  API:     $API_URL   (saúde: $API_URL/api/health)
  Front:   $WEB_URL
  Banco:   $DATABASE_URL   (projeto Compose: $PROJETO)
  Anexos:  $UPLOAD_DIR
  Worker:  rodando (IA: ${AI_MODE:-fake})
  Logs:    $ESTADO/logs/{api,worker,web}.log
Derrubar esta cópia: ./scripts/down.sh
EOF
