#!/usr/bin/env bash
# Roda todos os gates (G1–G10 + R1, R2) sem parar na primeira falha e termina com
# a lista "<ID> <arquivo>". Sai diferente de zero se houver qualquer violação.
#   ./scripts/gates.sh                   todos os gates
#   ./scripts/gates.sh --so-tipos-e-lint G1 + ESLint (usado pelo hook de pre-commit)
set -u
RAIZ=$(cd "$(dirname "$0")/.." && pwd)
cd "$RAIZ"
for p in api web; do
  if [ ! -x "$p/node_modules/.bin/eslint" ] || [ "$p/package-lock.json" -nt "$p/node_modules/.package-lock.json" ]; then
    echo "gates: instalando dependências de $p/ (npm ci)..." >&2
    (cd "$p" && npm ci --no-audit --no-fund --loglevel=error >&2) || { echo "gates: npm ci falhou em $p/" >&2; exit 2; }
  fi
done
if [ ! -d api/node_modules/.prisma/client ]; then
  (cd api && npx --no-install prisma generate >/dev/null 2>&1)
fi
exec node scripts/gates.mjs "$@"
