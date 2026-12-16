/* probe_tgapprove — клиент согласует материал кнопками прямо в Telegram-группе проекта.

   Под карточкой «Материалы на согласование» (tg-send) — «✓ Согласовать» и
   «✎ Есть правки». Нажатие разбирает tg-client (supabase/functions/tg-client/approve.mjs),
   решает база (client_approval_decide_tg, правила — tests/db/test_tg_client_approval.sql).
   Здесь — поведение бота на поддельных базе и Telegram:
     согласовал — кнопки сняты, «Согласовано · имя» в группе, команде (отправивший и
       ответственный, без повторов) — «Клиент согласовал»;
     «Есть правки» — вопрос «Что поправить?» нажавшему, следующее его сообщение в группе —
       правки (команды и кнопки меню — не правки), команде — «Клиент просит правки» с текстом;
     чужое сообщение в группе правками не считается; «Отмена» — только тому, кого спросили;
     вопрос живёт 10 минут; отказ базы (сотрудник, уже решено) — во всплывающем окне, не в группе;
     сбой базы — вопрос остаётся, правки не теряются.
   И связки: tg-client принимает кнопки и ответы только с секретом вебхука; tg-send вешает
   кнопки только на ждущую запись своего проекта; кнопки у tg-send и tg-client одинаковые. */
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const FN = path.join(__dirname, '..', 'supabase', 'functions');

const AP = 'a5a5a5a5-0000-4000-8000-000000000001', AP2 = 'a5a5a5a5-0000-4000-8000-000000000002';
const CHAT = -100901, CLIENT = { id: 7003, first_name: 'Клиент', last_name: 'DTR SYSTEM' }, OTHER = { id: 7009, first_name: 'Гость' };

/* Поддельные база и Telegram. Решения — как у client_approval_decide_tg. */
function world() {
  const W = { rpc: [], sent: [], edits: [], notes: [], waits: new Map(), t: Date.parse('2026-12-16T10:00:00Z'), dbDown: false,
    ap: { [AP]: { status: 'pending', title: 'Контент-план на январь', staff: false }, [AP2]: { status: 'pending', title: 'Съёмка рилс' } } };
  const key = (c, u) => c + '|' + u;
  W.deps = {
    rpc: async (fn, a) => {
      W.rpc.push([fn, a.p_verdict, a.p_tg_user, a.p_comment, a.p_tg_name]);
      if (W.dbDown) return { data: null, error: { message: 'down' } };
      const r = W.ap[a.p_approval];
      if (!r) return { data: { ok: false, reason: 'not_found' }, error: null };
      if (String(a.p_chat) !== String(CHAT)) return { data: { ok: false, reason: 'wrong_chat' }, error: null };
      if (a.p_tg_user === '7001') return { data: { ok: false, reason: 'staff', title: r.title }, error: null };
      if (r.status !== 'pending') return { data: { ok: false, reason: 'decided', status: r.status, title: r.title }, error: null };
      if (a.p_verdict === 'check') return { data: { ok: true, title: r.title }, error: null };
      if (a.p_verdict === 'changes' && !String(a.p_comment || '').trim()) return { data: { ok: false, reason: 'need_comment' }, error: null };
      r.status = a.p_verdict;
      return { data: { ok: true, status: a.p_verdict, title: r.title, stage_name: 'Контент', project_id: 'p1', project_name: 'DeTroyd Smart',
        task_id: 't1', sent_by: 'u1', task_assignee: a.p_approval === AP ? 'u2' : 'u1', comment: a.p_comment || null, name: a.p_tg_name }, error: null };
    },
    tg: async (m, b) => { if (m === 'editMessageReplyMarkup') W.edits.push(b.message_id); else W.sent.push(b); return { ok: true, result: { message_id: 500 + W.sent.length } }; },
    waitGet: async (c, u) => W.waits.get(key(c, u)) || null,
    waitSet: async (row) => { W.waits.set(key(row.chat_id, row.tg_user_id), { ...row, created_at: new Date(W.t).toISOString() }); return true; },
    waitDel: async (c, u) => { W.waits.delete(key(c, u)); },
    waitTake: async (c, u) => { const w = W.waits.get(key(c, u)) || null; W.waits.delete(key(c, u)); return w; },
    notify: async (pid, ev, d) => { W.notes.push([pid, ev, d.status, d.comment, d.project_name, d.link, d.by]); },
    now: () => W.t,
    platformUrl: 'https://detroyd.com',
  };
  return W;
}
/* как tg-client: ответ на нажатие, потом сообщения (after) */
async function press(A, W, c) { const r = await A.handleApproveCallback(c, W.deps); W.acks = (W.acks || []).concat([[r.ack, r.alert, W.sent.length]]); if (r.after) await r.after(); return r; }
const cq = (op, id, from, msgId = 100) => ({ id: 'cb', data: 'ca:' + op + ':' + id, from, message: { message_id: msgId, chat: { id: CHAT, type: 'supergroup' } } });
const msg = (text, from, extra = {}) => ({ message_id: 900, text, from, chat: { id: CHAT, type: 'supergroup' }, ...extra });

