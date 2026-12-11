# Функции Supabase

Исходники развёрнутых функций. Развёртывание — вручную (MCP / `supabase functions deploy`),
после ревью; что в `main`, то и должно быть развёрнуто.

| Функция | verify_jwt | Вход |
| --- | --- | --- |
| `tg-client` | нет | вебхук Telegram (секрет вебхука); админ-действия — ключ `PUBLISH_KEY` |
| `tg-webhook` | нет | апдейты от `tg-client` (тот же секрет вебхука) |
| `tg-staff` | нет | уведомление сотруднику |
| `tg-planner` | нет | pg_cron, заголовок `x-cron-secret` |
| `mini` | нет | мини-приложение; публикация — ключ `PUBLISH_KEY` |
| `html-upload` | нет | загрузка мини-приложения — ключ `PUBLISH_KEY` |
| `bot-config` | нет | настройка меню бота — ключ `PUBLISH_KEY` |

Секреты — только в Supabase (Edge Functions → Secrets), никогда в коде:
`TG_BOT_TOKEN`, `CRON_SECRET`, `PUBLISH_KEY` (не короче 24 знаков), `GROQ_API_KEY` и др.
Проверка: `tests/probe_fnkeys.js`.
