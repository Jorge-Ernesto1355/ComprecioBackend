#!/bin/sh
# Respalda la base y comprueba el respaldo restaurándolo de verdad en una base temporal.
#   sh scripts/respaldo.sh <base> [carpeta]
# Solo local. La base original no se toca: solo se lee.
set -e
PG_BIN="${PG_BIN:-/opt/homebrew/opt/postgresql@17/bin}"
BASE="${1:?Falta el nombre de la base}"
DIR="${2:-$(dirname "$0")/../.respaldos}"
SERVER="-h localhost -p 5440"
case "$BASE" in *[!a-z0-9_]*) echo "Nombre de base no válido" >&2; exit 1 ;; esac
mkdir -p "$DIR"
chmod 700 "$DIR"
FILE="$DIR/$BASE-$(date +%Y%m%d-%H%M%S).dump"
COPY="respaldo_prueba_$$"
umask 077
"$PG_BIN/pg_dump" $SERVER -Fc -f "$FILE" "$BASE"

# La temporal es nuestra: lleva el número de este proceso y se borra siempre al salir.
"$PG_BIN/createdb" $SERVER "$COPY"
trap '"$PG_BIN/dropdb" $SERVER "$COPY"' EXIT
"$PG_BIN/pg_restore" $SERVER --no-owner --exit-on-error -d "$COPY" "$FILE"

# Huella de cada tabla: mismas filas con el mismo contenido.
huella() {
  "$PG_BIN/psql" $SERVER -d "$1" -tAc "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1" |
    while read -r table; do
      "$PG_BIN/psql" $SERVER -d "$1" -tAc "SELECT '$table', count(*), coalesce(sum(hashtextextended(x::text, 0)), 0) FROM \"$table\" x"
    done
}
if [ "$(huella "$BASE")" = "$(huella "$COPY")" ]; then
  echo "Respaldo comprobado: $FILE"
else
  echo "El respaldo NO coincide con la base (¿se escribió mientras tanto?): $FILE" >&2
  exit 1
fi
