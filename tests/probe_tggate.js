/* probe_tggate — какие апдейты бот принимает (tg-client и tg-webhook).

   supabase/functions/{tg-client,tg-webhook}/gate.mjs — чистые функции, без сети. Ожидания:
     секрет вебхука: верный — "ok", чужой или другой длины — "bad", нет заголовка — "none";
     принимаем: "ok" — всегда, "bad" — никогда, "none" — пока не включено «требовать секрет»;
     личный чат: номер чата ≠ номеру отправителя — апдейт подделан (сообщение и кнопка);
       группа — не проверяем (там номера разные по природе).
   Файлы gate.mjs и secret.ts в двух функциях должны совпадать байт в байт — иначе бот
   однажды перестанет принимать апдейты в одной из них. И обе функции этим шлюзом пользуются. */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const fn = (...p) => path.join(__dirname, '..', 'supabase', 'functions', ...p);
const rd = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';

(async () => {
  const G = await import(pathToFileURL(fn('tg-webhook', 'gate.mjs')).href);
  console.log('[A] секрет вебхука');
  ok('верный — ok, чужой той же длины — bad, другой длины — bad, нет — none',
    G.secretVerdict('abc123', 'abc123') === 'ok' && G.secretVerdict('abc124', 'abc123') === 'bad'
    && G.secretVerdict('abc', 'abc123') === 'bad' && G.secretVerdict('', 'abc123') === 'none' && G.secretVerdict(null, 'abc123') === 'none');
  ok('ожидаемого секрета нет — любой заголовок чужой', G.secretVerdict('x', '') === 'bad');
  ok('принимаем: ok — да, bad — нет', G.acceptUpdate('ok', false) && G.acceptUpdate('ok', true) && !G.acceptUpdate('bad', false) && !G.acceptUpdate('bad', true));
  ok('без секрета — пока не включено «требовать секрет»', G.acceptUpdate('none', false) && !G.acceptUpdate('none', true));

  console.log('[B] подделанный личный чат');
  const msg = (chat, from, type = 'private') => ({ message: { chat: { id: chat, type }, from: { id: from }, text: 'мои задачи' } });
  ok('личный чат, номер чата = отправителю — настоящий', !G.privateMismatch(msg(111, 111)) && !G.privateMismatch(msg('111', 111)));
  ok('личный чат, чужой отправитель — подделка', G.privateMismatch(msg(999, 111)));
  ok('правка сообщения — так же', G.privateMismatch({ edited_message: { chat: { id: 999, type: 'private' }, from: { id: 111 } } }));
  ok('кнопка в личном чате от чужого — подделка', G.privateMismatch({ callback_query: { from: { id: 111 }, message: { chat: { id: 999, type: 'private' } } } }));
  ok('группа — не проверяем', !G.privateMismatch(msg(-100123, 111, 'supergroup')));
  ok('личный чат без отправителя — подделка', G.privateMismatch({ message: { chat: { id: 111, type: 'private' } } }));
  ok('«пост канала» в личном чате — подделка (настоящих таких не бывает)',
    G.privateMismatch({ channel_post: { chat: { id: 999, type: 'private' }, from: { id: 111 }, text: 'мои задачи' } })
    && G.privateMismatch({ edited_channel_post: { chat: { id: 111, type: 'private' } } }));
  ok('пост настоящего канала — пропускаем', !G.privateMismatch({ channel_post: { chat: { id: -100555, type: 'channel' } } }));

  console.log('[B2] перенос группы и setup');
  const mig = { message: { chat: { id: -100, type: 'group' }, migrate_to_chat_id: -100200 } };
  ok('перенос группы — только из подтверждённого Telegram', G.acceptMigration(mig, true) && !G.acceptMigration(mig, false) && !G.acceptMigration(mig, undefined));
  ok('без переноса — нечего принимать', !G.acceptMigration({ message: { chat: { id: 1 } } }, true));
  const tgcSrc = rd(fn('tg-client', 'index.ts'));
  ok('tg-client setup ставит секрет вебхука, выведенный из токена, а не из запроса',
    /body\.secret_token = await webhookSecret\(\)/.test(tgcSrc) && !/searchParams\.get\(["']secret["']\)/.test(tgcSrc));

  console.log('[C] одна копия на две функции');
  ok('gate.mjs в tg-client и tg-webhook совпадает', rd(fn('tg-client', 'gate.mjs')) !== '' && rd(fn('tg-client', 'gate.mjs')) === rd(fn('tg-webhook', 'gate.mjs')));
  ok('secret.ts в tg-client и tg-webhook совпадает', rd(fn('tg-client', 'secret.ts')) !== '' && rd(fn('tg-client', 'secret.ts')) === rd(fn('tg-webhook', 'secret.ts')));
  for (const f of ['tg-client', 'tg-webhook']) {
    const src = rd(fn(f, 'index.ts'));
    ok(f + ': пользуется шлюзом — секрет, приём и проверка личного чата',
      /from "\.\/gate\.mjs"/.test(src) && /secretVerdict\(/.test(src) && /acceptUpdate\(/.test(src) && /privateMismatch\(update\)/.test(src)
      && (f !== 'tg-webhook' || /acceptMigration\(update, trusted\)/.test(src)));
  }

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})();
