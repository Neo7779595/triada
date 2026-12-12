// TRIADA · google-auth — подключение и отключение аккаунта Google.
//
// Действия:
//   POST ?action=start       — владелец подключает аккаунт агентства (календарь и диск)
//   POST ?action=me_start    — сотрудник подтверждает свою рабочую почту (только адрес)
//   GET  ?action=callback    — сюда возвращает Google с кодом
//   POST ?action=revoke      — владелец отзывает доступ агентства и стирает токены
//
// Шлюзу JWT не проверяется намеренно: callback — это GET от Google без
// заголовка авторизации. Проверка своя: действия пользователя требуют JWT
// в caller(), а возврат от Google — одноразового state из базы.
//
// Токены никогда не покидают эту функцию и таблицу google_accounts: у неё
// включён RLS без единой политики, читать её может только service_role.
//
// В репозитории с 2026-12-12 (до этого жила только в Supabase, версия 14). Отличия от v14:
//   * «Взять из Google» явно ставит google_email_ok = true — адрес пришёл из Google и подтверждён
//     (без этого триггер _gcal_mail_trust не поднимает подтверждение у уже вписанного того же адреса);
//   * revoke — только владелец агентства (раньше отключить Google агентства мог любой сотрудник).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID") || "";
const CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET") || "";
const APP_URL = Deno.env.get("APP_URL") || "https://detroyd.com";
/* Возврат от Google ведём через собственный домен, а не через supabase.co.
   Google требует, чтобы все домены из настроек приложения были подтверждены
   в Search Console, а supabase.co нам не принадлежит — с ним заявку на
   верификацию не примут. На detroyd.com стоит переадресация этого адреса
   на эту же функцию (vercel.json), так что путь запроса не меняется.
   Адрес задаётся только здесь: переменную окружения GOOGLE_REDIRECT намеренно
   не читаем — она осталась от прежней схемы и молча уводила Google
   обратно на supabase.co. */
const REDIRECT = APP_URL + "/google/callback";

/* Запрашиваем минимум. calendar.app.created даёт право только на календари,
   которые создало само приложение, — чужие календари пользователя ему недоступны.
   drive.file — только файлы, созданные нами или явно выбранные пользователем.
   calendar.acls нужен отдельно: без него Google отвечает «insufficient scopes»
   на любую попытку поделиться календарём, даже своим собственным.
   Все три намеренно узкие: это то, что Google просит обосновать на ревью.

   «Ограниченных» (restricted) прав здесь нет ни одного, и это осознанно.
   Единственным таким правом был gmail.modify для раздела почты: одно его
   присутствие переводило всю заявку на верификацию в режим обязательного
   платного аудита безопасности CASA с переаттестацией каждый год. Раздел
   почты убран, право убрано вместе с ним — осталась одна чувствительная
   область calendar.acls, которая проходит обычную проверку. */
const SCOPES = (Deno.env.get("GOOGLE_SCOPES") || [
  "openid",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/calendar.app.created",
  "https://www.googleapis.com/auth/calendar.acls",
  "https://www.googleapis.com/auth/drive.file",
].join(" ")).trim();

/* подключать и отключать Google агентства может только его владелец */
const OWNER_ROLES = ["agency_owner", "superadmin"];

const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });

const J = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    },
  });

/* Шлюз Supabase принудительно отдаёт ответы функций как text/plain с nosniff —
   отрисовать здесь HTML нельзя. Поэтому уводим пользователя редиректом на
   собственную страницу detroyd.com/google-done/, где мы полностью управляем
   и разметкой, и кодировкой. */
function done(ok: boolean, message: string, email = "", purpose = "agency") {
  const u = new URL(APP_URL + "/google-done/");
  u.searchParams.set("ok", ok ? "1" : "0");
  if (email) u.searchParams.set("email", email);
  if (purpose && purpose !== "agency") u.searchParams.set("what", purpose);
  if (!ok && message) u.searchParams.set("msg", message.slice(0, 300));
  return new Response(null, { status: 302, headers: { Location: u.toString(), "Cache-Control": "no-store" } });
}

