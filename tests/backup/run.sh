#!/usr/bin/env bash
# Копия и восстановление на временном Postgres: снимаем копию от имени backup_reader, разворачиваем в пустую базу, сверяем.
# Проверяем и обратное: испорченную копию проверка обязана забраковать. Боевой базы не касается.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
[ -x "$BIN/initdb" ] && [ -x "$BIN/pg_dump" ] || { echo "Нет Postgres (нужны initdb и pg_dump)"; exit 2; }
export PATH="$BIN:$PATH"; AS=(); [ "$(id -u)" = 0 ] && AS=(runuser -u postgres --)
DIR="$(mktemp -d)"; [ ${#AS[@]} -gt 0 ] && chown postgres "$DIR"; PORT=54331; pass=0; fail=0
ok() { if [ "$2" = 0 ]; then pass=$((pass+1)); echo "  ✓ $1"; else fail=$((fail+1)); echo "  ✗ $1"; [ -z "${3:-}" ] || echo "$3" | head -30; fi; }
"${AS[@]}" "$BIN/initdb" -D "$DIR/data" -A trust -U postgres -E UTF8 --locale=C.UTF-8 >/dev/null || exit 2
"${AS[@]}" "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null || { cat "$DIR/log"; exit 2; }
trap '"${AS[@]}" "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1; rm -rf "$DIR"' EXIT
U="host=$DIR port=$PORT"; export PGOPTIONS='-c client_min_messages=warning'; P=(psql "$U user=postgres dbname=src" -X -q -At -v ON_ERROR_STOP=1)
psql "$U user=postgres dbname=postgres" -Xq -c "create database src" -c "create database dst" -c "create database dst2" -c "create database dst3"
"${P[@]}" -f "$ROOT/tests/db/stub.sql" >/dev/null || exit 1; for m in "$ROOT"/supabase/migrations/*.sql; do "${P[@]}" -f "$m" >/dev/null || { echo "✗ $(basename "$m")"; exit 1; }; done
"${P[@]}" >/dev/null <<'SQL' || exit 1
create schema if not exists supabase_migrations; create table if not exists supabase_migrations.schema_migrations (version text primary key);
create table if not exists auth.users (id uuid primary key, email text); create table if not exists auth.sessions (id uuid primary key, user_id uuid);
insert into auth.users values ('5b000000-0000-0000-0000-000000000001', 'x@example.com'); insert into auth.sessions values ('5b000000-0000-0000-0000-0000000000aa', '5b000000-0000-0000-0000-000000000001');
insert into agencies (id, name) values ('5b000000-0000-0000-0000-00000000000a', 'DeTroyd Smart «ўзбек» 🐾');
insert into profiles (id, agency_id, role, full_name, permissions) values ('5b000000-0000-0000-0000-000000000001', '5b000000-0000-0000-0000-00000000000a', 'agency_owner', E'Нур-Ислам\tвторая\nстрока', '{"a": [1, null, "\"кавычки\" \\ слэш"]}');
insert into projects (id, agency_id, name, mrr, created_at) values ('5b000000-0000-0000-0000-0000000000b1', '5b000000-0000-0000-0000-00000000000a', 'DTR SYSTEM', 9007199254740993, '2026-12-29 23:59:59.123456+05');
SQL
OUT="$("${P[@]}" -f "$ROOT/tools/backup/setup.sql" 2>&1)"; [ "${#OUT}" = 64 ]; ok "вход для копий создан, пароль придумала база" $? "$OUT"
R="$U user=backup_reader dbname=src"; psql "$R" -Xq -c "update public.projects set name = 'x'" >/dev/null 2>&1; [ $? -ne 0 ]; ok "этот вход ничего не меняет" $?
psql "$R" -Xq -c "set default_transaction_read_only = off; delete from public.projects" >/dev/null 2>&1; [ $? -ne 0 ]; ok "и не меняет, даже если попросить" $?
B="$DIR/copy"; mkdir "$B"; L="$(DB_URL="$R" "$ROOT/tools/backup/backup.sh" "$B" 2>&1)"; ok "копия снята" $? "$L"; echo "    $L" | tail -1
L="$(TEST_URL="$U user=postgres dbname=dst" "$ROOT/tools/backup/check.sh" "$B" 2>&1)"; ok "копия развёрнута в пустую базу и сошлась до строки" $? "$L"; echo "    $L" | tail -1
[ "$(psql "$U user=postgres dbname=dst" -XAtq -c "select name from public.agencies where id = '5b000000-0000-0000-0000-00000000000a'")" = 'DeTroyd Smart «ўзбек» 🐾' ]; ok "кириллица, узбекские буквы и значки целы" $?
[ "$(psql "$U user=postgres dbname=dst" -XAtq -c "select mrr || ' ' || (created_at at time zone 'UTC')::text from public.projects where id = '5b000000-0000-0000-0000-0000000000b1'")" = '9007199254740993 2026-12-29 18:59:59.123456' ]; ok "большие суммы и доли секунды целы" $?
[ "$(psql "$U user=postgres dbname=dst" -XAtq -c "select (select count(*) from auth.users) || ' ' || (select count(*) from auth.sessions)")" = '1 0' ]; ok "люди в копии есть, открытых входов нет" $?
[ -s "$B/manifest.tsv" ] && ! grep -q 'example.com\|Нур-Ислам' "$B/manifest.tsv" "$B/roles.txt"; ok "в описи нет самих данных" $?
TEST_URL="$U user=postgres dbname=dst" "$ROOT/tools/backup/check.sh" "$B" >/dev/null 2>&1; [ $? = 2 ]; ok "в непустую базу проверка не пишет" $?
TEST_URL="postgresql://x@db.supabase.co/postgres" "$ROOT/tools/backup/check.sh" "$B" >/dev/null 2>&1; [ $? = 2 ]; ok "адрес Supabase проверка не принимает" $?
sed -i 's/^\(table public\.projects\t[0-9]*\t\)./\1z/' "$B/manifest.tsv"; L="$(TEST_URL="$U user=postgres dbname=dst2" "$ROOT/tools/backup/check.sh" "$B" 2>&1)"; [ $? -ne 0 ] && echo "$L" | grep -q 'public.projects'; ok "одна изменённая строка — копия забракована, таблица названа" $? "$L"
truncate -s -2000 "$B/db.dump"; TEST_URL="$U user=postgres dbname=dst3" "$ROOT/tools/backup/check.sh" "$B" >/dev/null 2>&1; [ $? -ne 0 ]; ok "обрезанный файл — забракован" $?
L="$(node "$ROOT/tests/backup/units.mjs" 2>&1)"; ok "хранение старых копий и файлы" $? "$L"; echo "$L"
echo "$pass ok · $fail fail"; [ "$fail" = 0 ]
