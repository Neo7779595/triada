#!/usr/bin/env bash
# Проверка миграций на временном Postgres: заглушка Supabase → все миграции
# из supabase/migrations по порядку → test_*.sql. Ничего не трогает в боевой базе.
#
#   ./tests/db/run.sh
#   SKIP_PAY=1 ./tests/db/run.sh   — без испытания оплаты (сто человек сразу, около 8 минут)
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
[ -x "$BIN/initdb" ] || { echo "Нет Postgres (нужен initdb)"; exit 2; }
AS=(); [ "$(id -u)" = 0 ] && AS=(runuser -u postgres --)
DIR="$(mktemp -d)"; [ ${#AS[@]} -gt 0 ] && chown postgres "$DIR"
PORT=54329
# Кодировка как в боевой базе (UTF8): иначе lower() не понимает кириллицу, а length() считает байты.
"${AS[@]}" "$BIN/initdb" -D "$DIR/data" -A trust -U postgres -E UTF8 --locale=C.UTF-8 >/dev/null || exit 2
"${AS[@]}" "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses='' -c max_connections=150" -l "$DIR/log" -w start >/dev/null || { cat "$DIR/log"; exit 2; }
trap '"${AS[@]}" "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1; rm -rf "$DIR"' EXIT
export PGOPTIONS='-c client_min_messages=warning'
PSQL=("${AS[@]}" env PGOPTIONS="$PGOPTIONS" psql -h "$DIR" -p "$PORT" -U postgres -X -q -v ON_ERROR_STOP=1 -At)

"${PSQL[@]}" -d postgres -c "create database t" || exit 2
"${PSQL[@]}" -d t -f "$ROOT/tests/db/stub.sql" >/dev/null || { echo "✗ заглушка не загрузилась"; exit 1; }
for m in "$ROOT"/supabase/migrations/*.sql; do
  "${PSQL[@]}" -d t -f "$m" >/dev/null || { echo "✗ миграция не применилась: $(basename "$m")"; exit 1; }
  echo "· миграция $(basename "$m")"
  # Повторный прогон: миграция должна переживать повтор без ошибок.
  "${PSQL[@]}" -d t -f "$m" >/dev/null || { echo "✗ повтор миграции падает: $(basename "$m")"; exit 1; }
done
"${PSQL[@]}" -d postgres -c "create database pay template t" || exit 1          # чистая база для испытания оплаты
fail=0
for f in "$ROOT"/tests/db/test_*.sql; do
  echo "[$(basename "$f" .sql)]"
  out="$("${PSQL[@]}" -d t -f "$f" 2>&1)" || { echo "$out"; fail=1; continue; }
  [ -n "${DBG:-}" ] && echo "$out"
  echo "$out" | grep -E '^  [✓✗]|ok · [0-9]+ fail'
  echo "$out" | tail -1 | grep -q ' 0 fail' || fail=1
done
# Оплата под нагрузкой: настоящий код бота на этой же базе, 20 параллельных соединений. Нужен Node 22+.
if [ -z "${SKIP_PAY:-}" ]; then
  echo "[load_pay]"
  chmod 755 "$DIR"; PAYLOG="$(mktemp)"
  # не хвостом трубы: её код ответа — от grep, а не от испытания
  PATH="$BIN:$PATH" PAY_PG="$DIR $PORT pay" node "$ROOT/tests/db/load_pay.js" >"$PAYLOG" 2>&1; rc=$?
  grep -v 'не прочитан\|ExperimentalWarning\|trace-warnings' "$PAYLOG"; rm -f "$PAYLOG"
  [ $rc = 0 ] || fail=1
fi
exit $fail
