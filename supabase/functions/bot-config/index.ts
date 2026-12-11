const BOT = Deno.env.get("TELEGRAM_BOT_TOKEN") || Deno.env.get("TG_BOT_TOKEN")!;
const TG = `https://api.telegram.org/bot${BOT}`;
/* Ключ — только из секретов функций (PUBLISH_KEY), не короче 24 знаков: set_menu
   меняет кнопку «Открыть кабинет» у всех пользователей бота. Раньше в коде был
   запасной ключ. Нет секрета — функция отвечает 403. */
const PUBLISH_KEY = Deno.env.get("PUBLISH_KEY") || "";
function keyOk(given: string | null): boolean {
  if (!PUBLISH_KEY || PUBLISH_KEY.length < 24 || !given || given.length !== PUBLISH_KEY.length) return false;
  let d = 0; for (let i = 0; i < given.length; i++) d |= given.charCodeAt(i) ^ PUBLISH_KEY.charCodeAt(i);
  return d === 0;
}
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const MINI_URL = `${SB_URL}/functions/v1/mini`;

function cors(): Record<string,string> { return { "Content-Type":"application/json; charset=utf-8", "Access-Control-Allow-Origin":"*" }; }

async function tgApi(method: string, body?: unknown) {
  const r = await fetch(`${TG}/${method}`, body ? { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify(body) } : undefined);
  return r.json();
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (!keyOk(url.searchParams.get("key"))) return new Response(JSON.stringify({error:"forbidden"}), { status:403, headers: cors() });
  const action = url.searchParams.get("action") || "status";

  if (action === "status") {
    const me = await tgApi("getMe");
    const menuBtn = await tgApi("getChatMenuButton", {});
    const desc = await tgApi("getMyDescription", {});
    const shortDesc = await tgApi("getMyShortDescription", {});
    const cmds = await tgApi("getMyCommands", {});
    return new Response(JSON.stringify({ bot: me.result, menu_button: menuBtn.result, description: desc.result, short_description: shortDesc.result, commands: cmds.result, expected_mini_url: MINI_URL }, null, 2), { headers: cors() });
  }

  if (action === "set_menu") {
    /* Кнопка ведёт только на наши адреса: функция mini этого проекта, detroyd.com
       или адрес мини-приложения из секрета MINI_APP_URL. Чужой адрес в меню бота
       был бы готовым фишингом (любой *.vercel.app — тоже чужой). */
    const target = url.searchParams.get("url") || MINI_URL;
    let okUrl = false;
    try {
      const u = new URL(target), h = u.hostname;
      let mini = ""; try { mini = new URL(Deno.env.get("MINI_APP_URL") || "").hostname; } catch (_) { mini = ""; }
      okUrl = u.protocol === "https:" && (h === new URL(SB_URL).hostname || h === "detroyd.com" || h.endsWith(".detroyd.com") || (!!mini && h === mini));
    } catch (_) { okUrl = false; }
    if (!okUrl) return new Response(JSON.stringify({error:"url must be the mini app"}), { status:400, headers: cors() });
    const label = url.searchParams.get("label") || "Открыть кабинет";
    const r = await tgApi("setChatMenuButton", { menu_button: { type: "web_app", text: label, web_app: { url: target } } });
    return new Response(JSON.stringify({ set: r, applied: { url: target, label } }, null, 2), { headers: cors() });
  }

  return new Response(JSON.stringify({error:"unknown action"}), { status:400, headers: cors() });
});
