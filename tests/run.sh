#!/usr/bin/env bash
# Прогон живых проверок. Поднимает статику на :8897 и гоняет probe_*.js.
#
#   ./tests/run.sh                 — всё
#   ./tests/run.sh calc zen        — только probe_calc.js и probe_zen.js
#   ./tests/run.sh --shard 2/4     — вторая четверть списка (так делит CI)
#
# Красным прогон становится, если упала проверка, которой нет в
# tests/known_failures.txt, или проба рухнула, не дойдя до конца.
# Проба с новым падением перезапускается один раз: в браузерных проверках
# бывает дрожь по времени, и одно случайное падение — ещё не находка.
# Известное падение, которое теперь проходит, тоже краснит прогон: значит,
# его починили и строку из списка пора убрать — список только сокращается.
set -u
# Пользователи в Ташкенте: сроки, «сегодня» и «весь день» считаются в их поясе.
export TZ="${TZ:-Asia/Tashkent}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TESTS="$ROOT/tests"
PORT=8897
KNOWN="$TESTS/known_failures.txt"
LOGDIR="${PROBE_LOGDIR:-$(mktemp -d)}"

SHARD=""; NAMES=()
while [ $# -gt 0 ]; do
  case "$1" in
    --shard) SHARD="$2"; shift 2 ;;
    *) NAMES+=("$1"); shift ;;
  esac
done

if [ ! -d "$TESTS/node_modules/playwright" ]; then
  echo "Нет Playwright. Один раз: (cd tests && npm ci && npx playwright install chromium)"; exit 2
fi

SERVER_PID=""
if ! curl -s --noproxy '*' -o /dev/null "http://127.0.0.1:$PORT/index.html"; then
  echo "· поднимаю статику на :$PORT"
  (cd "$ROOT" && exec python3 -m http.server $PORT --bind 127.0.0.1 >/tmp/probe-http.log 2>&1 </dev/null) &
  SERVER_PID=$!
  trap '[ -n "$SERVER_PID" ] && kill "$SERVER_PID" 2>/dev/null' EXIT
  for _ in $(seq 1 20); do curl -s --noproxy '*' -o /dev/null "http://127.0.0.1:$PORT/index.html" && break; sleep 0.3; done
fi

cd "$TESTS"
if [ ${#NAMES[@]} -gt 0 ]; then LIST=(); for n in "${NAMES[@]}"; do LIST+=("probe_$n.js"); done
else mapfile -t LIST < <(ls probe_*.js | sort); fi
if [ -n "$SHARD" ]; then
  i="${SHARD%/*}"; n="${SHARD#*/}"; SEL=()
  for k in "${!LIST[@]}"; do [ $(( k % n )) -eq $(( i - 1 )) ] && SEL+=("${LIST[$k]}"); done
  LIST=("${SEL[@]}")
fi

# Известные падения пробы: строки «probe_x | имя проверки»; «~probe_x» — дрожащие.
known_for() { [ -f "$KNOWN" ] && grep -v '^\s*#' "$KNOWN" | awk -F' \\| ' -v p="$1" '$1==p || $1=="~"p {print $2}'; }
# Только твёрдые (не дрожащие) — по ним видно, что падение починили.
known_hard() { [ -f "$KNOWN" ] && grep -v '^\s*#' "$KNOWN" | awk -F' \\| ' -v p="$1" '$1==p {print $2}'; }
# Проба дошла до конца, если напечатала итог «N ok · M fail».
finished() { grep -qE '[0-9]+ ok · [0-9]+ fail' "$1"; }
# Имена упавших проверок из лога: «  ✗ имя  → подробности».
failed_in() { grep '^\s*✗' "$1" | sed -E 's/^\s*✗ //; s/  → .*$//'; }

run_probe() {  # $1 файл, $2 лог → печатает новые падения, возвращает 0/1
  local f="$1" log="$2" rc
  timeout 600 node -r ./_dark.js "$f" >"$log" 2>&1; rc=$?
  local name; name="$(basename "$f" .js)"
  local fresh; fresh="$(failed_in "$log" | grep -vxFf <(known_for "$name"; echo '') || true)"
  if ! finished "$log"; then
    known_for "$name" | grep -qx 'CRASH' || fresh="${fresh}${fresh:+$'\n'}CRASH (код $rc): $(grep -m1 -E 'Error|error' "$log" | cut -c1-160)"
  fi
  printf '%s' "$fresh"
  [ -z "$fresh" ]
}

fail=0; total_ok=0; total_bad=0; healed=()
for f in "${LIST[@]}"; do
  name="$(basename "$f" .js)"; log="$LOGDIR/$name.log"
  fresh="$(run_probe "$f" "$log")"
  if [ -n "$fresh" ]; then
    first="$fresh"; fresh="$(run_probe "$f" "$log.retry")"
    [ -z "$fresh" ] && echo "  ~ $name: дрогнула на первом прогоне, повтор чистый — $(echo "$first" | head -1)"
    [ -n "$fresh" ] && log="$log.retry"
  fi
  ok=$(grep -c '^\s*✓' "$log"); bad=$(grep -c '^\s*✗' "$log")
  total_ok=$((total_ok+ok)); total_bad=$((total_bad+bad))
  if [ -n "$fresh" ]; then
    fail=1; printf '✗ %-20s %4s ok · %s fail\n' "$name" "$ok" "$bad"
    # Подробности рядом с именем: в CI логи проб — во вложении, а причину хочется видеть сразу.
    while IFS= read -r n; do
      echo "    новое: $n"
      d="$(grep -F "✗ $n  → " "$log" | head -1 | sed -E 's/^.*  → //' | cut -c1-400)"
      [ -n "$d" ] && echo "      → $d"
    done <<< "$fresh"
  else
    note=""; [ "$bad" -gt 0 ] && note=" (известные)"; finished "$log" || note=" (рухнула — известно)"
    printf '  %-20s %4s ok · %s fail%s\n' "$name" "$ok" "$bad" "$note"
  fi
  # Известное падение больше не падает (починили или проверку переименовали) — список устарел.
  if finished "$log"; then
    while IFS= read -r k; do
      [ -z "$k" ] || [ "$k" = "CRASH" ] && continue
      failed_in "$log" | grep -qxF "$k" || healed+=("$name | $k")
    done < <(known_hard "$name")
  fi
  if known_hard "$name" | grep -qx 'CRASH' && finished "$log"; then
    healed+=("$name | CRASH")
  fi
done

echo "──────────────────────────────────────────"
printf 'ИТОГО %s ok · %s fail · логи: %s\n' "$total_ok" "$total_bad" "$LOGDIR"
if [ ${#healed[@]} -gt 0 ]; then
  fail=1; echo "Починено — уберите из tests/known_failures.txt:"; printf '    %s\n' "${healed[@]}"
fi
exit $fail
