/* Какие старые копии убрать. Базу храним 30 последних дней и первую копию каждого из 12 последних месяцев, файлы — 4 последние.
   Вход: имена выпусков построчно; выход: те, что пора удалить. Чужие имена не трогаем; последнюю копию не удаляем никогда. */
import path from 'node:path';
export function drop(names) { const of = k => names.filter(n => new RegExp('^' + k + '-\\d{4}-\\d\\d-\\d\\d$').test(n)).sort().reverse(), db = of('db'), keep = new Set(db.slice(0, 30)), first = {}; [...db].reverse().forEach(n => { first[n.slice(3, 10)] ??= n; }); Object.keys(first).sort().reverse().slice(0, 12).forEach(m => keep.add(first[m])); of('files').slice(0, 4).forEach(n => keep.add(n)); return [...db, ...of('files')].filter(n => !keep.has(n)); }
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) { let s = ''; for await (const c of process.stdin) s += c; const d = drop(s.split('\n').map(x => x.trim()).filter(Boolean)); if (d.length) console.log(d.join('\n')); }
