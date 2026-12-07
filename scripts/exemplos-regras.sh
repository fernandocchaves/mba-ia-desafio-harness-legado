#!/usr/bin/env bash
# Aplica cada exemplo de violação das regras próprias (docs/regras/exemplos/<ex>/),
# roda os gates e confere que eles falham com a linha "<ID> <arquivo>" do manifesto.
# Desfaz tudo ao final. Uso: ./scripts/exemplos-regras.sh [R1|R2]
# (Mesmo formato do kit-gates: manifesto com regra= e cita=, arquivos *.modelo.)
set -u
RAIZ=$(cd "$(dirname "$0")/.." && pwd -P)
cd "$RAIZ"
FILTRO=${1:-}
CRIADOS=()
desfaz() { for f in "${CRIADOS[@]:-}"; do [ -n "$f" ] && rm -f "$f"; done; CRIADOS=(); }
trap desfaz EXIT INT TERM

FALHOU=0
for dir in docs/regras/exemplos/*/; do
  dir=${dir%/}
  id=$(grep '^regra=' "$dir/manifesto" | cut -d= -f2)
  cita=$(grep '^cita=' "$dir/manifesto" | cut -d= -f2)
  [ -n "$FILTRO" ] && [ "$id" != "$FILTRO" ] && continue
  while IFS= read -r modelo; do
    destino=${modelo#"$dir/arquivos/"}
    destino=${destino%.modelo}
    [ -e "$destino" ] && { echo "$(basename "$dir"): $destino já existe, pulando"; continue 2; }
    cp "$modelo" "$destino"
    CRIADOS+=("$destino")
  done < <(find "$dir/arquivos" -type f -name '*.modelo')
  saida=$(./scripts/gates.sh 2>&1)
  rc=$?
  desfaz
  linha=$(printf '%s\n' "$saida" | grep -E "^$id [^ ]*$cita" | head -1)
  if [ "$rc" -ne 0 ] && [ -n "$linha" ]; then
    echo "$(basename "$dir") ... barrada: $linha"
  else
    echo "$(basename "$dir") ... NÃO BARRADA (código $rc)"
    printf '%s\n' "$saida" | tail -15
    FALHOU=1
  fi
done
exit $FALHOU
