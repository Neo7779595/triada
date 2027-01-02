/* ═══ Оплата в мини-приложении: срок и страна ═══
   Страница мини-приложения живёт в хранилище (app/mini.html); функция mini дописывает этот скрипт
   перед </body> (MINI_PAY_JS — исходный текст функции ниже; модуль импортируется, поэтому едет вместе с функцией).
   • Срок: над тарифами «1 месяц / 3 месяца» — квартал по квартальной цене (плати за 2 — получи 3), как в кабинете.
   • Страна: пока владелец не включил доллары (карта Visa и цены в $ в админке), выбора нет. Включил — над тарифами
     появляется выбор страны, а для Казахстана, Кыргызстана, Таджикистана и других стран цены, счёт и подсказка
     «как перевести» — в долларах, с «≈ в вашей валюте» по курсу ЦБ. Узбекистан платит в сумах как раньше.
   Сумму счёта считает сервер (tariffPrice в money.mjs) — здесь только показ того же правила. */
function miniPay() {
  "use strict";
  if (typeof ST === "undefined" || typeof renderTariffs !== "function" || typeof renderPay !== "function") return;

  var SIGN = { KZT: "₸", KGS: "сом", TJS: "смн" };
  var LANG = { kk: "KZ", ky: "KG", tg: "TJ", uz: "UZ" };
  var orig = { renderTariffs: renderTariffs, afterFormShow: typeof afterFormShow === "function" ? afterFormShow : null,
               renderPay: renderPay, call: typeof call === "function" ? call : null };
  var picked = false;          // страну выбрали руками — её и отправляем серверу
  var origMini = null;         // исходный текст подсказки под суммой — вернуть для сумов

  function e(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function bill() { return (ST.pay && ST.pay.billing) || null; }
  function on() { var b = bill(); return !!(b && b.usd); }
  function groups(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " "); }
  function usd(v) { return "$" + Number(v).toFixed(2).replace(/\.00$/, ""); }
  function approx(v, country) {
    var b = bill(), c = b && b.countries && b.countries[country], loc = c && c.local, rate = loc && b.fx ? Number(b.fx[loc]) : NaN;
    if (!loc || !(rate > 0) || !isFinite(Number(v))) return "";
    return "≈ " + groups(Math.round(Number(v) * rate)) + " " + SIGN[loc];
  }
  function agencyCountry() {
    if (!ST.renew || !Array.isArray(ST.agencies)) return null;
    for (var i = 0; i < ST.agencies.length; i++) if (ST.agencies[i] && String(ST.agencies[i].id) === String(ST.renew)) return ST.agencies[i].billing_country || "UZ";
    return null;
  }
  function country() {
    if (!on()) return "UZ";
    if (!picked) {
      var ag = agencyCountry();
      if (ag) ST.country = ag;
      else if (!ST.country) {
        var lc = "";
        try { lc = String(Telegram.WebApp.initDataUnsafe.user.language_code || "").slice(0, 2); } catch (_e) { lc = ""; }
        ST.country = LANG[lc] || "UZ";
      }
    }
    var cs = bill().countries || {};
    return cs[ST.country] ? ST.country : "UZ";
  }
  /* одна цена за месяц: выбора срока нет (владелец, 02.01.2027) */
  function months() { return 1; }
  function priceOf(t, ccy, m) {                         // квартал без квартальной цены — 2 месяца, как на сервере
    if (ccy === "USD") {
      if (!(Number(t.price_usd) > 0)) return null;
      if (m === 3) return Number(t.quarterly_price_usd) > 0 ? Number(t.quarterly_price_usd) : Math.round(Number(t.price_usd) * 200) / 100;
      return Math.round(Number(t.price_usd) * m * 100) / 100;
    }
    if (!(Number(t.price) > 0)) return null;
    if (m === 3) return Number(t.quarterly_price) > 0 ? Number(t.quarterly_price) : Number(t.price) * 2;
    return Number(t.price) * m;
  }
  function sum(n) { return typeof money === "function" ? money(n) : groups(Math.round(Number(n))); }
  function isUsd() { var c = country(); var cs = bill() && bill().countries; return !!(cs && cs[c] && cs[c].ccy === "USD"); }
  function say(msg) { try { Telegram.WebApp.showAlert(msg); } catch (_e) { window.alert(msg); } }

  /* Выбор страны — строка флажков над списком тарифов. */
  function picker(box) {
    var wrap = document.getElementById("usdCountry");
    if (!on()) { if (wrap) wrap.remove(); return; }
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.id = "usdCountry";
      wrap.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px";
      box.parentNode.insertBefore(wrap, box);
    }
    var cs = bill().countries || {}, cur = country(), html = "";
    ["UZ", "KZ", "KG", "TJ", "XX"].forEach(function (k) {
      if (!cs[k]) return;
      var act = k === cur;
      html += '<button type="button" data-cc="' + k + '" style="font:inherit;font-size:13px;padding:6px 10px;border-radius:10px;cursor:pointer;' +
        "border:1px solid " + (act ? "currentColor" : "rgba(127,127,127,.35)") + ";background:" + (act ? "rgba(127,127,127,.16)" : "transparent") +
        ';color:inherit">' + e(cs[k].flag) + " " + e(cs[k].name) + " · " + (cs[k].ccy === "USD" ? "$" : "сум") + "</button>";
    });
    wrap.innerHTML = html;
    Array.prototype.forEach.call(wrap.querySelectorAll("button[data-cc]"), function (b) {
      b.onclick = function () { picked = true; ST.country = b.getAttribute("data-cc"); renderTariffs(); };
    });
  }

  /* Срок — две кнопки над тарифами (под выбором страны). */
  renderTariffs = function () {
    orig.renderTariffs.apply(this, arguments);
    var box = document.getElementById("tariffList");
    if (!box) return;
    picker(box);
    var dollars = on() && isUsd(), m = months();
    if (!dollars && m === 1) return;                      // сумы помесячно — как на странице
    var c = country(), list = ST.tariffs || [];
    Array.prototype.forEach.call(box.children, function (el, i) {
      var t = list[i], pr = el.querySelector(".pr");
      if (!t || !pr) return;
      var per = m === 3 ? "3 мес" : (t.per || "мес");
      if (!dollars) { pr.innerHTML = "<b>" + e(sum(priceOf(t, "UZS", m))) + "</b><span>сум / " + e(per) + "</span>"; return; }
      if (t.price_usd == null) {
        pr.innerHTML = "<b>—</b><span>нет в $</span>";
        el.style.opacity = ".45";
        el.onclick = function () { say("Тариф «" + t.name + "» пока не продаётся в долларах. Выберите другой или напишите в DETROYD."); };
        return;
      }
      var p = priceOf(t, "USD", m), ap = approx(p, c);
      pr.innerHTML = "<b>" + e(usd(p)) + "</b><span>/ " + e(per) + (ap ? " · " + e(ap) : "") + "</span>";
    });
  };

  if (orig.afterFormShow) {
    afterFormShow = function () {
      orig.afterFormShow.apply(this, arguments);
      var sub = document.getElementById("formSub");
      if (!sub || !ST.sel) return;
      var dollars = on() && isUsd(), m = months();
      if (!dollars && m === 1) return;                    // сумы помесячно — текст страницы
      if (dollars && ST.sel.price_usd == null) return;
      var p = priceOf(ST.sel, dollars ? "USD" : "UZS", m), ap = dollars ? approx(p, country()) : "";
      sub.textContent = "Тариф «" + ST.sel.name + "» · " + (dollars ? usd(p) : sum(p) + " сум") + (m === 3 ? " за 3 месяца" : "/мес") + (ap ? " " + ap : "");
    };
  }

  /* Подписка одна (владелец, 02.01.2027): выбирать не из чего — она выбрана сразу, слова «тариф» нет */
  function one() { return (ST.tariffs || []).length === 1 ? ST.tariffs[0] : null; }
  function put(q, s) { var x = document.querySelector(q); if (x) x.textContent = s; }
  put("#s-pay .warn", "Кабинет открывается после подтверждения оплаты."); put("#paySub", "Переведите сумму и приложите чек.");
  var list0 = renderTariffs, form0 = afterFormShow;
  renderTariffs = function () {
    list0.apply(this, arguments); var t = one(); if (!t) return;
    put("#s-tariff .h1", ST.renew ? "Продление на месяц" : "Подписка"); put("#s-tariff .sub", "Проекты, сотрудники и клиенты без ограничений.");
    if (isUsd() && t.price_usd == null) return;
    var el = document.querySelector("#tariffList > div"); if (el) el.classList.add("sel"); ST.sel = t; if (typeof syncButtons === "function") syncButtons();
  };
  afterFormShow = function () {
    form0.apply(this, arguments); var t = one(); if (!t || !ST.sel) return;
    var u = on() && isUsd(), v = priceOf(t, u ? "USD" : "UZS", 1), ap = u ? approx(v, country()) : ""; put("#formSub", "Подписка · " + (u ? usd(v) : sum(v) + " сум") + " в месяц" + (ap ? " " + ap : ""));
  };

  /* Срок и страну — серверу: он сам выберет валюту, карту и сумму. Без выбора страны сервер берёт страну агентства. */
  if (orig.call) {
    call = function (action, extra) {
      if ((action === "order" || action === "renew" || action === "changePlan") && extra && typeof extra === "object" && extra.months == null) {
        extra = Object.assign({}, extra, { months: months() });   // срок, переданный самой страницей, не трогаем
      }
      if (on() && (action === "order" || ((action === "renew" || action === "changePlan") && picked)) && extra && typeof extra === "object") {
        extra = Object.assign({}, extra, { country: country() });
      }
      return orig.call.call(this, action, extra);
    };
  }

  renderPay = function (d) {
    orig.renderPay.apply(this, arguments);
    var lbl = document.getElementById("tariffLbl");
    if (lbl && d && Number(d.months) === 3) lbl.textContent = lbl.textContent + " · 3 месяца";
    var cur = document.querySelector("#s-pay .cur"), mini = document.querySelector("#s-pay .mini");
    if (mini && origMini === null) origMini = mini.textContent;
    var first = cur && cur.firstChild && cur.firstChild.nodeType === 3 ? cur.firstChild : null;
    if (!d || d.currency !== "USD") {
      if (first) first.nodeValue = "сум · ";
      if (mini && origMini !== null) mini.textContent = origMini;
      return;
    }
    var flat = Number(d.amount) % 1 === 0, amt = flat ? String(Number(d.amount)) : Number(d.amount).toFixed(2), dot = amt.indexOf(".");   // ровный счёт — «$30»; с центами — только прежние
    var big = document.getElementById("amtBig");
    if (big) big.innerHTML = flat ? "$" + e(amt) : "$" + e(amt.slice(0, dot + 1)) + '<span class="tail">' + e(amt.slice(dot + 1)) + "</span>";
    var plain = document.getElementById("amtPlain"); if (plain) plain.textContent = "$" + amt;
    var cp = document.getElementById("copyAmt"); if (cp) cp.dataset.copy = amt;
    if (first) first.nodeValue = "USD · " + (d.approx ? d.approx + " · " : "");
    if (mini) mini.textContent = (d.how ? d.how + " " : "") + "Переведите " + (flat ? "" : "ровно ") + "$" + amt + (flat ? "" : " — центы помогают узнать ваш платёж") + ". Сфотографируйте чек — остальное сделаем мы.";
  };

  /* История платежей агентства: страница подписывает сумму «сум», поэтому долларовый платёж сервер
     отдаёт без amount, а с amount_text («$20.37») — его и ставим в начало строки. */
  if (typeof renderAgency === "function") {
    orig.renderAgency = renderAgency;
    renderAgency = function (d) {
      orig.renderAgency.apply(this, arguments);
      var pms = (d && d.payments) || [];
      if (!pms.some(function (p) { return p && p.amount_text; })) return;
      var card = null;
      Array.prototype.forEach.call(document.querySelectorAll("#agencyBody .sec"), function (sec) {
        if (/^История платежей/.test(sec.textContent)) card = sec.nextElementSibling;
      });
      if (!card) return;
      var rows = card.querySelectorAll(".kv");
      pms.forEach(function (p, i) {
        var v = p && p.amount_text && rows[i] ? rows[i].querySelector(".v") : null;
        if (v) v.insertBefore(document.createTextNode(p.amount_text + " "), v.firstChild);
      });
    };
  }
}

export const MINI_PAY_JS = "(" + miniPay.toString() + ")();";
