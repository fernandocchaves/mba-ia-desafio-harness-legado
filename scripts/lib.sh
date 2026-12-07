# Funções comuns de scripts/up.sh e scripts/down.sh. Cada cópia (clone ou worktree)
# é identificada pela pasta raiz: o nome do projeto Compose, as portas e a pasta
# .balcao/ (PIDs, logs, anexos) derivam dela, então duas cópias nunca se cruzam.
RAIZ=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)
ESTADO="$RAIZ/.balcao"
NOME_PASTA=$(basename "$RAIZ" | tr 'A-Z' 'a-z' | tr -c 'a-z0-9\n' '-' | sed 's/^-*//; s/-*$//' | cut -c1-30)
HASH=$(printf '%s' "$RAIZ" | cksum | cut -d' ' -f1)
PROJETO="balcao-${NOME_PASTA:-copia}-$((HASH % 100000))"
PROCESSOS="api worker web"

compose() {
  BALCAO_DB_PORT="${DB_PORT:-5432}" docker compose -p "$PROJETO" -f "$RAIZ/docker-compose.yml" "$@"
}

# PID vivo e iniciado por esta cópia (o comando contém a pasta da cópia)?
# Nunca matamos processo pelo nome nem pela porta: só o que up.sh registrou.
pid_da_copia() {
  local arq="$ESTADO/pids/$1.pid" pid
  [ -f "$arq" ] || return 1
  pid=$(cat "$arq")
  [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null || return 1
  ps -o command= -p "$pid" 2>/dev/null | grep -qF "$RAIZ" || return 1
  echo "$pid"
}

para_processos() {
  local nome pid i
  for nome in $PROCESSOS; do
    if pid=$(pid_da_copia "$nome"); then
      # cada processo sobe no próprio grupo (set -m em up.sh): mata o grupo inteiro (tsx/vite + filhos)
      kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null
      for i in $(seq 1 50); do kill -0 "$pid" 2>/dev/null || break; sleep 0.1; done
      kill -0 "$pid" 2>/dev/null && kill -KILL -- "-$pid" 2>/dev/null
      echo "  parado: $nome (pid $pid)"
    fi
    rm -f "$ESTADO/pids/$nome.pid"
  done
}