(async () => {
  const A = await import(pathToFileURL(path.join(FN, 'tg-client', 'approve.mjs')).href);
  const S = await import(pathToFileURL(path.join(FN, 'tg-send', 'auth.mjs')).href);

  console.log('[A] кнопки и разбор');
  const kb = A.approvalKeyboard(AP);
  ok('две кнопки: «✓ Согласовать» (ca:a:…) и «✎ Есть правки» (ca:r:…), каждая ≤ 64 байт',
    JSON.stringify(kb.inline_keyboard[0].map(b => b.text)) === '["✓ Согласовать","✎ Есть правки"]'
      && kb.inline_keyboard[0][0].callback_data === 'ca:a:' + AP && kb.inline_keyboard[0].every(b => Buffer.byteLength(b.callback_data) <= 64), kb);
  ok('у tg-send кнопки те же, что ждёт tg-client', JSON.stringify(S.approvalKeyboard(AP)) === JSON.stringify(kb) && S.approvalKeyboard('x') === null && A.approvalKeyboard('') === null);
  ok('разбор: ca:a/r/c с uuid — наши; чужие и кривые — нет', A.parseCa('ca:r:' + AP).op === 'r' && !A.parseCa('rv:a:' + AP) && !A.parseCa('ca:a:123') && !A.parseCa('ca:x:' + AP));
  ok('подпись нажавшего: имя, иначе @ник, иначе «Клиент»', A.nameOf(CLIENT) === 'Клиент DTR SYSTEM' && A.nameOf({ username: 'dtr' }) === '@dtr' && A.nameOf({}) === 'Клиент');

  console.log('\n[B] «Согласовать»');
  let W = world();
  let r = await press(A, W, cq('a', AP, CLIENT));
  ok('согласовал клиент — «Согласовано», без окна, и ответ на нажатие раньше сообщений в группу', r.ack === 'Согласовано' && r.alert === false && W.acks[0][2] === 0, W.acks);
  ok('база решила approved от имени нажавшего', JSON.stringify(W.rpc) === JSON.stringify([['client_approval_decide_tg', 'approved', '7003', null, 'Клиент DTR SYSTEM']]), W.rpc);
  ok('кнопки карточки сняты, в группе «Согласовано», «Контент-план на январь», подпись',
    JSON.stringify(W.edits) === '[100]' && /Согласовано/.test(W.sent[0].text) && /Контент-план на январь/.test(W.sent[0].text) && /Клиент DTR SYSTEM/.test(W.sent[0].text), { e: W.edits, s: W.sent });
  ok('команде: отправившему (u1) и ответственному (u2) — «Клиент согласовал», кто нажал, ссылка на задачу в платформе',
    JSON.stringify(W.notes.map(n => n.slice(0, 3))) === '[["u1","client_decision","approved"],["u2","client_decision","approved"]]'
      && W.notes[0][5] === 'https://detroyd.com/?p=p1&t=kanban&task=t1' && W.notes[0][6] === 'Клиент DTR SYSTEM · в Telegram', W.notes);
  r = await press(A, W, cq('a', AP, CLIENT));
  ok('второе нажатие — «Материал уже согласован» во всплывающем окне, в группе тишина', r.ack === 'Материал уже согласован' && r.alert === true && W.sent.length === 1, r);

  console.log('\n[C] сотрудник и чужая группа');
  W = world();
  r = await press(A, W, cq('a', AP, { id: 7001, first_name: 'Нур-Ислам' }));
  ok('сотрудник агентства — отказ в окне, кнопки остаются клиенту', /Согласует клиент/.test(r.ack) && r.alert && W.edits.length === 0 && W.sent.length === 0 && W.notes.length === 0, r);
  const far = cq('a', AP, CLIENT); far.message.chat.id = -100555;
  r = await press(A, W, far);
  ok('кнопку переслали в другой чат — «только в группе проекта»', /только в группе проекта/.test(r.ack) && r.alert, r);

  console.log('\n[D] «Есть правки» — вопрос и ответ');
  W = world();
  r = await press(A, W, cq('r', AP, CLIENT));
  ok('спросили «Что поправить?» ответом на карточку — запрос ответа только у нажавшего (force_reply, selective, упоминание), срок 10 минут; база только проверила',
    /Что поправить\?/.test(W.sent[0].text) && W.sent[0].reply_to_message_id === 100 && W.sent[0].reply_markup.force_reply === true && W.sent[0].reply_markup.selective === true
      && W.sent[0].text.includes('<a href="tg://user?id=7003">Клиент DTR SYSTEM</a>') && /10 минут/.test(W.sent[0].text)
      && JSON.stringify(W.rpc.map(x => x[1])) === '["check"]' && /Ответьте на вопрос бота/.test(r.ack), { r, s: W.sent[0] });
  ok('ожидание записано до вопроса и знает номер вопроса (501)', W.waits.get(CHAT + '|7003').prompt_msg_id === 501);
  ok('гость в группе пишет своё — это не правки клиента', (await A.handleApproveReply(msg('Добрый день всем', OTHER), W.deps)) === false && W.rpc.length === 1);
  ok('команда и кнопка меню — тоже не правки', (await A.handleApproveReply(msg('/status', CLIENT), W.deps)) === false && (await A.handleApproveReply(msg('📊 Статус', CLIENT), W.deps)) === false);
  ok('голос без подписи — подсказка «текстом», сам голос идёт дальше как раньше, вопрос остаётся', (await A.handleApproveReply(msg('', CLIENT, { voice: { file_id: 'v' } }), W.deps)) === false && /текстом/.test(W.sent[1].text) && W.waits.size === 1);
  ok('ответ клиента на вопрос — правки', (await A.handleApproveReply(msg('Замените обложку на светлую', CLIENT, { reply_to_message: { message_id: 501 } }), W.deps)) === true);
  ok('база решила changes с этим текстом', JSON.stringify(W.rpc[1].slice(1, 4)) === '["changes","7003","Замените обложку на светлую"]', W.rpc);
  ok('сняты кнопки вопроса (501) и карточки (100); в группе «Правки переданы команде» с текстом',
    JSON.stringify(W.edits) === '[501,100]' && /Правки переданы команде/.test(W.sent[2].text) && /Замените обложку на светлую/.test(W.sent[2].text), { e: W.edits, s: W.sent[2] });
  ok('команде — «Клиент просит правки» с текстом', W.notes.length === 2 && W.notes.every(n => n[2] === 'changes' && n[3] === 'Замените обложку на светлую'), W.notes);
  ok('ожидание снято — следующее сообщение уже не правки', W.waits.size === 0 && (await A.handleApproveReply(msg('Спасибо!', CLIENT), W.deps)) === false);

  console.log('\n[E] «Отмена», срок вопроса, сбой базы');
  W = world();
  await press(A, W, cq('r', AP2, CLIENT, 200));
  r = await press(A, W, cq('c', AP2, OTHER, 501));
  ok('чужую «Отмена» не принимаем', /тот, кто начал/.test(r.ack) && r.alert && W.waits.size === 1, r);
  r = await press(A, W, cq('c', AP2, CLIENT, 501));
  ok('«Отмена» клиента — вопрос снят, материал ждёт решения', r.ack === 'Отменено' && W.waits.size === 0 && W.ap[AP2].status === 'pending' && W.edits.includes(501), r);
  await press(A, W, cq('r', AP2, CLIENT, 200));
  W.t += 10 * 60000;
  const nSent = W.sent.length;
  ok('через 10 минут ответ на вопрос — «время вышло, нажмите ещё раз», правки не ушли',
    (await A.handleApproveReply(msg('Поменяйте шрифт', CLIENT, { reply_to_message: { message_id: W.waits.get(CHAT + '|7003').prompt_msg_id } }), W.deps)) === true
      && /Время на ответ вышло/.test(W.sent[nSent].text) && W.waits.size === 0 && W.ap[AP2].status === 'pending');
  await press(A, W, cq('r', AP2, CLIENT, 200));
  W.t += 10 * 60000;
  ok('а просто сообщение о другом после срока — не трогаем', (await A.handleApproveReply(msg('Как дела с отчётом?', CLIENT), W.deps)) === false && W.waits.size === 0);
  await press(A, W, cq('r', AP2, CLIENT, 200));
  W.dbDown = true;
  ok('сбой базы — «отправьте ещё раз», вопрос жив', (await A.handleApproveReply(msg('Поменяйте шрифт', CLIENT), W.deps)) === true && W.waits.size === 1 && /ещё раз/.test(W.sent.slice(-1)[0].text));
  W.dbDown = false;
  ok('повтор доходит', (await A.handleApproveReply(msg('Поменяйте шрифт', CLIENT), W.deps)) === true && W.ap[AP2].status === 'changes');
  W = world();
  await press(A, W, cq('r', AP, CLIENT));
  ok('скриншот с подписью — правки (подпись)', (await A.handleApproveReply(msg('', CLIENT, { photo: [{ file_id: 'p' }], caption: 'Логотип крупнее' }), W.deps)) === true && W.rpc.slice(-1)[0][3] === 'Логотип крупнее');
  W = world(); W.deps.waitSet = async () => false;
  r = await press(A, W, cq('r', AP, CLIENT));
  ok('ожидание не записалось — вопрос не задаём, «не получилось» в окне', r.alert === true && W.sent.length === 0, { r, s: W.sent });
  W = world();
  await press(A, W, cq('r', AP, CLIENT));
  await press(A, W, cq('a', AP, CLIENT));
  ok('передумал и согласовал — вопрос снят вместе с кнопками', W.waits.size === 0 && W.ap[AP].status === 'approved' && W.edits.includes(501));

  console.log('\n[F] связки в функциях и кабинете');
  const cli = fs.readFileSync(path.join(FN, 'tg-client', 'index.ts'), 'utf8');
  ok('tg-client: кнопки ca:* решает только с секретом вебхука, иначе «кнопка сейчас не работает»; ответ на нажатие — до сообщений',
    /if \(cq && parseCa\(cq\.data\)\) \{[^]*?if \(verdict === "ok"\) \{ try \{ res = \(await handleApproveCallback\(cq, CA\)\)[^]*?refuseText\(\{ reason: "untrusted" \}\)[^]*?answerCallbackQuery[^]*?if \(res\.after\)/.test(cli)
      && /return OK\(\);\s*\}\s*try \{\s*if \(await handleClient\(update, verdict === "ok"\)\)/.test(cli) && /кнопка сейчас не работает/i.test(A.refuseText({ reason: 'untrusted' })));
  ok('tg-client: ответ «Что поправить?» — только новое сообщение в группе и только с секретом',
    /if \(trusted && update\.message && \(msg\.chat\.type === "group" \|\| msg\.chat\.type === "supergroup"\)\) \{\s*if \(await handleApproveReply\(msg, CA\)\) return true;/.test(cli));
  const snd = fs.readFileSync(path.join(FN, 'tg-send', 'index.ts'), 'utf8');
  ok('tg-send: кнопки — только task_review, только ботом платформы, только запись этого проекта и только ждущая решения',
    /event_type === "task_review" && token2 === PLATFORM_BOT_TOKEN && approvalKeyboard\(data\.approval_id\)[^]*?String\(ap\.project_id\) === String\(proj\.id\) && ap\.status === "pending"\) extra = \{ reply_markup: approvalKeyboard\(ap\.id\) \}/.test(snd)
      && /tgCall\(proj\.tg_chat_id, text, banner, extra\)/.test(snd) && /tgCall\(proj\.tg_chat_id, text, null, extra\)/.test(snd));
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  ok('кабинет передаёт номер записи согласования в tg-send', /tgNotify\(p\.id,'task_review',\{[^}]*approval_id:\(saved&&saved\.id\)\|\|''/.test(html));

  const C = await import(pathToFileURL(path.join(FN, 'tg-staff', 'cards.ts')).href);
  const card = C.buildText('client_decision', { status: 'changes', title: 'Съёмка рилс', project_name: 'DeTroyd Smart', comment: 'Свет теплее', by: 'Клиент <DTR> · в Telegram' }, 'Мираншах');
  ok('карточка команде «Клиент просит правки»: кто решил (экранировано) и что поправить',
    /Клиент просит правки/.test(card) && card.includes('Решил — <b>Клиент &lt;DTR&gt; · в Telegram</b>') && /Свет теплее/.test(card), card);
  ok('решение в кабинете (без «кто») — карточка как раньше, без строки «Решил»',
    !/Решил/.test(C.buildText('client_decision', { status: 'approved', title: 'Логотип', project_name: 'DeTroyd Smart' }, 'Мираншах')));

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})();
