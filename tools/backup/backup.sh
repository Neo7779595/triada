#!/usr/bin/env bash
# Снять копию базы: DB_URL=… ./backup.sh <папка>
# Копия и опись делаются с одного и того же снимка базы, поэтому сходятся, даже если в это время кто-то работает.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="${1:?укажите папку}"; : "${DB_URL:?нет DB_URL}"; mkdir -p "$OUT"
# новая схема не должна остаться без копии молча: решите, нужна ли она, и допишите в один из списков
NEW="$(psql "$DB_URL" -XAtq -v ON_ERROR_STOP=1 -c "select string_agg(nspname, ', ') from pg_namespace where nspname !~ '^pg_' and nspname not in ('public','private','auth','storage','supabase_migrations','information_schema','extensions','graphql','graphql_public','realtime','vault','cron','net','pgbouncer')")"
[ -z "$NEW" ] || { echo "✗ в базе появились схемы, которых нет в копии: $NEW"; exit 1; }
coproc SNAP { psql "$DB_URL" -XAtq -v ON_ERROR_STOP=1; }
IN="${SNAP[1]}"; FROM="${SNAP[0]}"; PID="$SNAP_PID"   # запоминаем сразу: когда psql завершится, bash эти имена уберёт
echo "begin isolation level repeatable read read only; select pg_export_snapshot();" >&"$IN"
read -r -t 60 ID <&"$FROM" || { echo "✗ база не ответила"; exit 1; }
pg_dump "$DB_URL" -Fc -Z 9 --snapshot="$ID" -n public -n private -n auth -n storage -n supabase_migrations \
  --exclude-table-data=auth.sessions --exclude-table-data=auth.refresh_tokens --exclude-table-data=auth.flow_state \
  --exclude-table-data=auth.one_time_tokens --exclude-table-data=auth.mfa_amr_claims --exclude-table-data=auth.mfa_challenges -f "$OUT/db.dump"
{ echo "begin isolation level repeatable read read only; set transaction snapshot '$ID';"; cat "$HERE/manifest.sql"; } | psql "$DB_URL" -Xq -v ON_ERROR_STOP=1 > "$OUT/manifest.tsv"
# роли (без паролей), дополнения, расписания и таблицы живых обновлений: pg_dump по схемам их не берёт
psql "$DB_URL" -XAtq -v ON_ERROR_STOP=1 -c "select rolname from pg_roles where rolname !~ '^pg_' order by 1" > "$OUT/roles.txt"
psql "$DB_URL" -XAtq -v ON_ERROR_STOP=1 -c "select extname||' '||extnamespace::regnamespace from pg_extension where extname in ('pgcrypto','uuid-ossp') order by 1" > "$OUT/extensions.txt"
psql "$DB_URL" -XAtq -v ON_ERROR_STOP=1 -c "select schemaname||'.'||tablename from pg_publication_tables where pubname='supabase_realtime' order by 1" > "$OUT/realtime.txt"
CRON="$(psql "$DB_URL" -XAtq -v ON_ERROR_STOP=1 -c "select to_regclass('cron.job') is not null")"
if [ "$CRON" = t ]; then psql "$DB_URL" -Xq -v ON_ERROR_STOP=1 -c "\\copy (select jobname, schedule, command, active from cron.job order by jobname) to '$OUT/cron.csv' csv header"; fi
echo "rollback;" >&"$IN" || true; eval "exec $IN>&-"; wait "$PID" 2>/dev/null || true
[ -s "$OUT/db.dump" ] && [ "$(grep -c '^table ' "$OUT/manifest.tsv")" -gt 0 ] || { echo "✗ копия пустая"; exit 1; }
echo "✓ копия: $(du -h "$OUT/db.dump" | cut -f1), таблиц $(grep -c '^table ' "$OUT/manifest.tsv"), строк $(awk -F'\t' '/^table /{s+=$2} END{print s+0}' "$OUT/manifest.tsv")"
