# Функции Supabase

Исходники развёрнутых функций. Развёртывание — вручную (MCP / `supabase functions deploy`),
после ревью; что в `main`, то и должно быть развёрнуто.

| Функция | verify_jwt | Вход |
| --- | --- | --- |
| `tg-client` | нет | вебхук Telegram (секрет вебхука); админ-действия — ключ `PUBLISH_KEY` |
| `tg-webhook` | нет | апдейты от `tg-client` (тот же секрет вебхука) |
| `tg-staff` | нет | уведомление сотруднику: ключ service_role (tg-cron, tg-webhook) или токен входа пользователя того же агентства |
| `tg-cron` | нет | pg_cron, заголовок `x-cron-secret` (исходника в репозитории пока нет; tg-staff зовёт ключом service_role) |
| `tg-planner` | нет | pg_cron, заголовок `x-cron-secret` |
| `mini` | нет | мини-приложение; публикация — ключ `PUBLISH_KEY` |
| `html-upload` | нет | загрузка мини-приложения — ключ `PUBLISH_KEY` |
| `bot-config` | нет | настройка меню бота — ключ `PUBLISH_KEY` |
| `booking-notify` | нет | триггер брони; заголовок `x-fn-secret`, секрет `fn:booking-notify` в Vault, сверяет `fn_secret_ok` |

Секреты — только в Supabase (Edge Functions → Secrets), никогда в коде:
`TG_BOT_TOKEN`, `CRON_SECRET`, `PUBLISH_KEY` (не короче 24 знаков), `GROQ_API_KEY` и др.
Проверка: `tests/probe_fnkeys.js`.

## Порядок выката

- **tg-staff и кабинет**: сначала слить `index.html` и дождаться продакшена (новый кабинет
  шлёт токен входа и старой функции), потом разворачивать tg-staff. Открытые старые вкладки
  до перезагрузки получат «войдите заново».
- **Секрет вебхука**: tg-client пишет в журнал `secret: ok|none|bad`. Когда у живых апдейтов
  `ok` — задать секрет функций `TG_REQUIRE_SECRET=1`: апдейты без секрета будут отклоняться.
  Если `none` — сначала `tg-client?action=setup&key=…` (ставит секрет, выведенный из токена).
- **Ключи**: `PUBLISH_KEY` раньше был вписан в код — задать новый; ключ Groq — перевыпустить.
- **Вызовы из базы** (триггеры, pg_net): секрет — в Vault (`fn:<функция>`), заголовком `x-fn-secret`,
  функция сверяет через `fn_secret_ok`. Сменить: `vault.update_secret` (значение нигде не печатается).
- `gate.mjs` и `secret.ts` в tg-client и tg-webhook должны совпадать (проверяет `probe_tggate`).
