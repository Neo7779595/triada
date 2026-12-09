#!/usr/bin/env bash
# PreToolUse (Edit|MultiEdit|Write): не даём агенту трогать .env и вписывать секреты в код.
# Ключ anon от Supabase публичный и в коде законен; service_role — нет.
set -uo pipefail
INPUT=$(cat)
FILE=$(jq -r '.tool_input.file_path // empty' <<<"$INPUT")

case "$FILE" in
  *.env.example) ;;
  *.env|*.env.*|*/secrets/*|*.pem|*.key)
    echo "Запрещено: $FILE хранит секреты. Попросите человека изменить его самому." >&2; exit 2 ;;
esac

TEXT=$(jq -r '[.tool_input.content, .tool_input.new_string, (.tool_input.edits // [] | .[].new_string)] | map(select(. != null)) | join("\n")' <<<"$INPUT")
[ -z "$TEXT" ] && exit 0

# JWT с ролью service_role
for jwt in $(grep -oE 'eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}' <<<"$TEXT" | sort -u); do
  payload=$(cut -d. -f2 <<<"$jwt" | tr '_-' '/+'); while [ $(( ${#payload} % 4 )) -ne 0 ]; do payload="$payload="; done
  if base64 -d <<<"$payload" 2>/dev/null | grep -q '"role" *: *"service_role"'; then
    echo "Запрещено: в $FILE вписывается ключ service_role Supabase. В браузерный код он не попадает никогда." >&2; exit 2
  fi
done
if grep -qE '\b[0-9]{8,10}:AA[A-Za-z0-9_-]{30,}\b' <<<"$TEXT"; then
  echo "Запрещено: в $FILE вписывается токен Telegram-бота. Токены живут в секретах Supabase/GitHub." >&2; exit 2
fi
if grep -qE '\b(sk-[A-Za-z0-9_-]{20,}|sb_secret_[A-Za-z0-9_-]{10,}|ghp_[A-Za-z0-9]{30,})' <<<"$TEXT"; then
  echo "Запрещено: в $FILE вписывается секретный ключ API." >&2; exit 2
fi
exit 0
