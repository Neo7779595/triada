#!/usr/bin/env bash
# PostToolUse (Edit|MultiEdit|Write): после правки HTML-страницы сразу проверяем,
# что все её встроенные <script> компилируются. Секунда вместо четверти часа проб.
set -uo pipefail
FILE=$(jq -r '.tool_input.file_path // empty')
case "$FILE" in *.html) ;; *) exit 0 ;; esac
[ -f "$FILE" ] || exit 0
OUT=$(node "$CLAUDE_PROJECT_DIR/tests/check_syntax.js" "$FILE" 2>&1) && exit 0
echo "$OUT" >&2
echo "Правка сломала синтаксис скрипта в $FILE — исправьте до следующего шага." >&2
exit 2
