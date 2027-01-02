// google-sheets · контент-план по шаблону: чистые функции, проверяет tests/probe_cptpl.js
export const clip = (v, n) => String(v ?? "").trim().slice(0, n);
/* колонки, которые заполняет человек; остальные в шаблоне — формулы, их не трогаем */
export const INPUT = { A: "Дата", B: "Тема", C: "Сценарий", D: "Рубрика", F: "Аудитория", G: "Цель", H: "Формат", I: "Целевое действие", J: "Выполнили действие", K: "Охват", L: "Просмотры", M: "Лайки",
  N: "Комментарии", O: "Сохранения", P: "Пересылки", Q: "Подписки", R: "Переходы в профиль", S: "Тип хука (Reels)", T: "Длительность, сек", U: "Ср. время просмотра, сек", V: "Доля пропусков", AD: "Ссылка на публикацию" };
/* строки кабинета [{«Дата»: «…», …}] → диапазоны для записи, по колонке. Текст, похожий на формулу, остаётся текстом */
export function inputs(rows, tab, max) {
  const R = (Array.isArray(rows) ? rows : []).slice(0, max - 2), out = [];
  for (const [col, name] of Object.entries(INPUT)) {
    const v = R.map((r) => { const t = clip(r && r[name], 2000); return [/^[=+@-]/.test(t) && !/^-?\d+([.,]\d+)?%?$/.test(t) ? "'" + t : t]; });
    if (v.some((x) => x[0])) out.push({ range: "'" + tab + "'!" + col + "3:" + col + (v.length + 2), values: v });
  }
  return out;
}
/* заголовок ищем сам: над ним бывает строка с подписями групп. Пустые строки отбрасываем, номер строки таблицы остаётся — по нему узнаём её в следующий раз */
export function planGrid(values) {
  const V = Array.isArray(values) ? values : [], low = (x) => String(x ?? "").trim().toLowerCase();
  const h = V.slice(0, 10).findIndex((r) => (r || []).some((x) => low(x) === "дата") && (r || []).some((x) => low(x) === "охват"));
  if (h < 0) return null;
  const header = V[h].map((x) => String(x ?? "").trim()), own = new Set(Object.values(INPUT).map(low)), mine = header.map((x) => own.has(low(x)) || /^(дата|тема|сценарий)/i.test(x));
  const rows = [];
  V.slice(h + 1).forEach((r, i) => { const c = header.map((_, j) => String((r || [])[j] ?? "")); if (c.some((x, j) => mine[j] && x.trim())) rows.push({ n: h + 2 + i, c }); });
  return { header, rows };
}
/* тело multipart для Google Диска: описание и сам файл */
export function multipart(meta, file) {
  const b = "triada-" + Math.random().toString(36).slice(2), e = new TextEncoder();
  const head = e.encode("--" + b + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(meta) + "\r\n--" + b + "\r\nContent-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n"), tail = e.encode("\r\n--" + b + "--");
  const bytes = new Uint8Array(head.length + file.length + tail.length); bytes.set(head, 0); bytes.set(file, head.length); bytes.set(tail, head.length + file.length);
  return { type: "multipart/related; boundary=" + b, bytes };
}