/** Кто вызывает: по JWT сотрудника достаём его профиль и агентство. */
async function caller(req: Request) {
  const auth = req.headers.get("Authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const { data: u } = await sb.auth.getUser(token);
  if (!u?.user) return null;
  const { data: prof } = await sb.from("profiles")
    .select("id,agency_id,role,full_name,google_email")
    .eq("id", u.user.id).is("archived_at", null).maybeSingle();
  if (!prof?.agency_id) return null;
  return prof;
}

/** Обменять код или refresh-токен на access-токен. */
async function tokenRequest(body: Record<string, string>) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body).toString(),
  });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, data: j };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return J({ ok: true });

  const url = new URL(req.url);
  /* Возврат от Google узнаём по самим параметрам, а не только по action:
     переадресация с нашего домена может не донести служебный параметр,
     а code и state приходят всегда. */
  const looksLikeCallback = url.searchParams.has("code") || url.searchParams.has("error");
  const action = url.searchParams.get("action") || (looksLikeCallback ? "callback" : "status");

  if (!CLIENT_ID || !CLIENT_SECRET) {
    const msg = "Интеграция с Google ещё не настроена: не заданы GOOGLE_CLIENT_ID и GOOGLE_CLIENT_SECRET.";
    return action === "callback" ? done(false, msg) : J({ error: "not_configured", message: msg }, 503);
  }

  /* Раздел почты убран вместе с правом gmail.modify. Старые вкладки и
     сохранённые ссылки могут ещё стучаться сюда — отвечаем понятно, а не
     «unknown action», и главное: экран согласия Google при этом не
     открывается, то есть право у пользователя больше не запрашивается. */
  if (action === "mail_start" || action === "mail_revoke") {
    return J({ error: "gone", message: "Раздел почты отключён." }, 410);
  }

  // ─── 1. Интерфейс просит ссылку на экран согласия ───────────────
  if (action === "start") {
    const prof = await caller(req);
    if (!prof) return J({ error: "unauthorized" }, 401);
    if (!OWNER_ROLES.includes(String(prof.role || ""))) {
      return J({ error: "forbidden", message: "Подключить Google может только владелец агентства." }, 403);
    }

    const state = crypto.randomUUID() + "." + crypto.randomUUID();
    await sb.from("google_oauth_states").insert({
      state, agency_id: prof.agency_id, profile_id: prof.id, purpose: "agency",
      redirect: url.searchParams.get("redirect") || null,
    });
    // чистим протухшие state, чтобы таблица не росла
    await sb.from("google_oauth_states").delete()
      .lt("created_at", new Date(Date.now() - 3600000).toISOString());

    const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    auth.searchParams.set("client_id", CLIENT_ID);
    auth.searchParams.set("redirect_uri", REDIRECT);
    auth.searchParams.set("response_type", "code");
    auth.searchParams.set("scope", SCOPES);
    auth.searchParams.set("access_type", "offline");   // нужен refresh-токен
    auth.searchParams.set("prompt", "consent");        // иначе при повторном согласии refresh не придёт
    auth.searchParams.set("include_granted_scopes", "true");
    auth.searchParams.set("state", state);
    return J({ url: auth.toString() });
  }

  /* ─── 1б. Сотрудник подтверждает свою рабочую почту ───────────────
     Просим только имя аккаунта — ни календаря, ни диска, ни доступа к
     переписке. Токен после получения адреса сразу аннулируем: хранить его
     незачем, и это единственный сценарий, где вход делает не владелец
     агентства. Права openid и userinfo.email у Google не чувствительные,
     экран предупреждения на них не показывается. */
  if (action === "me_start") {
    const prof = await caller(req);
    if (!prof) return J({ error: "unauthorized" }, 401);

    const state = crypto.randomUUID() + "." + crypto.randomUUID();
    await sb.from("google_oauth_states").insert({
      state, agency_id: prof.agency_id, profile_id: prof.id, purpose: "identity",
    });
    await sb.from("google_oauth_states").delete()
      .lt("created_at", new Date(Date.now() - 3600000).toISOString());

    const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    auth.searchParams.set("client_id", CLIENT_ID);
    auth.searchParams.set("redirect_uri", REDIRECT);
    auth.searchParams.set("response_type", "code");
    auth.searchParams.set("scope", "openid https://www.googleapis.com/auth/userinfo.email");
    /* prompt намеренно не задаём: если человек уже вошёл в Google в этом браузере
       и однажды дал согласие, Google вернёт нас молча, без единого экрана.
       Принудительный выбор аккаунта нужен только когда адрес меняют осознанно. */
    if (url.searchParams.get("force") === "1") auth.searchParams.set("prompt", "select_account");
    else if (prof.google_email) auth.searchParams.set("login_hint", String(prof.google_email));
    auth.searchParams.set("state", state);
    return J({ url: auth.toString() });
  }

  // ─── 2. Возврат с экрана согласия ──────────────────────────────
  if (action === "callback") {
    const err = url.searchParams.get("error");
    if (err) return done(false, err === "access_denied"
      ? "Вы отклонили запрос на доступ. Ничего страшного — можно подключить позже."
      : ("Google вернул ошибку: " + err));

    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || !state) return done(false, "Google не передал код авторизации.");

    // state одноразовый: сразу забираем и удаляем
    const { data: st } = await sb.from("google_oauth_states").select("*").eq("state", state).maybeSingle();
    await sb.from("google_oauth_states").delete().eq("state", state);
    if (!st) return done(false, "Ссылка устарела. Начните подключение заново.");

    const purpose = String(st.purpose || "agency");

    const tok = await tokenRequest({
      code, client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
      redirect_uri: REDIRECT, grant_type: "authorization_code",
    });
    if (!tok.ok || !tok.data?.access_token) {
      return done(false, "Не удалось обменять код на токен: " + (tok.data?.error_description || tok.data?.error || "неизвестная ошибка"), "", purpose);
    }

    // узнаём, какой именно аккаунт подключили
    let email = "", sub = "";
    try {
      const r = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: "Bearer " + tok.data.access_token },
      });
      const info = await r.json();
      email = String(info?.email || "");
      sub = String(info?.sub || "");
    } catch (_) { /* не критично: аккаунт всё равно подключён */ }

    /* Сотрудник просто подтверждал свою почту: записываем адрес в профиль,
       токен сразу отзываем и никуда не сохраняем. */
    if (purpose === "identity") {
      if (!email) return done(false, "Google не сообщил адрес почты.", "", "identity");
      try {
        await fetch("https://oauth2.googleapis.com/revoke", {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token: String(tok.data.access_token) }).toString(),
        });
      } catch (_) { /* не критично: токен и так короткоживущий, а прав у него почти нет */ }
      /* адрес пришёл от самого Google — подтверждён (по нему ответственного зовут в календарь) */
      const { error: upErr } = await sb.from("profiles")
        .update({ google_email: email.toLowerCase(), google_email_ok: true }).eq("id", st.profile_id);
      if (upErr) return done(false, "Не удалось сохранить почту: " + upErr.message, "", "identity");
      return done(true, "", email, "identity");
    }

    /* Возврат от прежнего подключения почты. Раздел убран, сохранять такой
       токен некуда — сразу аннулируем его у Google, чтобы не висел выданным. */
    if (purpose === "mail") {
      try {
        await fetch("https://oauth2.googleapis.com/revoke", {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token: String(tok.data.access_token) }).toString(),
        });
      } catch (_) { /* даже если Google недоступен — у себя мы ничего не сохранили */ }
      return done(false, "Раздел почты отключён.", "", "mail");
    }

    const granted = String(tok.data.scope || "").split(/\s+/).filter(Boolean);

    /* Пока приложение не прошло проверку Google, на экране согласия галочки
       у «чувствительных» доступов стоят СНЯТЫМИ. Если человек их не отметил,
       Google возвращает токен без прав на Календарь и Диск. Сохранять такой
       токен нельзя: он затрёт рабочий и оставит агентство без интеграции.
       Поэтому ничего не пишем и объясняем, что делать. */
    const NEEDED: [string, string][] = [
      ["https://www.googleapis.com/auth/calendar.app.created", "Календарь"],
      ["https://www.googleapis.com/auth/calendar.acls", "доступ к календарю для команды"],
      ["https://www.googleapis.com/auth/drive.file", "Диск"],
    ];
    const lack = NEEDED.filter(([s]) => !granted.includes(s)).map(([, n]) => n);
    if (lack.length) {
      const { data: prev } = await sb.from("google_accounts")
        .select("scopes").eq("agency_id", st.agency_id).limit(1).maybeSingle();
      const prevOk = !!prev && NEEDED.every(([s]) => ((prev.scopes as string[]) || []).includes(s));
      return done(false,
        "На экране Google не отмечены галочки: " + lack.join(", ") + ". " +
        (prevOk
          ? "Прежнее подключение не тронуто — нажмите «Переподключить» ещё раз и отметьте все галочки."
          : "Нажмите «Переподключить» ещё раз и отметьте все галочки."));
    }

    const expires = new Date(Date.now() + (Number(tok.data.expires_in) || 3600) * 1000).toISOString();

    /* refresh_token приходит только при первом согласии. Если Google его не прислал —
       не затираем сохранённый, иначе потеряем доступ навсегда. */
    const row: Record<string, unknown> = {
      agency_id: st.agency_id, connected_by: st.profile_id,
      google_email: email, google_sub: sub || email || crypto.randomUUID(),
      scopes: granted, access_token: tok.data.access_token, expires_at: expires,
      status: "active", last_error: null, is_primary: true, updated_at: new Date().toISOString(),
    };
    if (tok.data.refresh_token) row.refresh_token = tok.data.refresh_token;

    const { error } = await sb.from("google_accounts")
      .upsert(row, { onConflict: "agency_id,google_sub" });
    if (error) return done(false, "Не удалось сохранить подключение: " + error.message);

    return done(true, "", email);
  }

  // ─── 3. Отключение ─────────────────────────────────────────────
  if (action === "revoke") {
    const prof = await caller(req);
    if (!prof) return J({ error: "unauthorized" }, 401);
    /* отключение стирает связи календарей и диска всего агентства — только владелец */
    if (!OWNER_ROLES.includes(String(prof.role || ""))) {
      return J({ error: "forbidden", message: "Отключить Google может только владелец агентства." }, 403);
    }

    const { data: acc } = await sb.from("google_accounts")
      .select("id,refresh_token,access_token").eq("agency_id", prof.agency_id).limit(1).maybeSingle();
    if (!acc) return J({ ok: true, message: "Подключения и так нет." });

    // просим Google аннулировать выданный доступ
    const t = acc.refresh_token || acc.access_token;
    if (t) {
      try {
        await fetch("https://oauth2.googleapis.com/revoke", {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token: String(t) }).toString(),
        });
      } catch (_) { /* даже если Google недоступен — токены у себя всё равно стираем */ }
    }
    await sb.from("google_accounts").delete().eq("id", acc.id);
    await sb.from("google_links").delete().eq("agency_id", prof.agency_id);
    return J({ ok: true, message: "Доступ отозван, токены удалены." });
  }

  // ─── 4. Статус (для отладки) ───────────────────────────────────
  if (action === "status") {
    const prof = await caller(req);
    if (!prof) return J({ error: "unauthorized" }, 401);
    const { data: acc } = await sb.from("google_accounts")
      .select("google_email,scopes,status,last_sync_at,created_at")
      .eq("agency_id", prof.agency_id).maybeSingle();
    return J({
      connected: !!acc, account: acc || null, scopes_requested: SCOPES.split(" "),
    });
  }

  return J({ error: "unknown action" }, 400);
});
