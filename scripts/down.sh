#!/usr/bin/env bash
# Derruba SÓ esta cópia do Balcão: para API, worker e front registrados por up.sh
# (pelos PIDs em .balcao/pids, nunca pelo nome do processo) e o Postgres do projeto
# Compose desta cópia. Os dados ficam no volume; use --limpar para apagar banco e anexos.
set -euo pipefail
source "$(dirname "$0")/lib.sh"
cd "$RAIZ"

echo "down: parando processos de $RAIZ"
para_processos
if [ -f "$ESTADO/portas.env" ]; then source "$ESTADO/portas.env"; fi
if [ "${1:-}" = "--limpar" ]; then
  compose down --volumes --remove-orphans >/dev/null 2>&1 || true
  rm -rf "$ESTADO/uploads" "$ESTADO/portas.env"
  echo "down: banco ($PROJETO) e anexos apagados"
else
  compose down --remove-orphans >/dev/null 2>&1 || true
  echo "down: Postgres ($PROJETO) parado; dados mantidos no volume"
fi
