#!/bin/sh
# PostgreSQL local y aislado para Comprecio: datos en .pgdata/, puerto 5440, solo localhost.
set -e
cd "$(dirname "$0")/.."
PG_BIN="${PG_BIN:-/opt/homebrew/opt/postgresql@17/bin}"
DATA="$PWD/.pgdata"
PORT=5440
export LC_ALL="${LC_ALL:-en_US.UTF-8}"

case "$1" in
  start)
    [ -f "$DATA/PG_VERSION" ] || "$PG_BIN/initdb" -D "$DATA" -E UTF8 -A trust >/dev/null
    "$PG_BIN/pg_ctl" -D "$DATA" status >/dev/null 2>&1 ||
      "$PG_BIN/pg_ctl" -D "$DATA" -l "$DATA/server.log" -w \
        -o "-p $PORT -c listen_addresses=localhost -c unix_socket_directories=''" start
    for db in comprecio comprecio_test; do
      found=$("$PG_BIN/psql" -h localhost -p $PORT -d postgres -tAc \
        "SELECT 1 FROM pg_database WHERE datname = '$db'")
      [ "$found" = 1 ] || "$PG_BIN/createdb" -h localhost -p $PORT "$db"
    done
    echo "Base lista en postgresql://localhost:$PORT/comprecio"
    ;;
  stop)
    "$PG_BIN/pg_ctl" -D "$DATA" stop
    ;;
  *)
    echo "Uso: sh scripts/db.sh start|stop" >&2
    exit 1
    ;;
esac
