/* Словари кабинета агентства: tools/lang-ag.tsv → lang/ag-uz.js и lang/ag-en.js.

     node tools/lang.mjs

   tools/lang-ag.tsv — одна строка на фразу: русский, узбекский, английский (через табуляцию). §0§ — сюда кабинет подставит число
   или имя, <0>…</0> — выделенный кусок. Фраза без подстановок попадает в t, с подстановками — в p вместе с ключевым словом,
   по которому её быстро находят на экране (lgReady и lgTr в index.html). Готовые файлы правим только через таблицу. */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const rows = fs.readFileSync(path.join(root, 'tools/lang-ag.tsv'), 'utf8').split('\n').filter(x => x.trim() && x[0] !== '#').map(x => x.split('\t'));
const low1 = new Set(rows.map(r => r[0].toLowerCase()));
const LANG = [['uz', 1], ['en', 2]];
const MON = { uz: [['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'], ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek']],
  en: [['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']] };
const UNIT = { uz: { тыс: 'ming', млн: 'mln', млрд: 'mlrd', сум: 'so‘m', ч: 'soat', м: 'daq', час: 'soat', часа: 'soat', часов: 'soat', мин: 'daq', сек: 's', с: 's', дн: 'kun', д: 'kun', день: 'kun', дня: 'kun', дней: 'kun', шт: 'dona', мес: 'oy', нед: 'hafta', мб: 'MB', кб: 'KB', гб: 'GB', руб: 'rubl', р: 'rubl', п: 'b.', пп: 'f.p.' },
  en: { тыс: 'K', млн: 'M', млрд: 'B', сум: 'UZS', ч: 'h', м: 'm', час: 'h', часа: 'h', часов: 'h', мин: 'min', сек: 's', с: 's', дн: 'd', д: 'd', день: 'day', дня: 'days', дней: 'days', шт: 'pcs', мес: 'mo', нед: 'wk', мб: 'MB', кб: 'KB', гб: 'GB', руб: 'RUB', р: 'RUB', п: 'pt', пп: 'pp' } };
/* Что считают: в коде это тройки форм («задача», «задачи», «задач»). */
const forms = [...html.matchAll(/'([а-яё ]{2,30})'\s*,\s*'([а-яё ]{2,30})'\s*,\s*'([а-яё ]{2,30})'/g)].map(m => [m[1], m[2], m[3]]).filter(([a, b, c]) => a.slice(0, 3) === b.slice(0, 3) || a.slice(0, 2) === c.slice(0, 2));
const low = i => { const o = {}; rows.forEach(r => { o[r[0].toLowerCase()] = r[i]; }); return o; };
/* Подписи внутри стилей: content:"…" */
const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1].replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');
const cssFor = (i, L) => { const T = low(i); let out = ''; const walk = (txt, media) => { const re = /([^{}]+)\{((?:[^{}]|\{[^{}]*\})*)\}/g; let m; while ((m = re.exec(txt))) { const sel = m[1].trim(), body = m[2];
    if (/^@(media|supports|container)/.test(sel)) { walk(body, sel); continue; }
    const c = /content:\s*(["'])([^"']*[А-Яа-яЁё][^"']*)\1/.exec(body); if (!c || /#app(-cl)?[ .,)]/.test(sel) || /\.(clm|cl)-/.test(sel)) continue;
    const core = c[2].trim().replace(/^· /, ''), t = T[core.toLowerCase()]; if (!t) { console.warn('нет перевода подписи из стилей:', core); continue; }
    const s = sel.split(',').map(x => 'html[lang="' + L + '"] ' + x.trim().replace(/^html(?=[[. ])/, '')).join(','), r = s + '{content:"' + c[2].replace(core, t).replace(/"/g, '\\"') + '"}'; out += media ? media + '{' + r + '}' : r; } }; walk(css, ''); return out; };
for (const [L, i] of LANG) {
  const t = {}, p = [];
  const queue = rows.map(r => [r[0], r[i]]), add = (a, b) => { if (!low1.has(a.toLowerCase())) queue.push([a, b]); };
  for (const [src, out] of queue) { if (!out) throw new Error('нет перевода: ' + src);
    if (!/§\d+§/.test(src)) { t[src] = out; continue; }
    /* точку в конце кабинет отрезает и разбирает фразу без неё — такой образец тоже нужен */
    if (/[^.]\.$/.test(src) && /[^.]\.$/.test(out)) add(src.slice(0, -1), out.slice(0, -1));
    /* две подстановки подряд в конце: вторая чаще пуста («17 в срок из 20» + значок) */
    const tw = /(§\d+§)(§\d+§)$/.exec(src); if (tw && out.endsWith(tw[2])) add(src.slice(0, -tw[2].length), out.slice(0, -tw[2].length).trim());
    /* подстановка прилипла к краю («§0§Скачать» — это значок): сама подпись нужна и без неё */
    const cut = v => v.replace(/^(?:§\d+§)+|(?:§\d+§)+$/g, '').trim(), c = cut(src); if (c !== src && !/§/.test(c) && /[а-яё]{3}/i.test(c) && !/§/.test(cut(out)) && !low1.has(c.toLowerCase())) t[c] = cut(out);
    /* ключ — самое длинное слово, которое не прилипло к подстановке */
    const w = (src.toLowerCase().match(/(?<![а-яё§])[а-яё]+(?![а-яё§])/g) || []).sort((a, b) => b.length - a.length)[0]; if (!w) { if (process.argv[2] === '-v') console.warn('образец без ключа:', src); continue; }
    p.push([src, out, w, src.replace(/§\d+§|<[^>]*>|\s/g, '').length]); }
  const T = low(i), one = {}, many = {}, ta = {}, sg = {};
  forms.forEach(([a, b, c]) => [T[b], T[c]].forEach(z => { const x = (T[a] || '').toLowerCase(), y = (z || '').toLowerCase(); if (!x || !y) return;
    if (L === 'en') { const p = x.split(' ')[0], q = y.split(' ')[0]; if (q === p + 's' || q === p + 'es' || q === p.replace(/y$/, 'ies') && p !== q) { one[q] = p; many[p] = q; } }
    else if (!/^(so‘m|kun|soat|daqiqa|oy|hafta|yil|marta|foiz)/.test(x) && !/lar$/.test(x)) { ta[x] = 1; sg[x + 'lar'] = x; } }));
  const D = { t, p, one, many, ta, sg, mon: MON[L], unit: UNIT[L], css: cssFor(i, L) };
  fs.writeFileSync(path.join(root, 'lang/ag-' + L + '.js'), '/* Собрано из tools/lang-ag.tsv командой node tools/lang.mjs — руками не править. */\n(window.LANG_AG=window.LANG_AG||{})[\'ag-' + L + '\']=' + JSON.stringify(D).replace(/<\/script/gi, '<\\/script') + ';\n');
  console.log(L + ': фраз ' + Object.keys(t).length + ', с подстановками ' + p.length + ', ' + Math.round(fs.statSync(path.join(root, 'lang/ag-' + L + '.js')).size / 1024) + ' КБ');
}
