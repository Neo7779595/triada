// tg-pay · «Забыли пароль?» с экрана входа: t.me/<бот>?start=parol. Чистые функции — их гоняет tests/probe_lostpw.js (node).
export const LOST = "parol";
const esc = (x) => String(x ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* Кто спрашивает: ответы базы { data, error }. База не ответила — так и говорим: «кабинета нет» было бы неправдой.
   Владелец — по тем же признакам, по которым бот и раньше выдавал доступы: профиль владельца или Telegram, с которого открыли агентство. */
/* человеку — короткий логин: «detroyd» вместо «detroyd@detroyd.triada.app»; своя почта владельца остаётся целиком */
export const shortLogin = (e) => String(e || "").replace(/@[a-z0-9-]+\.triada\.app$/i, "");
export function lostState(profiles, agencies, logins) {
  const P = (profiles && profiles.data) || [], A = (agencies && agencies.data) || [];
  if (P.some((x) => x.role === "agency_owner") || A.length) return { kind: "owner" };
  if ([profiles, agencies, logins].some((r) => !r || r.error)) return { kind: "wait" };
  /* этот Telegram открывает кабинет сам, без пароля: пароль не выдаём, показываем вход */
  const L = (logins.data || []).map((x) => x.profiles).filter((x) => x && !x.archived_at), me = P[0] || L[0];
  if (L.length) return { kind: "enter", owner: L[0].role === "agency_owner" };
  return me ? { kind: "member", agency: (me.agencies && me.agencies.name) || "" } : { kind: "none" };
}
export function lostText(st) {
  if (st.kind === "wait") return "<b>Не получилось проверить</b>\n\nНажмите ещё раз через минуту.";
  if (st.kind === "enter") return "<b>Вам пароль не нужен</b>\nЭтот Telegram открывает ваш кабинет сам — нажмите кнопку ниже." + (st.owner ? "\n\nНовый пароль задайте в кабинете: «Мой профиль» → «Сменить пароль»." : "\n\nНовый пароль для компьютера задаст владелец или директор агентства.");
  if (st.kind === "member") return "<b>Пароль задаёт руководитель</b>\n" + (st.agency ? "Ваш кабинет — «" + esc(st.agency) + "». " : "") + "Попросите владельца или директора агентства задать новый пароль.";
  return "<b>Кабинета на этот Telegram нет</b>\n\nОткройте своё агентство — выберите тариф, и доступы придут сюда."
    + "\n\n<b>Уже работаете в агентстве или вы его клиент?</b>\nНовый пароль задаст владелец или директор агентства."
    + "\n\n<b>Вы владелец?</b>\nНапишите боту с того Telegram, с которого открывали агентство.";
}
export function lostRows(st) {
  if (st.kind === "enter") return [[{ text: "Открыть кабинет", web_app: { url: "https://detroyd.com/" } }]];
  return st.kind === "none" ? [[{ text: "Открыть агентство", callback_data: "reg:1" }]] : st.kind === "wait" ? [[{ text: "Проверить ещё раз", callback_data: "lost:1" }]] : [];
}
