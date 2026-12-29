#!/usr/bin/env bash
# Проверить копию: развернуть в ПУСТУЮ временную базу и сверить с описью. TEST_URL=… ./check.sh <папка с копией>
# В рабочую базу не пишет: адреса Supabase не принимает.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; IN="${1:?укажите папку}"; : "${TEST_URL:?нет TEST_URL}"
case "$TEST_URL" in *supabase*) echo "✗ это адрес Supabase, а проверка идёт только во временной базе"; exit 2;; esac
Q=(psql "$TEST_URL" -XAtq -v ON_ERROR_STOP=1)
[ "$("${Q[@]}" -c "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname in ('public','auth','storage')")" = 0 ] || { echo "✗ база не пустая"; exit 2; }
while read -r r; do [ -z "$r" ] || "${Q[@]}" -v r="$r" <<<"select format('create role %I nologin', :'r') where not exists (select 1 from pg_roles where rolname = :'r') \\gexec"; done < "$IN/roles.txt"
while read -r e s; do [ -z "$e" ] || "${Q[@]}" -v e="$e" -v s="$s" <<<"select format('create schema if not exists %I', :'s') \\gexec
select format('create extension if not exists %I schema %I', :'e', :'s') \\gexec"; done < "$IN/extensions.txt"
# схема public уже есть в пустой базе; всё остальное обязано создаться без единой ошибки
pg_restore -l "$IN/db.dump" | grep -v ' SCHEMA - public ' > "$IN/.list"
# в подробностях ошибки бывает строка клиента, поэтому в журнал идёт только её заголовок
pg_restore -d "$TEST_URL" --no-owner --exit-on-error -L "$IN/.list" "$IN/db.dump" 2> "$IN/.err" || { echo "✗ копия не разворачивается:"; grep -aE "error|ERROR" "$IN/.err" | sed "s/DETAIL.*//" | cut -c1-200 | head -5; rm -f "$IN/.err" "$IN/.list"; exit 1; }
rm -f "$IN/.list" "$IN/.err"
psql "$TEST_URL" -Xq -v ON_ERROR_STOP=1 -f "$HERE/manifest.sql" > "$IN/.restored.tsv"
if diff <(LC_ALL=C sort "$IN/manifest.tsv") <(LC_ALL=C sort "$IN/.restored.tsv") > "$IN/.diff"; then rm -f "$IN/.diff" "$IN/.restored.tsv"
  echo "✓ копия восстановлена и сошлась: таблиц $(grep -c '^table ' "$IN/manifest.tsv"), правил доступа $(grep -c '^policy ' "$IN/manifest.tsv"), функций $(grep -c '^function ' "$IN/manifest.tsv")"
else echo "✗ не сошлось:"; cut -f1,2 "$IN/.diff" | head -40; rm -f "$IN/.restored.tsv"; exit 1; fi
