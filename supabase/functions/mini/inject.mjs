// mini/inject.mjs · дописать скрипт долларовой кассы (mini-pay.mjs) в страницу мини-приложения.
// Страница лежит в хранилище (app/mini.html); скрипт — в репозитории. Скрипта нет или у страницы
// нет </body> — страница отдаётся как есть. «</script» внутри скрипта экранируется, чтобы не закрыть тег.
export function withUsdScript(html, js) {
  if (!js || typeof html !== "string") return html;
  const i = html.lastIndexOf("</body>");
  if (i < 0) return html;
  return html.slice(0, i) + "<script>" + String(js).replace(/<\/script/gi, "<\\/script") + "</script>" + html.slice(i);
}
