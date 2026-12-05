/*
 * StockSwap App — логика.
 * Без фреймворков и сборки: hash-роутер на History API, состояние в localStorage,
 * экраны — шаблонные строки, обработчики — делегирование.
 */
(function () {
  'use strict';

  var D = window.SS_DATA, R = D.rules, AI = window.SS_AI;
  var NB = ' ';
  var doc = document, root = doc.documentElement;
  var view = doc.getElementById('view'), appEl = doc.getElementById('app'), sheetsRoot = doc.getElementById('sheets');
  var toastEl = doc.getElementById('toast'), smsEl = doc.getElementById('sms');
  var themeMeta = doc.querySelector('meta[name="theme-color"]');
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() { return !!(mqReduce && mqReduce.matches); }

  var FULL = '(min-width: 600px) 480px, 100vw';
  var HALF = '(min-width: 600px) 232px, 50vw';
  var ACCEPT_MS = 6000, CREDIT_MS = 10000, RESERVE_MS = 48 * 3600e3, DAY = 864e5;

  /* ================= Утилиты ================= */
  function $(s, c) { return (c || doc).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { return String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, NB); }
  function money(n) { return fmt(n) + NB + '₸'; }
  function plural(n, one, few, many) {
    n = Math.abs(Math.round(n)) % 100;
    var n1 = n % 10;
    if (n > 10 && n < 20) return many;
    if (n1 > 1 && n1 < 5) return few;
    if (n1 === 1) return one;
    return many;
  }
  function pts(n) { return fmt(n) + NB + plural(n, 'балл', 'балла', 'баллов'); }
  function things(n) { return n + NB + plural(n, 'вещь', 'вещи', 'вещей'); }
  function days(n) { return n + NB + plural(n, 'день', 'дня', 'дней'); }
  function kmFmt(km) { return String(km).replace('.', ',') + NB + 'км'; }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function code6() { return String(Math.floor(100000 + Math.random() * 900000)); }
  function pickupCode() {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = 'SS';
    for (var i = 0; i < 5; i++) s += abc.charAt(Math.floor(Math.random() * abc.length));
    return s;
  }
  function digits(s) { return String(s).replace(/\D/g, ''); }
  function prettyPhone(d) { d = String(d || ''); return '+7' + NB + d.slice(0, 3) + NB + d.slice(3, 6) + '-' + d.slice(6, 8) + '-' + d.slice(8, 10); }
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ts) { var d = new Date(ts); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  /** «сегодня», «вчера», «завтра» или «4 декабря»; с временем — «сегодня, 14:20». */
  function dayWord(ts, withTime) {
    var d = new Date(ts), now = new Date();
    var day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var diff = Math.floor((ts - day0) / DAY), w;
    if (diff === 0) w = 'сегодня';
    else if (diff === -1) w = 'вчера';
    else if (diff === 1) w = 'завтра';
    else w = d.getDate() + NB + MONTHS[d.getMonth()] + (d.getFullYear() !== now.getFullYear() ? ' ' + d.getFullYear() : '');
    return withTime ? w + ', ' + hm(ts) : w;
  }
  function dateLabel(ts, withTime) { return cap(dayWord(ts, withTime !== false)); }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function category(id) { return byId(D.categories, id); }
  function storeById(id) { return byId(D.stores, id) || D.stores[0]; }
  function dropById(id) { return byId(D.drops, id); }
  function shelfById(id) { return byId(D.shelf, id); }
  var ACC = { jeans: 'джинсы', outer: 'верхнюю одежду', knit: 'свитер', tees: 'футболку', shoes: 'обувь', bags: 'сумку' };

  /* Баллы: 1 балл = 1,5 ₸, покрывают до 40% цены. Та же формула, что на сайте. */
  function maxDisc(price) { return Math.round(price * R.maxShare); }
  function needPts(price) { return Math.ceil(maxDisc(price) / R.rate); }
  function withPts(price) { return price - maxDisc(price); }
  function ptsToMoney(p) { return Math.round(p * R.rate); }
  function applyPts(price, balance) {
    var use = Math.max(0, Math.min(balance, needPts(price)));
    var disc = Math.min(maxDisc(price), Math.round(use * R.rate));
    return { use: use, disc: disc, pay: price - disc };
  }

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* приватный режим */ } }
  };

  /* Время в Казахстане — UTC+5 */
  function kzMinutes() { var d = new Date(Date.now() + 5 * 3600e3); return d.getUTCHours() * 60 + d.getUTCMinutes(); }
  function toMin(s) { var p = s.split(':'); return +p[0] * 60 + +p[1]; }
  function openState(st) {
    var p = st.hours.split('–'), m = kzMinutes(), open = m >= toMin(p[0]) && m < toMin(p[1]);
    return { open: open, text: open ? 'Открыто до ' + p[1] : 'Закрыто · откроется в ' + p[0] };
  }
  function routeUrl(st) { return 'https://2gis.kz/aktobe/search/' + encodeURIComponent(st.name + ', ' + st.address); }

  /* ISO-неделя: лимит 5 вещей обнуляется в понедельник */
  function weekKey(t) {
    var d = new Date(t); d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
    var w1 = new Date(d.getFullYear(), 0, 4);
    return d.getFullYear() + '-W' + (1 + Math.round(((d - w1) / DAY - 3 + (w1.getDay() + 6) % 7) / 7));
  }

  /* ================= Состояние ================= */
  var KEY = 'stockswap.app.v2', USER_KEY = 'stockswap.user';
  try { localStorage.removeItem('stockswap.app.v1'); } catch (e) { /* noop */ }
  var S = loadState();

  function loadState() {
    var now = Date.now(), base = D.seed(now), s = store.get(KEY, null);
    if (!s || s.v !== 1 || typeof s.points !== 'number') s = base;
    Object.keys(base).forEach(function (k) { if (s[k] === undefined || s[k] === null && base[k] !== null) s[k] = base[k]; });
    D.drops.forEach(function (d) { if (!s.drops[d.id]) s.drops[d.id] = base.drops[d.id]; });
    var siteUser = store.get(USER_KEY, null);
    if (!s.user && siteUser && siteUser.phone) { s.user = siteUser; s.onboarded = true; }
    return s;
  }
  function save() {
    if (store.set(KEY, S)) return;
    S.items.forEach(function (it, i) { if (i > 5 && it.photo && it.photo.indexOf('data:') === 0) it.photo = null; });
    if (!store.set(KEY, S)) S.items.forEach(function (it) { if (it.photo && it.photo.indexOf('data:') === 0) it.photo = null; });
    store.set(KEY, S);
  }
  function notify(kind, title, text, href) {
    if (kind && S.notif[kind] === false) return;
    S.notifications.unshift({ id: uid('n'), title: title, text: text, at: Date.now(), read: false, href: href });
    if (S.notifications.length > 30) S.notifications.length = 30;
  }
  function addHistory(type, amount, title, note) {
    S.history.unshift({ id: uid('h'), type: type, amount: amount, title: title, note: note || '', at: Date.now() });
  }
  function credit(it) {
    if (it.status === 'credited') return;
    it.status = 'credited';
    it.creditedAt = Date.now();
    S.points += it.points;
    addHistory('credit', it.points, it.category + ' · ' + it.condition, storeById(it.store).name);
    notify('points', 'Баллы начислены', '+' + pts(it.points) + ' за ' + (ACC[it.cat] || 'вещь') + '. Баланс — ' + pts(S.points) + '.', '#/history');
    toast('+' + pts(it.points) + ' начислено', { icon: 'check' });
    haptic('success');
  }
  /** Продвигает время демо: статусы сданных вещей, неделя, окно дропов, брони на Полке. */
  function tickState() {
    var now = Date.now(), changed = false, wk = weekKey(now);
    if (S.weekly.key !== wk) { if (S.weekly.key !== null) S.weekly.count = 0; S.weekly.key = wk; changed = true; }
    if (now > S.dropsDeadline) { S.dropsDeadline = now + D.dropWindowMs; changed = true; }
    S.items.forEach(function (it) {
      if (it.status === 'pending' && now - it.at >= ACCEPT_MS) { it.status = 'accepted'; it.acceptedAt = it.at + ACCEPT_MS; changed = true; }
      if (it.status === 'accepted' && now - it.at >= CREDIT_MS) { credit(it); changed = true; }
    });
    S.reserved = S.reserved.filter(function (r) {
      if (r.until > now) return true;
      if (r.points) { S.points += r.points; addHistory('refund', r.points, 'Возврат: бронь истекла', r.name); }
      changed = true;
      return false;
    });
    if (changed) save();
    return changed;
  }
  function nearestStore() {
    var list = D.stores;
    return list.slice().sort(function (a, b) { return a.km - b.km; })[0];
  }
  function bookingFor(dropId) {
    for (var i = 0; i < S.bookings.length; i++) if (S.bookings[i].dropId === dropId) return S.bookings[i];
    return null;
  }
  function reservedFor(itemId) {
    for (var i = 0; i < S.reserved.length; i++) if (S.reserved[i].itemId === itemId) return S.reserved[i];
    return null;
  }
  function unreadCount() { return S.notifications.filter(function (n) { return !n.read; }).length; }

  /* ================= Разметка ================= */
  function ic(name, cls) { return '<svg class="ico' + (cls ? ' ' + cls : '') + '" aria-hidden="true" focusable="false"><use href="#i-' + name + '"/></svg>'; }
  function media(im, alt, o) {
    o = o || {};
    return '<span class="media' + (o.cls ? ' ' + o.cls : '') + '" data-alt="' + esc(alt) + '">' + (o.badge || '') +
      '<img src="' + im.s + '" srcset="' + im.s + ' 480w, ' + im.l + ' 1080w" sizes="' + (o.sizes || FULL) + '" alt="' + esc(alt) + '"' +
      (o.eager ? ' fetchpriority="high"' : ' loading="lazy"') + ' decoding="async"></span>';
  }
  function thumb(src, cls) {
    if (!src) return '<span class="media is-error thumb' + (cls ? ' ' + cls : '') + '" data-alt=""></span>';
    return '<span class="media thumb' + (cls ? ' ' + cls : '') + '"><img src="' + esc(src) + '" alt="" loading="lazy" decoding="async"></span>';
  }
  function topbar(title, o) {
    o = o || {};
    var left = o.noBack ? '<span></span>' :
      '<button type="button" class="icon-btn" data-back="' + esc(o.back || 'home') + '" aria-label="' + (o.close ? 'Закрыть' : 'Назад') + '">' + ic(o.close ? 'x' : 'chevron-left') + '</button>';
    var tag = o.h1 === false ? 'p' : 'h1';
    return '<header class="topbar' + (o.cls ? ' ' + o.cls : '') + '"><div class="topbar__side">' + left + '</div><' + tag + ' class="topbar__title">' + esc(title) + '</' + tag + '>' +
      '<div class="topbar__side topbar__side--r">' + (o.right || '') + '</div></header>';
  }
  function bar(v, label, cls) {
    v = Math.max(0, Math.min(1, v));
    return '<div class="bar bar--4' + (cls ? ' ' + cls : '') + '" role="progressbar" aria-label="' + esc(label) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(v * 100) + '"><span class="bar__fill" data-fill="' + v + '"></span></div>';
  }
  function kv(dt, dd, cls) { return '<div class="kv' + (cls ? ' ' + cls : '') + '"><dt>' + dt + '</dt><dd>' + dd + '</dd></div>'; }
  function empty(title, text, href, label) {
    return '<div class="empty"><h2 class="t-h2">' + title + '</h2><p class="body">' + text + '</p>' + (href ? '<a class="btn" href="' + href + '">' + label + '</a>' : '') + '</div>';
  }
  function rowLink(href, icon, title, sub, end) {
    return '<a class="row" href="' + href + '">' + (icon ? ic(icon) : '') + '<span class="row__main"><span class="row__title">' + title + '</span>' + (sub ? '<span class="row__sub">' + sub + '</span>' : '') + '</span><span class="row__end">' + (end || '') + ic('chevron-right') + '</span></a>';
  }
  function settleMedia(scope) {
    $$('.media img', scope).forEach(function (img) { if (img.complete && img.naturalWidth > 0) img.parentNode.classList.add('is-loaded'); });
  }
  function animateBars(scope) {
    var fills = $$('[data-fill]', scope);
    if (!fills.length) return;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { fills.forEach(function (f) { f.style.transform = 'scaleX(' + f.getAttribute('data-fill') + ')'; }); });
    });
  }
  function onImg(e) {
    var t = e.target;
    if (!t || t.tagName !== 'IMG') return;
    var p = t.parentNode;
    if (p && p.classList && p.classList.contains('media')) p.classList.add(e.type === 'load' ? 'is-loaded' : 'is-error');
  }
  doc.addEventListener('load', onImg, true);
  doc.addEventListener('error', onImg, true);

  /* ================= Отклик: тост, вибрация, тема ================= */
  var toastTimer = null;
  function toast(msg, o) {
    o = o || {};
    clearTimeout(toastTimer);
    toastEl.innerHTML = (o.icon ? ic(o.icon) : '') + '<span>' + esc(msg) + '</span>' +
      (o.action ? '<button type="button" class="textbtn textbtn--u" data-toast-act>' + esc(o.action.label) + '</button>' : '');
    toastEl.classList.toggle('is-low', appEl.classList.contains('no-tabbar') || sheetStack.length > 0);
    toastEl.classList.add('is-show');
    if (o.action) $('[data-toast-act]', toastEl).addEventListener('click', function () { hideToast(); o.action.run(); });
    toastTimer = setTimeout(hideToast, o.action ? 6000 : 3200);
  }
  function hideToast() { clearTimeout(toastTimer); toastEl.classList.remove('is-show'); }

  function haptic(kind) {
    try {
      if (navigator.vibrate && navigator.userActivation && navigator.userActivation.isActive) {
        navigator.vibrate(kind === 'success' ? [12, 60, 12] : kind === 'error' ? [30, 40, 30] : 10);
      }
    } catch (e) { /* вибрация недоступна */ }
  }
  function setDark(on) {
    root.classList.toggle('is-dark', on);
    appEl.classList.toggle('is-dark', on);
    if (themeMeta) themeMeta.setAttribute('content', on ? '#0A0A0A' : '#ffffff');
  }

  /* ================= Шторки ================= */
  var sheetStack = [], popAction = null;
  function openSheet(o) {
    var el = doc.createElement('div'), id = uid('sh');
    el.className = 'sheet' + (o.full ? ' sheet--full' : '');
    el.innerHTML = '<div class="sheet__backdrop" data-sheet-close></div>' +
      '<div class="sheet__panel" role="dialog" aria-modal="true" tabindex="-1" ' + (o.title ? 'aria-labelledby="' + id + '"' : 'aria-label="' + esc(o.label || '') + '"') + '>' +
      (o.full ? '' : '<div class="sheet__grip" aria-hidden="true"></div>') +
      (o.title ? '<div class="sheet__head"><h2 class="sheet__title" id="' + id + '">' + esc(o.title) + '</h2><button type="button" class="icon-btn" data-sheet-close aria-label="Закрыть">' + ic('x') + '</button></div>' : '') +
      '<div class="sheet__body' + (o.foot ? ' sheet__body--foot' : '') + '">' + o.html + '</div>' +
      (o.foot ? '<div class="sheet__foot' + (o.footOne ? ' sheet__foot--one' : '') + '">' + o.foot + '</div>' : '') +
      '</div>';
    sheetsRoot.appendChild(el);
    var st = history.state || {};
    var entry = { el: el, panel: $('.sheet__panel', el), o: o, trigger: doc.activeElement, idx: (st.idx || 0) + 1 };
    sheetStack.forEach(function (s) { s.el.inert = true; });
    sheetStack.push(entry);
    history.pushState({ ss: 1, idx: entry.idx, sheet: 1 }, '');
    appEl.inert = true;
    root.classList.add('is-locked');
    hideToast();
    settleMedia(el);
    void el.offsetWidth;
    el.classList.add('is-open');
    var f = $('[autofocus]', entry.panel);
    (f || entry.panel).focus({ preventScroll: true });
    if (o.onOpen) o.onOpen(entry.panel, entry);
    return entry;
  }
  function destroySheet(entry) {
    var i = sheetStack.indexOf(entry);
    if (i < 0) return;
    sheetStack.splice(i, 1);
    entry.el.classList.remove('is-open');
    entry.el.inert = true;
    setTimeout(function () { if (entry.el.parentNode) entry.el.parentNode.removeChild(entry.el); }, reduced() ? 0 : 460);
    if (entry.o.onClose) { try { entry.o.onClose(); } catch (e) { /* noop */ } }
    var top = sheetStack[sheetStack.length - 1];
    if (top) top.el.inert = false;
    else { appEl.inert = false; root.classList.remove('is-locked'); }
    var t = entry.trigger;
    if (t && t.isConnected && typeof t.focus === 'function' && !(top && !top.el.contains(t))) t.focus({ preventScroll: true });
  }
  /** Закрыть верхнюю шторку из интерфейса (кнопка, фон, Esc). */
  function closeSheet(then) {
    if (!sheetStack.length) { if (typeof then === 'function') then(); return; }
    destroySheet(sheetStack[sheetStack.length - 1]);
    popAction = typeof then === 'function' ? then : function () {};
    history.back();
  }
  function closeAllSheets(then) {
    var n = sheetStack.length;
    if (!n) { if (then) then(); return; }
    while (sheetStack.length) destroySheet(sheetStack[sheetStack.length - 1]);
    popAction = then || function () {};
    history.go(-n);
  }

  /* ================= Роутер ================= */
  var ROUTES = [
    { p: 'onboarding', v: vOnboarding, pub: true, bar: false },
    { p: 'login', v: vLogin, pub: true, bar: false },
    { p: 'home', v: vHome, tab: 'home', sk: true },
    { p: 'category/:id', v: vCategory, tab: 'home' },
    { p: 'scan', v: vScan, tab: 'scan', bar: false },
    { p: 'handover/:id', v: vHandover, tab: 'scan' },
    { p: 'drops', v: vDrops, tab: 'drops', sk: true },
    { p: 'drops/:seg', v: vDrops, tab: 'drops' },
    { p: 'book/:id', v: vBook, tab: 'drops', bar: false },
    { p: 'shelf', v: vShelf, tab: 'shelf', sk: true },
    { p: 'product/:id', v: vProduct, tab: 'shelf' },
    { p: 'profile', v: vProfile, tab: 'profile' },
    { p: 'history', v: vHistory, tab: 'profile' },
    { p: 'items', v: vItems, tab: 'profile' },
    { p: 'reserved', v: vReserved, tab: 'profile' },
    { p: 'stores', v: vStores, tab: 'profile' },
    { p: 'notifications', v: vNotifications, tab: 'home' },
    { p: 'settings', v: vSettings, tab: 'profile' },
    { p: 'support', v: vSupport, tab: 'profile' },
    { p: 'exchange', v: vExchange, tab: 'profile' }
  ];
  var cur = null, renderToken = 0, visited = {}, pendingRoute = null, hasRendered = false, lastIdx = 0;

  function parseHash() {
    var h = location.hash.replace(/^#\/?/, '');
    var qi = h.indexOf('?'), q = {}, path = qi >= 0 ? h.slice(0, qi) : h;
    if (qi >= 0) {
      h.slice(qi + 1).split('&').forEach(function (kv2) {
        if (!kv2) return;
        var p = kv2.split('=');
        try { q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); } catch (e) { /* битый параметр */ }
      });
    }
    path = path.replace(/\/+$/, '') || 'home';
    return { path: path, q: q, key: path + (qi >= 0 ? h.slice(qi) : '') };
  }
  function match(path) {
    var segs = path.split('/');
    for (var i = 0; i < ROUTES.length; i++) {
      var ps = ROUTES[i].p.split('/'), params = {}, ok = ps.length === segs.length;
      for (var j = 0; ok && j < ps.length; j++) {
        if (ps[j].charAt(0) === ':') { try { params[ps[j].slice(1)] = decodeURIComponent(segs[j]); } catch (e) { ok = false; } }
        else if (ps[j] !== segs[j]) ok = false;
      }
      if (ok) return { r: ROUTES[i], params: params };
    }
    return null;
  }
  function go(path, o) {
    o = o || {};
    path = String(path).replace(/^#?\/?/, '');
    if (sheetStack.length) { closeAllSheets(function () { go(path, o); }); return; }
    if (!o.replace && cur && cur.key === path) { window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' }); return; }
    var st = history.state || {};
    if (!o.replace) { try { history.replaceState(Object.assign({}, st, { scroll: window.scrollY }), ''); } catch (e) { /* noop */ } }
    history[o.replace ? 'replaceState' : 'pushState']({ ss: 1, idx: o.replace ? (st.idx || 0) : (st.idx || 0) + 1 }, '', '#/' + path);
    render({ force: o.replace });
  }
  function goBack(fallback) {
    if (sheetStack.length) { closeSheet(); return; }
    if (history.state && history.state.idx > 0) history.back();
    else go(fallback || 'home', { replace: true });
  }
  function refresh() { render({ force: true, keep: window.scrollY }); }

  function makeCtx() {
    var c = { timers: [], intervals: [], fns: [] };
    c.later = function (ms, f) { var t = setTimeout(f, ms); c.timers.push(t); return t; };
    c.every = function (ms, f) { var t = setInterval(f, ms); c.intervals.push(t); return t; };
    c.onLeave = function (f) { c.fns.push(f); };
    c.on = function (target, type, fn, opt) { target.addEventListener(type, fn, opt); c.fns.push(function () { target.removeEventListener(type, fn, opt); }); };
    return c;
  }
  function unmount() {
    if (!cur) return;
    var c = cur.ctx;
    c.timers.forEach(clearTimeout);
    c.intervals.forEach(clearInterval);
    c.fns.forEach(function (f) { try { f(); } catch (e) { /* noop */ } });
    cur = null;
  }

  function render(o) {
    o = o || {};
    tickState();
    var h = parseHash();
    if (!o.force && cur && cur.key === h.key) return;
    if (!history.state || !history.state.ss) history.replaceState({ ss: 1, idx: lastIdx + (hasRendered ? 1 : 0) }, '');
    lastIdx = history.state.idx || 0;
    var m = match(h.path);
    if (!m) { go('home', { replace: true }); return; }
    if (!m.r.pub && !S.onboarded) { pendingRoute = h.key; go('onboarding', { replace: true }); return; }
    if (!m.r.pub && !S.user) { pendingRoute = h.key; go('login', { replace: true }); return; }
    if (m.r.pub && S.user) { go('home', { replace: true }); return; }

    var navigated = !cur || cur.key !== h.key;
    if (navigated) while (sheetStack.length) destroySheet(sheetStack[sheetStack.length - 1]);
    if (navigated) hideSms();
    unmount();
    var token = ++renderToken, ctx = makeCtx(), res;
    res = m.r.v(m.params, h.q, ctx);
    if (res.redirect) { go(res.redirect, { replace: true }); return; }
    cur = { key: h.key, route: m.r, ctx: ctx, res: res };
    doc.title = (res.title ? res.title + ' — ' : '') + 'StockSwap Актобе';
    appEl.classList.toggle('no-tabbar', m.r.bar === false);
    setDark(!!res.dark);
    $$('#tabbar .tab').forEach(function (a) {
      if (a.getAttribute('data-tab') === m.r.tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var paint = function () {
      if (token !== renderToken) return;
      view.removeAttribute('aria-busy');
      view.innerHTML = res.html;
      view.className = 'view' + (res.cls ? ' ' + res.cls : '');
      if (o.keep == null && !reduced()) { void view.offsetWidth; view.classList.add(o.pop ? 'is-fade' : 'is-enter'); }
      settleMedia(view);
      if (res.mount) res.mount(view, ctx);
      animateBars(view);
      window.scrollTo(0, o.keep != null ? o.keep : (o.pop && o.scroll) || 0);
      onScroll();
      var ae = doc.activeElement;
      var mountFocused = ae && ae !== view && view.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
      if (hasRendered && o.keep == null && !mountFocused) {
        var h1 = $('h1', view);
        if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); } else view.focus({ preventScroll: true });
      }
      hasRendered = true;
    };
    if (m.r.sk && !visited[m.r.p] && o.keep == null) {
      visited[m.r.p] = true;
      view.className = 'view';
      view.setAttribute('aria-busy', 'true');
      view.innerHTML = skeleton(m.r.p);
      window.scrollTo(0, 0);
      ctx.later(reduced() ? 150 : 520, paint);
    } else {
      visited[m.r.p] = true;
      paint();
    }
  }

  function skeleton(name) {
    var cards = function (n) {
      var s = '';
      for (var i = 0; i < n; i++) s += '<div><span class="media"></span><span class="sk-line mt-8" style="width:80%"></span><span class="sk-line" style="width:45%"></span></div>';
      return s;
    };
    var vh = '<p class="vh">Загрузка…</p>';
    if (name === 'home') {
      return '<header class="topbar topbar--home"><span class="brand"><span class="wordmark">STOCKSWAP</span><span class="brand__city">Актобе</span></span></header>' + vh +
        '<div class="home-balance"><span class="home-balance__main"><span class="sk-line" style="width:30%"></span><span class="sk-line" style="width:60%;height:28px"></span></span></div>' +
        '<div class="stories">' + '<span class="sk" style="width:76px;height:76px;flex:none"></span>'.repeat(4) + '</div><span class="media media--43"></span>' +
        '<div class="banner__text"><span class="sk-line" style="width:40%"></span><span class="sk-line" style="width:90%;height:40px"></span></div>';
    }
    if (name === 'shelf') {
      return topbar('Полка −40%', { noBack: true, h1: false }) + vh +
        '<div class="shelf-intro"><span class="sk-line" style="width:90%"></span><span class="sk-line" style="width:70%"></span></div>' +
        '<div class="shelf-bar"><div class="chips">' + '<span class="sk" style="width:96px;height:44px;flex:none"></span>'.repeat(4) + '</div></div>' +
        '<div class="shelf-count"><span class="sk-line" style="width:30%"></span></div><div class="pgrid">' + cards(4) + '</div>';
    }
    return topbar('Дропы', { noBack: true, h1: false }) + vh +
      '<div class="lock"><span class="sk-line" style="width:30%"></span><span class="sk-line mt-16" style="width:90%;height:96px"></span><span class="sk-line mt-24" style="width:50%;height:96px"></span></div>';
  }

  /* ================= Глобальные обработчики ================= */
  doc.addEventListener('click', function (e) {
    if (e.defaultPrevented) return;
    var a = e.target.closest('a[href^="#/"]');
    if (a) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      haptic();
      go(a.getAttribute('href').slice(2), { replace: a.hasAttribute('data-replace') });
      return;
    }
    var b = e.target.closest('[data-back]');
    if (b) { e.preventDefault(); goBack(b.getAttribute('data-back')); return; }
    if (e.target.closest('[data-sheet-close]')) { closeSheet(); return; }
    var t = e.target.closest('[data-toggle]');
    if (t) {
      var p = doc.getElementById(t.getAttribute('aria-controls')), open = t.getAttribute('aria-expanded') !== 'true';
      t.setAttribute('aria-expanded', String(open));
      if (p) p.classList.toggle('is-open', open);
      return;
    }
    if (e.target.closest('[data-install]')) { openInstall(); }
  });
  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && sheetStack.length) { e.preventDefault(); closeSheet(); }
  });
  window.addEventListener('popstate', function (e) {
    if (popAction) { var f = popAction; popAction = null; f(); render(); return; }
    var idx = (e.state && e.state.idx) || 0;
    while (sheetStack.length && sheetStack[sheetStack.length - 1].idx > idx) destroySheet(sheetStack[sheetStack.length - 1]);
    render({ pop: true, scroll: e.state && e.state.scroll });
  });
  window.addEventListener('hashchange', function () { render(); });
  /* Вход на сайте в соседней вкладке — сразу входим и в приложении. */
  window.addEventListener('storage', function (e) {
    if (e.key !== USER_KEY || S.user || !e.newValue) return;
    try { var u = JSON.parse(e.newValue); if (u && u.phone) { S.user = u; S.onboarded = true; save(); render({ force: true }); } } catch (err) { /* noop */ }
  });
  function onScroll() { appEl.classList.toggle('is-scrolled', window.scrollY > 4); }
  window.addEventListener('scroll', onScroll, { passive: true });

  /** Радио и чекбоксы в стиле .opt / .size / .ex__offer: синхронизирует класс is-checked. */
  function bindOpts(scope, onChange, ctx) {
    var h = function (e) {
      var inp = e.target;
      if (!inp.matches || !inp.matches('input[type="radio"],input[type="checkbox"]')) return;
      $$('input[name="' + inp.name + '"]', scope).forEach(function (x) {
        var l = x.closest('.opt,.size,.ex__offer');
        if (l) l.classList.toggle('is-checked', x.checked);
      });
      if (onChange) onChange(inp);
    };
    if (ctx) ctx.on(scope, 'change', h); else scope.addEventListener('change', h);
  }

  /* ================= Онбординг ================= */
  function vOnboarding() {
    var sl = D.onboarding, alts = ['Джинсы, свитер и ботинки, разложенные на белом', 'Свитеры и кардиганы на вешалках', 'Девушка в серой рубашке оверсайз'];
    var html = '<div class="onb"><h1 class="vh">Как работает StockSwap</h1>' +
      '<div class="onb__head"><div class="onb__bars" aria-hidden="true">' + sl.map(function (s, i) { return '<span' + (i === 0 ? ' class="is-on"' : '') + '><i></i></span>'; }).join('') + '</div>' +
      '<button type="button" class="textbtn" data-onb-skip>Пропустить</button></div>' +
      '<div class="onb__track" tabindex="0" aria-label="Как работает StockSwap, ' + sl.length + ' шага">' +
      sl.map(function (s, i) {
        return '<section class="onb__slide" aria-label="Шаг ' + (i + 1) + ' из ' + sl.length + '">' + media(s.img, alts[i] || '', { eager: i === 0 }) +
          '<div class="onb__text"><p class="label muted">' + s.num + ' / 0' + sl.length + '</p><h2 class="t-display">' + esc(s.title) + '</h2><p class="body">' + esc(s.text) + '</p></div></section>';
      }).join('') + '</div>' +
      '<div class="onb__foot"><button type="button" class="btn btn--block" data-onb-next>Далее</button></div></div>';
    return {
      title: 'Добро пожаловать', html: html, cls: 'view--bare',
      mount: function (el, ctx) {
        var track = $('.onb__track', el), next = $('[data-onb-next]', el), idx = 0;
        function finish() { S.onboarded = true; save(); go('login', { replace: true }); }
        function sync() {
          idx = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
          $$('.onb__bars span', el).forEach(function (s, i) { s.classList.toggle('is-on', i <= idx); });
          next.textContent = idx >= sl.length - 1 ? 'Начать' : 'Далее';
        }
        ctx.on(track, 'scroll', sync, { passive: true });
        next.addEventListener('click', function () {
          if (idx >= sl.length - 1) { finish(); return; }
          track.scrollTo({ left: (idx + 1) * track.clientWidth, behavior: reduced() ? 'auto' : 'smooth' });
        });
        $('[data-onb-skip]', el).addEventListener('click', finish);
      }
    };
  }

  /* ================= Вход по номеру ================= */
  var smsTimer = null;
  function showSms(code, onUse) {
    smsEl.innerHTML = '<button type="button" class="sms__btn"><span class="sms__icon" aria-hidden="true">SS</span><span class="sms__text"><b>StockSwap</b> · сейчас<br>Код для входа: ' + code + '. Никому его не сообщайте.<span class="sms__hint">Нажмите, чтобы вставить код</span></span></button>';
    smsEl.classList.add('is-show');
    $('button', smsEl).addEventListener('click', function () { hideSms(); onUse(); });
    clearTimeout(smsTimer);
    smsTimer = setTimeout(hideSms, 9000);
  }
  function hideSms() { clearTimeout(smsTimer); smsEl.classList.remove('is-show'); }

  function vLogin() {
    var html = '<div class="auth"><div class="auth__head"><span class="brand"><span class="wordmark">STOCKSWAP</span><span class="brand__city">Актобе</span></span></div><div class="auth__body" id="authBody"></div></div>';
    return {
      title: 'Вход', html: html, cls: 'view--bare',
      mount: function (el, ctx) {
        var body = $('#authBody', el), phone = '', code = '', resendT = null;
        ctx.onLeave(function () { clearInterval(resendT); hideSms(); });
        function phoneStep() {
          body.innerHTML = '<p class="label muted">Вход</p><h1 class="t-display">Ваш номер</h1>' +
            '<p class="body muted">Пришлём SMS с кодом. Номер нужен, чтобы сохранить баллы и брони в магазинах Актобе.</p>' +
            '<form id="phoneForm" novalidate><label class="field" for="phone"><span class="label field__label">Телефон</span>' +
            '<span class="phone-input"><span aria-hidden="true">+7</span><input id="phone" class="input" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="(777) 123-45-67" aria-describedby="phoneErr" value="' + esc(phone ? fmtPhoneInput(phone) : '') + '"></span></label>' +
            '<p class="field__error" id="phoneErr" hidden></p>' +
            '<button class="btn btn--block mt-32" type="submit">Получить код</button></form>' +
            '<p class="small muted mt-16">Нажимая «Получить код», вы соглашаетесь с условиями сервиса и обработкой персональных данных.</p>';
          var input = $('#phone', body);
          input.addEventListener('input', function () { input.value = fmtPhoneInput(input.value); setErr(input, $('#phoneErr', body), ''); });
          $('#phoneForm', body).addEventListener('submit', function (e) {
            e.preventDefault();
            var d = normPhone(input.value);
            if (d.length !== 10) { setErr(input, $('#phoneErr', body), 'Введите 10 цифр номера'); input.focus(); return; }
            phone = d;
            codeStep();
          });
          if (hasRendered) input.focus({ preventScroll: true });
        }
        function codeStep() {
          body.innerHTML = '<p class="label muted">Код из SMS</p><h1 class="t-display">Введите код</h1>' +
            '<p class="body">Отправили на <b class="nowrap">' + prettyPhone(phone) + '</b></p>' +
            '<form id="codeForm" novalidate><label class="field" for="code"><span class="label field__label">4 цифры</span>' +
            '<input id="code" class="input input--line input--code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="4" aria-describedby="codeErr"></label>' +
            '<p class="field__error" id="codeErr" hidden></p>' +
            '<button class="btn btn--block mt-32" type="submit">Войти</button></form>' +
            '<div class="row-between mt-16"><button type="button" class="textbtn textbtn--u" id="resend" disabled>Отправить снова</button><button type="button" class="textbtn textbtn--u" id="changePhone">Изменить номер</button></div>' +
            '<div class="note mt-24">' + ic('info') + '<span>Демо: SMS не отправляется — код появится уведомлением вверху экрана.</span></div>';
          var input = $('#code', body), err = $('#codeErr', body);
          input.addEventListener('input', function () {
            input.value = digits(input.value).slice(0, 4);
            setErr(input, err, '');
            if (input.value.length === 4) verify();
          });
          $('#codeForm', body).addEventListener('submit', function (e) { e.preventDefault(); verify(); });
          $('#resend', body).addEventListener('click', send);
          $('#changePhone', body).addEventListener('click', function () { clearInterval(resendT); hideSms(); phoneStep(); });
          input.focus({ preventScroll: true });
          send();
        }
        function send() {
          code = String(Math.floor(1000 + Math.random() * 9000));
          var btn = $('#resend', body), left = 30;
          btn.disabled = true;
          btn.textContent = 'Отправить снова · 0:30';
          clearInterval(resendT);
          resendT = setInterval(function () {
            left--;
            if (!btn.isConnected) { clearInterval(resendT); return; }
            if (left <= 0) { clearInterval(resendT); btn.disabled = false; btn.textContent = 'Отправить снова'; return; }
            btn.textContent = 'Отправить снова · 0:' + pad2(left);
          }, 1000);
          ctx.later(reduced() ? 100 : 900, function () {
            showSms(code, function () { var i = $('#code', body); if (i) { i.value = code; verify(); } });
          });
        }
        function verify() {
          var input = $('#code', body), err = $('#codeErr', body), v = digits(input.value);
          if (v.length !== 4) { setErr(input, err, 'Введите 4 цифры из SMS'); input.focus(); return; }
          if (v !== code) { setErr(input, err, 'Неверный код. Проверьте SMS'); haptic('error'); input.select(); return; }
          clearInterval(resendT);
          hideSms();
          S.user = { phone: phone, at: Date.now() };
          S.onboarded = true;
          save();
          store.set(USER_KEY, S.user);
          haptic('success');
          var target = pendingRoute && pendingRoute.indexOf('login') !== 0 && pendingRoute.indexOf('onboarding') !== 0 ? pendingRoute : 'home';
          pendingRoute = null;
          go(target, { replace: true });
          toast('Вы вошли · ' + prettyPhone(phone), { icon: 'check' });
        }
        phoneStep();
      }
    };
  }
  function normPhone(v) {
    var d = digits(v);
    if (d.length > 10 && (d.charAt(0) === '7' || d.charAt(0) === '8')) d = d.slice(1);
    return d.slice(0, 10);
  }
  function fmtPhoneInput(v) {
    var d = normPhone(v), out = '';
    if (d.length) out = '(' + d.slice(0, 3);
    if (d.length >= 3) out += ') ';
    if (d.length > 3) out += d.slice(3, 6);
    if (d.length > 6) out += '-' + d.slice(6, 8);
    if (d.length > 8) out += '-' + d.slice(8, 10);
    return out;
  }
  function setErr(input, errEl, msg) {
    if (msg) { input.setAttribute('aria-invalid', 'true'); errEl.textContent = msg; errEl.hidden = false; }
    else { input.removeAttribute('aria-invalid'); errEl.textContent = ''; errEl.hidden = true; }
  }

  /* ================= Главная ================= */
  function vHome() {
    var unread = unreadCount(), near = nearestStore(), os = openState(near);
    var wk = Math.min(S.weekly.count, R.weeklyLimit), il = R.illiquid, prog = (il.start - il.now) / (il.start - il.goal);
    var maxPts = Math.max.apply(null, D.categories.map(function (c) { return c.max; }));
    var segs = '';
    for (var i = 0; i < R.weeklyLimit; i++) segs += '<span' + (i < wk ? ' class="is-on"' : '') + '></span>';
    var html =
      '<header class="topbar topbar--home"><span class="brand"><span class="wordmark">STOCKSWAP</span><span class="brand__city">Актобе</span></span><div class="topbar__side topbar__side--r">' +
        '<a class="icon-btn" href="#/notifications" aria-label="' + (unread ? 'Уведомления, непрочитанных: ' + unread : 'Уведомления') + '">' + ic('bell') + (unread ? '<span class="icon-btn__dot"></span>' : '') + '</a></div></header>' +
      '<h1 class="vh">Главная</h1>' +
      '<a class="home-balance pressable" href="#/history"><span class="home-balance__main"><span class="label muted">Баланс</span>' +
        '<span class="home-balance__val">' + pts(S.points) + '</span>' +
        '<span class="small muted d-block mt-4">= ' + money(ptsToMoney(S.points)) + ' скидки на Полке −40%</span></span>' + ic('chevron-right') + '</a>' +
      '<section aria-label="Истории"><ul class="stories">' + D.stories.map(function (st) {
        return '<li><button type="button" class="story-btn' + (S.storiesSeen[st.id] ? ' is-seen' : '') + '" data-story="' + st.id + '">' +
          '<span class="story-btn__ring"><span class="media media--11 story-btn__img"><img src="' + st.cover.s + '" alt="" decoding="async"></span></span>' +
          '<span class="story-btn__label">' + esc(st.label) + '</span></button></li>';
      }).join('') + '</ul></section>' +
      '<section class="banner">' + media(D.img('banner'), 'Девушка в светлом трикотажном топе и джинсах', { cls: 'media--43 banner__img', eager: true }) +
        '<div class="banner__text"><p class="label muted">Баллы за вещи</p><h2 class="t-display">Сдай старое — получи баллы</h2>' +
        '<p class="body muted">Сфотографируй вещь — AI оценит её за пару секунд. До ' + pts(maxPts) + ' за вещь.</p>' +
        '<a class="btn btn--block mt-24" href="#/scan">' + ic('camera') + 'Сканировать вещь</a></div></section>' +
      '<section class="sec"><div class="block"><div class="row-between"><h2 class="label">Лимит недели</h2><span class="label muted">' + wk + ' / ' + R.weeklyLimit + '</span></div>' +
        '<p class="t-h3 mt-12">Сдано ' + wk + ' из ' + R.weeklyLimit + ' вещей на этой неделе</p>' +
        '<div class="segs mt-16" role="img" aria-label="Сдано ' + wk + ' из ' + R.weeklyLimit + '">' + segs + '</div>' +
        '<p class="small muted mt-8">' + (wk >= R.weeklyLimit ? 'Лимит исчерпан — новые вещи можно сдать с понедельника.' : 'Можно сдать ещё ' + things(R.weeklyLimit - wk) + ' · лимит обновится в понедельник.') + '</p></div></section>' +
      '<section class="sec"><div class="sec__head"><h2 class="t-h2">Что принимаем</h2><span class="small muted">баллы за вещь</span></div><div class="tiles">' +
        D.categories.map(function (c) {
          return '<a class="tile pressable" href="#/category/' + c.id + '">' + media(c.img, '', { sizes: HALF }) +
            '<span class="pname d-block">' + esc(c.name) + '</span><span class="tile__range d-block">' + fmt(c.min) + '–' + fmt(c.max) + ' ' + plural(c.max, 'балл', 'балла', 'баллов') + '</span></a>';
        }).join('') + '</div>' +
        '<button type="button" class="disclosure mt-32" aria-expanded="false" aria-controls="noList" data-toggle>Не принимаем' + ic('chevron-down') + '</button>' +
        '<div class="collapse" id="noList"><div><ul class="checklist">' + D.notAccepted.map(function (n) { return '<li>' + ic('x') + esc(n) + '</li>'; }).join('') + '</ul></div></div></section>' +
      '<section class="sec"><div class="block"><div class="row-between"><h2 class="label">Неликвид сети</h2><a class="textbtn textbtn--u" href="#/drops">О дропах</a></div>' +
        '<p class="big-num mt-8"><span class="vh">Сейчас ' + il.now + '%, цель ' + il.goal + '%</span><span aria-hidden="true">' + il.now + '%</span>' + ic('arrow-right') + '<span class="goal" aria-hidden="true">' + il.goal + '%</span></p>' +
        bar(prog, 'Путь от ' + il.start + '% к ' + il.goal + '%', 'mt-16') +
        '<div class="legend small muted"><span>Старт · ' + il.start + '%</span><span>Цель · ' + il.goal + '%</span></div>' +
        '<p class="body mt-16">Когда неликвид сети упадёт до ' + il.goal + '%, дропы откроются для всех. Каждая сданная вещь приближает запуск.</p></div></section>' +
      '<section class="sec"><div class="block"><div class="row-between"><h2 class="label">Ближайший бокс</h2><span class="small muted">' + kmFmt(near.km) + '</span></div>' +
        '<p class="t-h3 mt-12">' + esc(near.name) + '</p><p class="body mt-4">' + esc(near.address) + ', ' + esc(near.city) + '</p>' +
        '<p class="small muted mt-4">' + esc(near.spot) + ' · ' + os.text + '</p>' +
        '<div class="btn-row mt-16"><a class="btn" href="' + routeUrl(near) + '" target="_blank" rel="noopener">' + ic('route') + 'Маршрут</a><a class="btn btn--outline" href="#/stores">Все магазины</a></div></div></section>';
    return {
      title: 'Главная', html: html, live: true,
      mount: function (el) {
        $$('[data-story]', el).forEach(function (b) { b.addEventListener('click', function () { openStory(b.getAttribute('data-story')); }); });
      }
    };
  }

  /* ================= Истории ================= */
  function openStory(id) {
    var si = -1;
    D.stories.forEach(function (s, i) { if (s.id === id) si = i; });
    if (si < 0) return;
    var slide = 0, elapsed = 0, last = 0, paused = false, downAt = 0, DUR = 5000, timer = null;
    var sh = openSheet({
      full: true, label: 'Истории', html: '<div class="story"></div>',
      onClose: function () {
        clearInterval(timer);
        $$('[data-story]', view).forEach(function (b) { b.classList.toggle('is-seen', !!S.storiesSeen[b.getAttribute('data-story')]); });
      }
    });
    var box = $('.story', sh.panel);
    function paint() {
      var st = D.stories[si], sl = st.slides[slide];
      S.storiesSeen[st.id] = true;
      save();
      box.innerHTML = '<div class="story__head"><div class="story__bars" aria-hidden="true">' +
        st.slides.map(function (x, i) { return '<span' + (i < slide ? ' class="is-done"' : '') + '><i></i></span>'; }).join('') + '</div>' +
        '<div class="story__row"><p class="label">' + esc(st.label) + ' <span class="muted">' + (slide + 1) + ' / ' + st.slides.length + '</span></p>' +
        '<button type="button" class="icon-btn" data-sheet-close aria-label="Закрыть истории">' + ic('x') + '</button></div></div>' +
        '<div class="story__stage">' + media(sl.img, '', { eager: true }) +
        '<button type="button" class="story__tap story__tap--prev" data-prev aria-label="Предыдущая история"></button>' +
        '<button type="button" class="story__tap story__tap--next" data-next aria-label="Следующая история"></button></div>' +
        '<div class="story__text" aria-live="polite"><p class="label muted">' + esc(sl.kicker) + '</p><h2 class="t-h1">' + esc(sl.title) + '</h2><p class="body">' + esc(sl.text) + '</p>' +
        (sl.cta ? '<a class="btn btn--block" href="' + sl.cta.href + '">' + esc(sl.cta.label) + '</a>' : '') + '</div>';
      settleMedia(box);
      elapsed = 0;
      last = performance.now();
    }
    function next() {
      var st = D.stories[si];
      if (slide < st.slides.length - 1) slide++;
      else if (si < D.stories.length - 1) { si++; slide = 0; }
      else { clearInterval(timer); closeSheet(); return; }
      paint();
    }
    function prev() {
      if (slide > 0) slide--;
      else if (si > 0) { si--; slide = D.stories[si].slides.length - 1; }
      paint();
    }
    box.addEventListener('pointerdown', function (e) { if (e.target.closest('.story__stage')) { paused = true; downAt = performance.now(); } });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { box.addEventListener(t, function () { paused = false; }); });
    box.addEventListener('click', function (e) {
      var held = downAt && performance.now() - downAt > 350;
      downAt = 0;
      if (e.target.closest('[data-next]')) { if (!held) next(); }
      else if (e.target.closest('[data-prev]')) { if (!held) prev(); }
    });
    sh.panel.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    });
    paint();
    timer = setInterval(function () {
      var now = performance.now();
      if (!paused && !doc.hidden) elapsed += now - last;
      last = now;
      var fill = $('.story__bars span:nth-child(' + (slide + 1) + ') i', box);
      if (fill) fill.style.transform = 'scaleX(' + Math.min(1, elapsed / DUR) + ')';
      if (elapsed >= DUR) next();
    }, 50);
  }

  /* ================= Категория ================= */
  var CONDS = [
    { id: 'excellent', name: 'Отличное', text: 'Как новая: без следов носки' },
    { id: 'good', name: 'Хорошее', text: 'Лёгкие следы носки, без дефектов' },
    { id: 'fair', name: 'Среднее', text: 'Заметная носка, но без пятен и дыр' }
  ];
  function vCategory(p) {
    var c = category(p.id);
    if (!c) return { redirect: 'home' };
    var html = topbar(c.name, { back: 'home' }) + media(c.img, '', { cls: 'media--45', eager: true }) +
      '<div class="pp"><p class="label muted">Баллы за вещь</p><p class="big-num mt-8">' + fmt(c.min) + '–' + fmt(c.max) + '</p>' +
      '<p class="small muted mt-8">= ' + money(ptsToMoney(c.min)) + '–' + money(ptsToMoney(c.max)) + ' скидки на Полке −40%</p>' +
      '<h2 class="label mt-32">Примеры оценки</h2><ul class="list mt-8">' + CONDS.map(function (cd) {
        return '<li class="row"><span class="row__main"><span class="row__title">' + cd.name + '</span><span class="row__sub">' + cd.text + '</span></span><span class="row__end row__end--black">' + pts(AI.pointsFor(c, cd.id)) + '</span></li>';
      }).join('') + '</ul>' +
      '<h2 class="label mt-32">Принимаем</h2><ul class="checklist mt-8">' + c.accept.map(function (a) { return '<li>' + ic('check') + esc(a) + '</li>'; }).join('') + '</ul>' +
      '<h2 class="label mt-32">Не принимаем</h2><ul class="checklist mt-8">' + c.reject.map(function (a) { return '<li>' + ic('x') + esc(a) + '</li>'; }).join('') + '</ul>' +
      '<a class="btn btn--block mt-32" href="#/scan?cat=' + c.id + '">' + ic('camera') + 'Сканировать: ' + esc(c.single.toLowerCase()) + '</a>' +
      '<p class="small muted mt-12 center">Лимит — ' + things(R.weeklyLimit) + ' в неделю</p></div>';
    return { title: c.name, html: html };
  }

  /* ================= Сканер ================= */
  function vScan(p, q) {
    var hint = q.cat && category(q.cat) ? q.cat : null;
    return { title: 'Сканер', dark: true, html: '', mount: function (el, ctx) { scanner(el, ctx, hint); } };
  }
  function scanner(el, ctx, hint) {
    var stream = null, track = null, torchOn = false, dead = false, camReq = 0, state = '', photo = null, small = null, res = null;
    function stopCamera() {
      camReq++;
      if (stream) stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { /* noop */ } });
      stream = null; track = null; torchOn = false;
    }
    ctx.onLeave(function () { dead = true; stopCamera(); });
    ctx.on(doc, 'visibilitychange', function () {
      if (doc.hidden) { if (state === 'camera') stopCamera(); }
      else if (state === 'camera' && !stream) startCamera();
    });
    ctx.on(el, 'click', function (e) {
      var t = e.target.closest('button');
      if (!t || !el.contains(t)) return;
      if (t.hasAttribute('data-shutter')) capture();
      else if (t.hasAttribute('data-gallery')) pickFile();
      else if (t.hasAttribute('data-flash')) toggleTorch(t);
      else if (t.hasAttribute('data-demo')) demoSheet();
      else if (t.hasAttribute('data-retry') || t.hasAttribute('data-retake')) cameraUI();
      else if (t.hasAttribute('data-submit')) chooseStore();
      else if (t.hasAttribute('data-change-type')) typeSheet();
      else if (t.hasAttribute('data-type')) setType(t.getAttribute('data-type'));
    });
    ctx.on(el, 'change', function (e) { if (e.target.matches('[data-file]')) onFile(e.target); });
    bindOpts(el, function (inp) {
      if (inp.name !== 'cond' || !res || !res.accepted) return;
      res = AI.withType(res, res.typeId, inp.value);
      paintPoints();
    }, ctx);
    if (AI.warmup) AI.warmup();

    function shell(inner, cls) {
      setDark(true);
      el.innerHTML = '<div class="scan' + (cls ? ' ' + cls : '') + '">' + inner + '</div>';
    }
    function top(title) {
      return '<div class="scan__top"><button type="button" class="icon-btn" data-back="home" aria-label="Закрыть сканер">' + ic('x') + '</button><h1 class="scan__title">' + title + '</h1><span></span></div>';
    }
    var fileInput = '<input type="file" accept="image/*" hidden data-file>';
    var frame = '<div class="scan__frame" aria-hidden="true"><i></i><i></i><i></i><i></i><span class="scan__line"></span></div>';

    function cameraUI() {
      state = 'camera';
      res = null;
      shell('<video playsinline muted autoplay aria-hidden="true"></video>' + top('Сканер') +
        '<div class="scan__stage">' + frame + '<p class="scan__hint">Положите вещь на ровную поверхность</p></div>' +
        '<div class="scan__bottom"><div class="scan__controls">' +
          '<button type="button" class="scan__side" data-gallery><span class="icon-btn">' + ic('image') + '</span>Галерея</button>' +
          '<button type="button" class="shutter" data-shutter aria-label="Сделать снимок" disabled><span></span></button>' +
          '<button type="button" class="scan__side" data-flash aria-pressed="false" aria-disabled="true"><span class="icon-btn">' + ic('zap-off') + '</span>Вспышка</button>' +
        '</div><button type="button" class="scan__demo" data-demo>Нет вещи под рукой? Демо-фото</button></div>' +
        fileInput + '<div class="flash-cover"></div>');
      startCamera();
    }
    function startCamera() {
      var md = navigator.mediaDevices;
      if (!md || !md.getUserMedia) { deniedUI(window.isSecureContext === false ? 'insecure' : 'nocam'); return; }
      var my = ++camReq;
      md.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } }).then(function (s) {
        if (dead || my !== camReq || state !== 'camera') { s.getTracks().forEach(function (t) { t.stop(); }); return; }
        stream = s;
        track = s.getVideoTracks()[0] || null;
        var v = $('video', el);
        if (!v) return;
        v.srcObject = s;
        var ready = function () { var sb = $('[data-shutter]', el); if (sb) sb.disabled = false; };
        if (v.readyState >= 2) ready(); else v.addEventListener('loadeddata', ready, { once: true });
        var pr = v.play();
        if (pr && pr.catch) pr.catch(function () { /* автоплей заблокирован — кадр всё равно доступен */ });
        var caps = {};
        try { caps = track && track.getCapabilities ? track.getCapabilities() : {}; } catch (e) { caps = {}; }
        var fb = $('[data-flash]', el);
        if (fb && caps.torch) fb.setAttribute('aria-disabled', 'false');
      }).catch(function (err) {
        if (dead || my !== camReq || state !== 'camera') return;
        deniedUI(err && (err.name === 'NotAllowedError' || err.name === 'SecurityError') ? 'denied' : 'nocam');
      });
    }
    function deniedUI(kind) {
      state = 'denied';
      var t = {
        denied: ['Нет доступа к камере', 'Разрешите доступ к камере в настройках браузера — или выберите фото из галереи.'],
        insecure: ['Камера недоступна', 'Камера работает только по защищённому соединению (HTTPS). Выберите фото из галереи.'],
        nocam: ['Камера недоступна', 'Не получилось включить камеру на этом устройстве. Выберите фото из галереи.']
      }[kind];
      shell(top('Сканер') + '<div class="scan__denied"><span class="scan__mark">' + ic('camera-off') + '</span><h2 class="t-h1">' + t[0] + '</h2><p class="body">' + t[1] + '</p>' +
        '<div class="btn-stack"><button type="button" class="btn btn--white btn--block" data-gallery>' + ic('image') + 'Выбрать из галереи</button>' +
        (kind === 'insecure' ? '' : '<button type="button" class="btn btn--ghost btn--block" data-retry>' + ic('refresh') + 'Попробовать снова</button>') +
        '<button type="button" class="scan__demo" data-demo>Нет вещи под рукой? Демо-фото</button></div></div>' + fileInput);
    }
    function toggleTorch(btn) {
      if (btn.getAttribute('aria-disabled') === 'true' || !track) { toast('Вспышка недоступна на этом устройстве'); return; }
      var want = !torchOn;
      track.applyConstraints({ advanced: [{ torch: want }] }).then(function () {
        torchOn = want;
        btn.setAttribute('aria-pressed', String(torchOn));
        $('.icon-btn', btn).innerHTML = ic(torchOn ? 'zap' : 'zap-off');
      }).catch(function () { toast('Не получилось включить вспышку'); });
    }
    function crop(src, sw, sh, outW) {
      var r = 3 / 4, w = sw, h = sh;
      if (w / h > r) w = h * r; else h = w / r;
      var c = doc.createElement('canvas');
      c.width = outW;
      c.height = Math.round(outW / r);
      var g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(src, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', outW > 400 ? 0.85 : 0.72);
    }
    function capture() {
      var v = $('video', el);
      if (!v || !v.videoWidth) return;
      var a = crop(v, v.videoWidth, v.videoHeight, 900), b = crop(v, v.videoWidth, v.videoHeight, 240);
      var fc = $('.flash-cover', el);
      if (fc) { fc.classList.remove('is-on'); void fc.offsetWidth; fc.classList.add('is-on'); }
      haptic();
      stopCamera();
      ctx.later(reduced() ? 0 : 180, function () { analyze(a, b, {}); });
    }
    function pickFile() { var f = $('[data-file]', el); if (f) { f.value = ''; f.click(); } }
    function fromImage(src, opts, onFail) {
      var im = new Image();
      im.onload = function () {
        if (dead) return;
        var a = crop(im, im.naturalWidth, im.naturalHeight, 900), b = crop(im, im.naturalWidth, im.naturalHeight, 240);
        stopCamera();
        analyze(a, b, opts);
      };
      im.onerror = onFail;
      im.src = src;
    }
    function onFile(input) {
      var file = input.files && input.files[0];
      if (!file) return;
      if (file.type && !/^image\//.test(file.type)) { toast('Выберите фото — JPG или PNG'); return; }
      var url = URL.createObjectURL(file);
      fromImage(url, {}, function () { toast('Не получилось открыть фото. Выберите JPG или PNG'); });
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    }
    function demoSheet() {
      var c = (hint && category(hint)) || D.categories[Math.floor(Math.random() * D.categories.length)];
      openSheet({
        title: 'Демо-фото',
        html: '<p class="body muted">Выберите сценарий — приложение оценит пример фото так же, как настоящее.</p>' +
          '<div class="btn-stack mt-24"><button type="button" class="btn btn--block" data-demo-ok>Вещь в хорошем состоянии</button>' +
          '<button type="button" class="btn btn--outline btn--block" data-demo-bad>Вещь с дефектом</button></div>',
        onOpen: function (panel) {
          panel.addEventListener('click', function (e) {
            var ok = e.target.closest('[data-demo-ok]'), bad = e.target.closest('[data-demo-bad]');
            if (!ok && !bad) return;
            closeSheet(function () {
              fromImage((c.demo || c.img).l, { hint: c.id, forceReject: !!bad }, function () { toast('Не получилось загрузить демо-фото'); });
            });
          });
        }
      });
    }
    function analyze(full, thumbUrl, opts) {
      photo = full;
      small = thumbUrl;
      state = 'scanning';
      shell('<img class="scan__still" src="' + full + '" alt="">' + top('Анализ') +
        '<div class="scan__stage">' + frame + '<div class="scan__status" role="status"><p class="t-h3">Оцениваем вещь</p>' +
        '<p class="scan__steps" aria-hidden="true"><span class="is-on">Фото</span><span>Тип вещи</span><span>Баллы</span></p></div></div>' +
        '<div class="scan__bottom"><div class="scan__controls"><span></span><button type="button" class="shutter" disabled aria-label="Идёт анализ"><span></span></button><span></span></div><p class="scan__demo" aria-hidden="true"></p></div>', 'is-scanning');
      var steps = $$('.scan__steps span', el);
      ctx.later(400, function () { if (steps[1]) steps[1].classList.add('is-on'); });
      ctx.later(800, function () { if (steps[2]) steps[2].classList.add('is-on'); });
      window.analyzeItem(full, { hint: opts.hint || hint, forceReject: !!opts.forceReject }).then(function (r) {
        if (dead) return;
        res = r;
        haptic(r.accepted ? 'success' : 'error');
        if (r.accepted) resultUI(); else rejectUI();
      }, function () {
        if (dead) return;
        toast('Не получилось оценить фото. Проверьте интернет и попробуйте ещё раз');
        cameraUI();
      });
    }
    function focusTop() { var h = $('h1', el); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } window.scrollTo(0, 0); }
    function pointsHtml(r) { return '<span>' + fmt(r.points) + '</span><small>' + plural(r.points, 'балл', 'балла', 'баллов') + '</small>'; }
    function moneyHtml(r) { return 'на Полке −40% = ' + money(ptsToMoney(r.points)) + ' скидки <span class="badge badge--accent">×1,5</span>'; }
    function paintPoints() {
      var p = $('[data-points]', el), m = $('[data-money]', el);
      if (p) p.innerHTML = pointsHtml(res);
      if (m) m.innerHTML = moneyHtml(res);
    }
    /* Покупатель поправил тип вещи — в том числе после отказа «не похоже на одежду». */
    function setType(typeId) {
      if (!AI.types[typeId] || !AI.types[typeId].cat) return;
      var base = res && res.accepted ? res : { accepted: true, brand: '', conditionId: 'good', confidence: 0, alternatives: [], manual: true };
      res = AI.withType(base, typeId);
      haptic();
      resultUI();
    }
    function typeSheet() {
      var cur = res && res.accepted ? res.typeId : null, byCat = AI.typesByCategory();
      var html = '<p class="body muted">От типа вещи зависят баллы. Кассир проверит его при приёме.</p>' + D.categories.map(function (c) {
        return '<fieldset class="mt-16"><legend class="label muted">' + esc(c.name) + ' · ' + fmt(c.min) + '–' + fmt(c.max) + '</legend>' + (byCat[c.id] || []).map(function (t) {
          var on = t.typeId === cur;
          return '<label class="opt' + (on ? ' is-checked' : '') + '"><span class="row__title">' + esc(t.type) + '</span>' +
            '<input type="radio" class="vh" name="type" value="' + t.typeId + '"' + (on ? ' checked' : '') + '><span class="opt__box">' + ic('check') + '</span></label>';
        }).join('') + '</fieldset>';
      }).join('');
      openSheet({
        title: 'Что за вещь?', html: html, footOne: true,
        foot: '<button type="button" class="btn btn--block" data-pick>Готово</button>',
        onOpen: function (panel) {
          bindOpts(panel);
          $('[data-pick]', panel).addEventListener('click', function () {
            var c = $('input[name="type"]:checked', panel);
            closeSheet(function () { if (c && !dead) setType(c.value); });
          });
        }
      });
    }
    function resultUI() {
      state = 'result';
      setDark(false);
      var r = res, wk = S.weekly.count, full = wk >= R.weeklyLimit, ask = r.unsure && !r.corrected && !r.manual;
      el.innerHTML = topbar('Оценка', { back: 'home', close: true }) +
        '<div class="result-photo"><span class="media media--45 media--still"><img src="' + photo + '" alt="Ваше фото: ' + esc(r.type.toLowerCase()) + '"></span>' +
        (r.manual || r.corrected ? '<span class="badge badge--black badge-abs">Выбрано вручную</span>'
          : '<span class="badge badge--black badge-abs">' + ic('sparkles', 'ico--s') + 'AI · ' + r.confidence + '%</span>') + '</div>' +
        '<div class="pp"><p class="label muted">Оценка</p>' +
        '<p class="points mt-8" data-points>' + pointsHtml(r) + '</p>' +
        '<p class="body mt-12" data-money>' + moneyHtml(r) + '</p>' +
        (ask ? '<div class="note mt-24">' + ic('info') + '<span>' + (r.confidence < 35 ? 'Не смогли точно определить вещь. Выберите тип — от него зависят баллы.'
          : 'Не уверены, что это ' + esc(r.type.toLowerCase()) + '. Проверьте тип вещи — от него зависят баллы.') + '</span></div>' +
          (r.alternatives.length ? '<div class="chips chips--wrap mt-12" role="group" aria-label="Другие варианты">' + r.alternatives.map(function (a) {
            return '<button type="button" class="chip" data-type="' + a.typeId + '">' + esc(a.type) + '</button>';
          }).join('') + '</div>' : '') : '') +
        '<dl class="list mt-24">' + kv('Вещь', esc(r.type) + '<button type="button" class="textbtn textbtn--u" data-change-type>Изменить</button>') + kv('Категория', esc(r.group)) + '</dl>' +
        '<fieldset class="mt-24"><legend class="label muted">Состояние — отметьте сами</legend>' + CONDS.map(function (cd) {
          var on = cd.id === r.conditionId;
          return '<label class="opt' + (on ? ' is-checked' : '') + '"><span><span class="row__title">' + cd.name + '</span><span class="row__sub">' + cd.text + '</span></span>' +
            '<input type="radio" class="vh" name="cond" value="' + cd.id + '"' + (on ? ' checked' : '') + '><span class="opt__box">' + ic('check') + '</span></label>';
        }).join('') + '</fieldset>' +
        (full ? '<div class="note mt-24">' + ic('info') + '<span>Лимит — ' + things(R.weeklyLimit) + ' в неделю — исчерпан. Сдать эту вещь можно с понедельника.</span></div>'
              : '<p class="small muted mt-16">Это будет ' + (wk + 1) + '-я вещь из ' + R.weeklyLimit + ' на этой неделе. Тип и состояние проверит кассир при приёме — баллы могут измениться.</p>') +
        '<div class="btn-stack mt-24"><button type="button" class="btn btn--block" data-submit' + (full ? ' disabled' : '') + '>Сдать в магазин</button>' +
        '<button type="button" class="btn btn--outline btn--block" data-retake>' + ic('refresh') + 'Переснять</button></div></div>';
      focusTop();
    }
    function rejectUI() {
      state = 'reject';
      setDark(false);
      var r = res, k = r.kind;
      var label = { photo: 'Фото не подходит', notclothing: 'Не распознали вещь' }[k] || ('Не принимаем · ' + r.category);
      var other = k === 'notclothing' || k === 'hat' || k === 'underwear';
      el.innerHTML = topbar('Оценка', { back: 'home', close: true }) +
        '<div class="pp"><span class="mark">' + ic('x') + '</span><p class="label muted mt-24">' + esc(label) + '</p>' +
        '<h2 class="t-h1 mt-8">' + esc(r.reason) + '</h2><p class="body mt-12">' + esc(r.advice) + '</p></div>' +
        '<div class="result-photo mt-24"><span class="media media--45 media--still"><img src="' + photo + '" alt="Ваше фото вещи"></span></div>' +
        '<div class="pp"><div class="btn-stack"><button type="button" class="btn btn--block" data-retake>' + ic('refresh') + 'Переснять</button>' +
        (other ? '<button type="button" class="btn btn--outline btn--block" data-change-type>Это другая вещь — выбрать</button>' : '') +
        (r.categoryId ? '<a class="btn btn--outline btn--block" href="#/category/' + r.categoryId + '">Требования к вещам</a>'
          : k !== 'photo' ? '<a class="btn btn--outline btn--block" href="#/home">Что принимаем</a>' : '') + '</div>' +
        '<p class="small muted mt-16">Не принимаем нижнее бельё, купальники, головные уборы и вещи с пятнами и дырами.</p></div>';
      focusTop();
    }
    function chooseStore() {
      if (S.weekly.count >= R.weeklyLimit) { toast('Лимит ' + things(R.weeklyLimit) + ' в неделю исчерпан'); return; }
      storePicker({ title: 'Куда сдадите?', cta: 'Получить код', onPick: submit });
    }
    function submit(storeId) {
      if (!res || !res.accepted) return;
      var it = {
        id: uid('i'), cat: res.categoryId, type: res.typeId, category: res.category, brand: res.brand || '', condition: res.condition, points: res.points,
        photo: small, status: 'pending', store: storeId, code: code6(), at: Date.now()
      };
      S.items.unshift(it);
      S.weekly.count += 1;
      save();
      go('handover/' + it.id, { replace: true });
    }
    cameraUI();
  }

  function storePicker(o) {
    var sel = o.selected || nearestStore().id;
    var html = D.cities.map(function (city) {
      return '<fieldset class="mt-16"><legend class="label muted">' + esc(city) + '</legend>' + D.stores.filter(function (s) { return s.city === city; }).map(function (s) {
        var on = s.id === sel;
        return '<label class="opt' + (on ? ' is-checked' : '') + '"><span><span class="row__title">' + esc(s.name) + '</span><span class="row__sub">' + esc(s.address) + ' · ' + esc(s.spot) + '</span></span>' +
          '<input type="radio" class="vh" name="store" value="' + s.id + '"' + (on ? ' checked' : '') + '><span class="opt__box">' + ic('check') + '</span></label>';
      }).join('') + '</fieldset>';
    }).join('');
    openSheet({
      title: o.title, html: html, footOne: true,
      foot: '<button type="button" class="btn btn--block" data-pick>' + esc(o.cta) + '</button>',
      onOpen: function (panel) {
        bindOpts(panel);
        $('[data-pick]', panel).addEventListener('click', function () {
          var c = $('input[name="store"]:checked', panel);
          o.onPick(c ? c.value : sel);
        });
      }
    });
  }

  /* ================= Сдача вещи ================= */
  function vHandover(p) {
    var it = byId(S.items, p.id);
    if (!it) return { redirect: 'items' };
    var st = storeById(it.store), ord = { pending: 0, accepted: 1, credited: 2 }[it.status] || 0, done = it.status === 'credited';
    var steps = [['Ожидает проверки', it.at], ['Принято', it.acceptedAt || it.at], ['Баллы начислены', it.creditedAt || it.at]];
    var html = topbar('Сдача вещи', { back: 'items' }) +
      '<div class="pp"><p class="label muted">' + esc(st.name) + ' · ' + esc(st.spot) + '</p>' +
      '<h2 class="t-h1 mt-8">' + (done ? 'Баллы начислены' : 'Покажите код кассиру') + '</h2>' +
      (done
        ? '<p class="points mt-16"><span>+' + fmt(it.points) + '</span><small>' + plural(it.points, 'балл', 'балла', 'баллов') + '</small></p><p class="body mt-8">Баланс — ' + pts(S.points) + '</p>'
        : '<div class="qr-box mt-24">' + QR.svg('STOCKSWAP:ITEM:' + it.id + ':' + it.code, { label: 'QR-код для сдачи вещи', border: 2 }) + '</div>' +
          '<p class="code6"><span class="vh">Код: </span>' + it.code.slice(0, 3) + ' ' + it.code.slice(3) + '</p><p class="small muted center mt-8">Или назовите код на кассе</p>') +
      '<ol class="stepper mt-32">' + steps.map(function (s, i) {
        var cls = done || i < ord ? 'is-done' : i === ord ? 'is-active' : '';
        return '<li class="' + cls + '"><span class="stepper__dot">' + (cls === 'is-done' ? ic('check') : i + 1) + '</span><span class="stepper__title">' + s[0] + '</span>' +
          (i <= ord ? '<span class="stepper__time">' + hm(s[1]) + '</span>' : '') + '</li>';
      }).join('') + '</ol>' +
      '<div class="row">' + thumb(it.photo) + '<span class="row__main"><span class="row__title">' + esc(it.category) + (it.brand ? ' · ' + esc(it.brand) : '') + '</span><span class="row__sub">' + esc(it.condition) + ' · ' + dateLabel(it.at) + '</span></span>' +
      '<span class="row__end row__end--black">' + (done ? '+' : '') + pts(it.points) + '</span></div>' +
      (done
        ? '<div class="btn-stack mt-24"><a class="btn btn--block" href="#/shelf">Потратить на Полке</a><a class="btn btn--outline btn--block" href="#/scan">Сдать ещё вещь</a></div>'
        : '<div class="note mt-24">' + ic('info') + '<span>Демо: кассир «проверит» вещь через несколько секунд — статус и баллы обновятся сами.</span></div>') + '</div>';
    return { title: 'Сдача вещи', html: html, live: true };
  }

  /* ================= Дропы ================= */
  function countdown(ms) {
    ms = Math.max(0, ms);
    var m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60;
    return (d ? d + 'д' + NB : '') + h + 'ч' + NB + mm + 'м';
  }
  function bookingsWord(n) { return plural(n, 'бронь', 'брони', 'броней'); }
  function dropMeta(d, ds) {
    return ds.count >= d.threshold
      ? (ds.count === d.threshold ? ds.count + ' / ' + d.threshold + ' ' + bookingsWord(d.threshold) : ds.count + ' ' + bookingsWord(ds.count) + ' · порог ' + d.threshold)
      : ds.count + ' / ' + d.threshold + ' ' + bookingsWord(d.threshold);
  }
  function segNav(seg) {
    var n = S.bookings.length;
    return '<nav class="segment" aria-label="Разделы дропов">' + [['drops', 'vote', 'Голосование'], ['drops/mine', 'mine', 'Мои брони' + (n ? ' · ' + n : '')], ['drops/archive', 'archive', 'Архив']].map(function (x) {
      return '<a href="#/' + x[0] + '" data-replace' + (seg === x[1] ? ' aria-current="page"' : '') + '>' + x[2] + '</a>';
    }).join('') + '</nav>';
  }
  function vDrops(p) {
    var seg = p.seg || 'vote';
    if (['vote', 'mine', 'archive'].indexOf(seg) < 0) return { redirect: 'drops' };
    var head = topbar('Дропы', { noBack: true, h1: seg !== 'vote' || !S.dropsDemo ? undefined : false });
    if (seg === 'mine') return { title: 'Мои брони', html: head + segNav(seg) + bookingsHtml(), mount: bookingsMount };
    if (seg === 'archive') return { title: 'Архив дропов', html: head + segNav(seg) + archiveHtml() };
    var il = R.illiquid, prog = (il.start - il.now) / (il.start - il.goal);
    if (!S.dropsDemo) {
      return {
        title: 'Дропы',
        html: head + segNav(seg) +
          '<div class="lock"><p class="label muted live">' + ic('lock', 'ico--s') + 'Скоро</p><h2 class="t-display mt-12">Дропы откроются при ' + il.goal + '%</h2>' +
          '<p class="lock__num">' + il.now + '%</p><p class="small muted">неликвид сети сейчас · на старте было ' + il.start + '%</p>' +
          bar(prog, 'Путь от ' + il.start + '% к ' + il.goal + '%', 'mt-24') +
          '<div class="legend small muted"><span>Старт · ' + il.start + '%</span><span>Цель · ' + il.goal + '%</span></div>' +
          '<p class="body mt-24">Дропы — вещи, которые привозят по голосованию. Партию заказывают, только когда набирается порог броней, поэтому ничего не лежит на складе.</p>' +
          '<a class="btn btn--block mt-24" href="#/scan">' + ic('camera') + 'Сдать вещь</a><p class="small muted mt-8 center">Сдать вещь — это ускорит дропы</p>' +
          '<div class="switch-row mt-32"><span id="demoLbl"><span class="row__title">Показать, как будет</span><span class="row__sub">Демо открытых дропов</span></span>' +
          '<button type="button" class="switch" role="switch" aria-checked="false" aria-labelledby="demoLbl" data-demo-toggle></button></div></div>',
        mount: dropsMount
      };
    }
    var html = topbar('Дропы', { noBack: true, h1: false }) + segNav(seg) +
      '<div class="demo-flag"><span id="demoLbl2">Демо: так дропы будут выглядеть после открытия</span><button type="button" class="switch" role="switch" aria-checked="true" aria-labelledby="demoLbl2" data-demo-toggle></button></div>' +
      '<div class="drop-head"><div><p class="label live"><span class="live-dot" aria-hidden="true"></span>LIVE · голосование</p><h1 class="t-h1 mt-4"><span class="accent">Дроп</span> №1</h1></div>' +
      '<p class="drop-timer"><span class="label muted d-block">До конца:</span><span data-countdown>' + countdown(S.dropsDeadline - Date.now()) + '</span></p></div>' +
      D.drops.map(function (d) {
        var ds = S.drops[d.id], reached = ds.count >= d.threshold, mine = bookingFor(d.id);
        return '<article class="drop-card">' + media(d.img, d.alt, { badge: reached ? '<span class="badge badge--black badge-abs">Порог набран</span>' : '' }) +
          '<div class="drop-card__body"><div class="row-between"><h2 class="pname">' + esc(d.name) + '</h2><span class="price">' + money(d.price) + '</span></div>' +
          '<div class="drop-card__meta"><span>' + dropMeta(d, ds) + '</span><span class="muted">' + (reached ? 'партия заказана' : 'ещё ' + (d.threshold - ds.count) + ' до порога') + '</span></div>' +
          bar(ds.count / d.threshold, d.name + ': ' + ds.count + ' из ' + d.threshold + ' броней') +
          '<p class="small muted mt-12">' + esc(d.note) + ' Депозит 20% — ' + money(Math.round(d.price * R.depositShare)) + '.</p>' +
          '<div class="btn-row mt-16"><button type="button" class="vote' + (ds.voted ? ' is-on' : '') + '" aria-pressed="' + ds.voted + '" data-vote="' + d.id + '">' + ic('heart') +
          '<span>Голос</span><span data-votes>' + fmt(ds.votes) + '</span></button>' +
          (mine ? '<a class="btn btn--outline" href="#/drops/mine" data-replace>Вы в списке</a>' : '<a class="btn" href="#/book/' + d.id + '">Забронировать</a>') + '</div></div></article>';
      }).join('') +
      '<p class="small muted pad">Если модель не наберёт порог за 2 дня, депозит вернётся за 1 день.</p>';
    return { title: 'Дроп №1', html: html, mount: dropsMount };
  }
  function dropsMount(el, ctx) {
    ctx.on(el, 'click', function (e) {
      var sw = e.target.closest('[data-demo-toggle]');
      if (sw) { S.dropsDemo = !S.dropsDemo; save(); haptic(); render({ force: true }); return; }
      var v = e.target.closest('[data-vote]');
      if (v) {
        var ds = S.drops[v.getAttribute('data-vote')];
        ds.voted = !ds.voted;
        ds.votes += ds.voted ? 1 : -1;
        save();
        v.classList.toggle('is-on', ds.voted);
        v.setAttribute('aria-pressed', String(ds.voted));
        $('[data-votes]', v).textContent = fmt(ds.votes);
        v.classList.remove('is-pop'); void v.offsetWidth; v.classList.add('is-pop');
        haptic();
      }
    });
    var cd = $('[data-countdown]', el);
    if (cd) ctx.every(1000, function () { tickState(); cd.textContent = countdown(S.dropsDeadline - Date.now()); });
  }
  var B_STATUS = {
    waiting: ['Ожидает порога', 'status--grey'],
    ordered: ['Заказано', ''],
    ready: ['Готово к выдаче', 'status--black']
  };
  function bookingsHtml() {
    if (!S.bookings.length) return empty('Броней пока нет', 'Голосуйте за модели и бронируйте их с депозитом 20%.', '#/drops', 'К дропам');
    return '<div class="pad">' + S.bookings.map(function (b) {
      var d = b.dropId ? dropById(b.dropId) : null, ds = d ? S.drops[d.id] : null, st = storeById(b.store), s = B_STATUS[b.status] || B_STATUS.waiting;
      var text = b.status === 'waiting'
        ? 'Сейчас ' + ds.count + ' / ' + d.threshold + '. Если порог не наберётся за 2 дня, депозит вернётся за 1 день.'
        : b.status === 'ordered'
          ? 'Партия заказана. Выдача через 14–18 дней, доплата ' + money(b.rest) + '.'
          : esc(st.name) + ', ' + esc(st.spot) + '. Доплата при выдаче — ' + money(b.rest) + '.';
      return '<article class="booking">' + thumb(b.img) + '<div><span class="status ' + s[1] + '">' + s[0] + '</span><h2 class="pname booking__name">' + esc(b.name) + '</h2>' +
        '<p class="small muted">Размер ' + esc(b.size) + ' · депозит ' + money(b.deposit) + '</p><p class="small mt-8">' + text + '</p>' +
        (b.status === 'ready' ? '<button type="button" class="btn btn--block mt-12" data-pickup="' + b.id + '">' + ic('qr') + 'QR для выдачи</button>' : '') + '</div></article>';
    }).join('') + '</div>';
  }
  function bookingsMount(el, ctx) {
    ctx.on(el, 'click', function (e) {
      var b = e.target.closest('[data-pickup]');
      if (!b) return;
      var bk = byId(S.bookings, b.getAttribute('data-pickup')), st = storeById(bk.store);
      codeSheet('Выдача заказа', 'STOCKSWAP:PICKUP:' + bk.code, bk.code,
        '<dl class="list mt-24">' + kv('Вещь', esc(bk.name) + ', ' + esc(bk.size)) + kv('Магазин', esc(st.short)) + kv('Доплата', money(bk.rest), 'kv--total') + '</dl>' +
        '<p class="small muted mt-16">' + esc(st.name) + ', ' + esc(st.address) + ' · ' + esc(st.spot) + '</p>');
    });
  }
  function archiveHtml() {
    return D.archive.map(function (a) {
      return '<section class="sec"><div class="sec__head"><h2 class="t-h2">' + esc(a.title) + '</h2><span class="small muted">' + esc(a.date) + '</span></div><div class="arch-grid">' +
        a.items.map(function (it) {
          return '<div>' + media(it.img, it.name, { sizes: HALF }) + '<h3 class="pname mt-8">' + esc(it.name) + '</h3><p class="small mt-4' + (it.ok ? '' : ' muted') + '">' + esc(it.result) + '</p></div>';
        }).join('') + '</div><p class="small muted mt-24">Если модель не набрала порог, депозиты возвращаются за 1 день.</p></section>';
    }).join('');
  }
  function codeSheet(title, payload, code, extra) {
    openSheet({
      title: title,
      html: '<div class="qr-box mt-8">' + QR.svg(payload, { label: 'QR-код: ' + title, border: 2 }) + '</div><p class="code6"><span class="vh">Код: </span>' + esc(code) + '</p>' +
        '<p class="small muted center mt-8">Покажите QR или назовите код на кассе</p>' + (extra || '')
    });
  }

  /* ================= Бронь ================= */
  function vBook(p) {
    var d = dropById(p.id);
    if (!d) return { redirect: 'drops' };
    return { title: 'Бронь · ' + d.name, html: '<div id="book"></div>', mount: function (el, ctx) { bookFlow($('#book', el), d, ctx); } };
  }
  function bookFlow(box, d, ctx) {
    var deposit = Math.round(d.price * R.depositShare), rest = d.price - deposit, SIZES = ['S', 'M', 'L', 'XL'];
    var step = bookingFor(d.id) ? 'exists' : 'size', size = null, ref = pickupCode(), result = null;
    var ORDER = ['size', 'deposit', 'pay', 'check', 'done'];
    function head(title, backTo) {
      var n = ORDER.indexOf(step);
      var dots = n >= 0 && step !== 'done' ? '<span class="steps-dots" aria-label="Шаг ' + (n + 1) + ' из 4">' + [0, 1, 2, 3].map(function (i) { return '<span' + (i <= n ? ' class="is-on"' : '') + '></span>'; }).join('') + '</span>' : '';
      var left = backTo === null ? '<span></span>' : backTo
        ? '<button type="button" class="icon-btn" data-step="' + backTo + '" aria-label="Назад">' + ic('chevron-left') + '</button>'
        : '<button type="button" class="icon-btn" data-back="drops" aria-label="Закрыть">' + ic('x') + '</button>';
      return '<header class="topbar"><div class="topbar__side">' + left + '</div><h1 class="topbar__title">' + title + '</h1><div class="topbar__side topbar__side--r">' + dots + '</div></header>';
    }
    function summary() {
      return '<div class="row">' + thumb(d.img.s) + '<span class="row__main"><span class="row__title">' + esc(d.name) + '</span><span class="row__sub">Дроп №1 · ' + dropMeta(d, S.drops[d.id]) + '</span></span><span class="row__end row__end--black">' + money(d.price) + '</span></div>';
    }
    function paint() {
      var html = '';
      if (step === 'exists') {
        var b = bookingFor(d.id);
        html = head('Бронь') + '<div class="pp">' + summary() + '<h2 class="t-h1 mt-32">Вы уже в списке</h2><p class="body mt-12">Размер ' + esc(b.size) + ', депозит ' + money(b.deposit) + ' внесён.</p>' +
          '<a class="btn btn--block mt-24" href="#/drops/mine" data-replace>Мои брони</a></div>';
      } else if (step === 'size') {
        html = head('Бронь') + '<div class="pp">' + summary() + '<fieldset class="mt-32"><legend class="t-h2">Выберите размер</legend><div class="sizes mt-16">' +
          SIZES.map(function (s) { return '<label class="size' + (s === size ? ' is-checked' : '') + '"><input type="radio" class="vh" name="size" value="' + s + '"' + (s === size ? ' checked' : '') + '><span>' + s + '</span></label>'; }).join('') +
          '</div></fieldset><p class="size-error field__error" id="sizeErr" hidden>Выберите размер</p>' +
          '<dl class="list mt-24">' + kv('Цена', money(d.price)) + kv('Депозит 20%', money(deposit)) + kv('Доплата при выдаче', money(rest)) + '</dl>' +
          '<button type="button" class="btn btn--block mt-24" data-next>Далее</button></div>';
      } else if (step === 'deposit') {
        html = head('Депозит', 'size') + '<div class="pp"><h2 class="t-h1">Депозит 20%</h2><p class="body muted mt-12">Партию заказываем, только когда набирается порог. Если за 2 дня порог не наберётся — депозит вернётся за 1 день.</p>' +
          '<dl class="list mt-24">' + kv('Модель', esc(d.name)) + kv('Размер', size) + kv('Цена', money(d.price)) + kv('Доплата при выдаче', money(rest)) + kv('Депозит сейчас', money(deposit), 'kv--total') + '</dl>' +
          '<button type="button" class="btn btn--block mt-24" data-next>Оплатить ' + money(deposit) + '</button></div>';
      } else if (step === 'pay') {
        html = head('Оплата', 'deposit') + '<div class="pp center"><h2 class="t-h1">Оплата по QR</h2><p class="body muted mt-8">Отсканируйте QR в приложении банка</p>' +
          '<div class="qr-box mt-24">' + QR.svg('STOCKSWAP|DEPOSIT|' + ref + '|' + deposit + 'KZT', { label: 'QR-код для оплаты депозита ' + deposit + ' тенге', border: 2 }) + '</div>' +
          '<p class="t-h2 mt-16">' + money(deposit) + '</p><p class="small muted mt-4">Платёж ' + ref + '</p></div>' +
          '<div class="pp"><div class="btn-stack"><button type="button" class="btn btn--block" data-next>Проверить оплату</button></div>' +
          '<div class="note mt-16">' + ic('info') + '<span>Демо: деньги не списываются — нажмите «Проверить оплату».</span></div></div>';
      } else if (step === 'check') {
        html = head('Оплата', null) + '<div class="pp"><div class="paywait" role="status"><h2 class="t-h1">Проверяем оплату…</h2><p class="body muted mt-8">Обычно это занимает пару секунд</p>' +
          '<div class="bar bar--4"><span class="bar__fill"></span></div></div></div>';
        ctx.later(reduced() ? 300 : 2100, function () { commit(); step = 'done'; paint(); });
      } else if (step === 'done') {
        var r = result, ds = S.drops[d.id];
        html = head('Бронь', null) + '<div class="pp"><span class="done-mark">' + ic('check') + '</span><h2 class="t-display mt-24">Вы в списке</h2>' +
          (r.ordered
            ? '<p class="t-h3 mt-16">' + (ds.count === d.threshold ? ds.count + ' / ' + d.threshold + ' — партия заказана' : 'Порог набран — партия заказана') + '</p><p class="body mt-8">Выдача через 14–18 дней, доплата ' + money(rest) + '. Пришлём уведомление и QR, когда вещь будет в магазине.</p>'
            : '<p class="t-h3 mt-16">' + ds.count + ' / ' + d.threshold + ' — ждём ещё ' + (d.threshold - ds.count) + '</p><p class="body mt-8">Если порог не наберётся за 2 дня — депозит вернётся за 1 день.</p>') +
          '<dl class="list mt-24">' + kv('Модель', esc(d.name)) + kv('Размер', size) + kv('Депозит', money(deposit)) + kv('Доплата при выдаче', money(rest)) + '</dl>' +
          '<div class="btn-stack mt-24"><a class="btn btn--block" href="#/drops/mine" data-replace>Мои брони</a><a class="btn btn--outline btn--block" href="#/drops" data-replace>К дропам</a></div></div>';
      }
      box.innerHTML = html;
      settleMedia(box);
      window.scrollTo(0, 0);
      var h = $('h1', box);
      if (h && hasRendered) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    }
    function commit() {
      var ds = S.drops[d.id], before = ds.count;
      ds.count += 1;
      var ordered = ds.count >= d.threshold;
      S.bookings.unshift({
        id: uid('b'), dropId: d.id, name: d.name, img: d.img.s, size: size, price: d.price, deposit: deposit, rest: rest,
        status: ordered ? 'ordered' : 'waiting', code: pickupCode(), store: nearestStore().id, at: Date.now()
      });
      if (ordered) {
        S.bookings.forEach(function (b) { if (b.dropId === d.id && b.status === 'waiting') b.status = 'ordered'; });
        if (before < d.threshold) notify('threshold', 'Порог набран', d.name + ': ' + ds.count + ' / ' + d.threshold + ' — партия заказана.', '#/drops/mine');
      }
      save();
      result = { ordered: ordered };
      haptic('success');
    }
    bindOpts(box, function (inp) { if (inp.name === 'size') { size = inp.value; $('#sizeErr', box).hidden = true; } });
    box.addEventListener('click', function (e) {
      var s = e.target.closest('[data-step]');
      if (s) { step = s.getAttribute('data-step'); paint(); return; }
      if (!e.target.closest('[data-next]')) return;
      if (step === 'size') {
        if (!size) { var er = $('#sizeErr', box); er.hidden = false; haptic('error'); var f = $('input[name="size"]', box); if (f) f.focus(); return; }
        step = 'deposit';
      } else if (step === 'deposit') step = 'pay';
      else if (step === 'pay') step = 'check';
      paint();
    });
    paint();
  }

  /* ================= Полка ================= */
  var F = { cat: [], size: [], store: [], price: [], sort: 'rec' };
  var FILTERS = [
    { key: 'cat', label: 'Категория', options: D.shelfCategories.map(function (c) { return { id: c.id, name: c.name }; }) },
    { key: 'size', label: 'Размер', options: ['XS', 'S', 'M', 'L', 'XL', 'ONE SIZE'].map(function (s) { return { id: s, name: s === 'ONE SIZE' ? 'Один размер' : s }; }) },
    { key: 'store', label: 'Магазин', options: D.stores.map(function (s) { return { id: s.id, name: s.short + ', ' + s.city }; }) },
    { key: 'price', label: 'Цена', options: D.priceRanges.map(function (r) { return { id: r.id, name: r.name }; }) }
  ];
  function shelfList(f) {
    var list = D.shelf.filter(function (it) {
      if (f.cat.length && f.cat.indexOf(it.cat) < 0) return false;
      if (f.size.length && !it.available.some(function (s) { return f.size.indexOf(s) >= 0; })) return false;
      if (f.store.length && f.store.indexOf(it.store) < 0) return false;
      if (f.price.length && !f.price.some(function (pid) { var r = byId(D.priceRanges, pid); return r && it.price >= r.min && it.price < r.max; })) return false;
      return true;
    });
    var by = {
      rec: function (a, b) { return a.rank - b.rank; },
      cheap: function (a, b) { return a.price - b.price; },
      expensive: function (a, b) { return b.price - a.price; },
      old: function (a, b) { return b.days - a.days; }
    }[f.sort] || function (a, b) { return a.rank - b.rank; };
    return list.sort(by);
  }
  function filtersOn() { return F.cat.length + F.size.length + F.store.length + F.price.length; }
  function pcard(it) {
    return '<a class="pcard pressable" href="#/product/' + it.id + '">' + media(it.img, it.alt, { sizes: HALF, badge: '<span class="badge badge--accent badge-abs">×1,5</span>' }) +
      '<span class="pname d-block">' + esc(it.name) + '</span>' +
      '<span class="pcard__prices"><span><span class="vh">С баллами: </span>' + money(withPts(it.price)) + '</span><s class="strike"><span class="vh">без баллов: </span>' + money(it.price) + '</s></span>' +
      '<span class="pcard__note d-block">с баллами · спишется ' + pts(needPts(it.price)) + '</span></a>';
  }
  function vShelf() {
    var list = shelfList(F), on = filtersOn(), sort = byId(D.sorts, F.sort) || D.sorts[0];
    var chips = FILTERS.map(function (f) {
      var n = F[f.key].length;
      return '<button type="button" class="chip' + (n ? ' is-on' : '') + '" data-filter="' + f.key + '" aria-haspopup="dialog">' + f.label + (n ? ' · ' + n : '') + ic('chevron-down') + '</button>';
    }).join('') +
      '<button type="button" class="chip' + (F.sort !== 'rec' ? ' is-on' : '') + '" data-sort aria-haspopup="dialog">' + ic('sort') + 'Сортировка</button>' +
      (on ? '<button type="button" class="chip" data-reset>' + ic('x') + 'Сбросить</button>' : '');
    var html = topbar('Полка −40%', { noBack: true }) +
      '<div class="shelf-intro"><p class="body">Вещи, которые долго лежали в магазинах сети. Баллы покрывают до 40% цены: 1 балл = 1,5 ₸ <span class="badge badge--accent">×1,5</span></p>' +
      '<p class="small muted mt-8">У вас ' + pts(S.points) + ' = ' + money(ptsToMoney(S.points)) + ' скидки</p></div>' +
      '<div class="shelf-bar"><div class="chips" role="toolbar" aria-label="Фильтры и сортировка">' + chips + '</div></div>' +
      '<div class="shelf-count"><p class="label" role="status">' + things(list.length) + '</p><p class="small muted">' + esc(sort.name) + '</p></div>' +
      (list.length ? '<div class="pgrid">' + list.map(pcard).join('') + '</div>'
        : '<div class="empty"><h2 class="t-h2">Ничего не нашли</h2><p class="body">Попробуйте убрать часть фильтров — на Полке ' + things(D.shelf.length) + '.</p><button type="button" class="btn" data-reset>Сбросить фильтры</button></div>');
    return {
      title: 'Полка −40%', html: html,
      mount: function (el, ctx) {
        ctx.on(el, 'click', function (e) {
          var f = e.target.closest('[data-filter]');
          if (f) { openFilter(f.getAttribute('data-filter')); return; }
          if (e.target.closest('[data-sort]')) { openSort(); return; }
          if (e.target.closest('[data-reset]')) { F.cat = []; F.size = []; F.store = []; F.price = []; refresh(); }
        });
      }
    };
  }
  function openFilter(key) {
    var f = null;
    FILTERS.forEach(function (x) { if (x.key === key) f = x; });
    if (!f) return;
    var temp = F[key].slice();
    function count() { var t = Object.assign({}, F); t[key] = temp; return shelfList(t).length; }
    openSheet({
      title: f.label,
      html: '<fieldset><legend class="vh">' + f.label + '</legend>' + f.options.map(function (o) {
        var on = temp.indexOf(o.id) >= 0;
        return '<label class="opt' + (on ? ' is-checked' : '') + '"><span>' + esc(o.name) + '</span><input type="checkbox" class="vh" name="f-' + key + '" value="' + esc(o.id) + '"' + (on ? ' checked' : '') + '><span class="opt__box">' + ic('check') + '</span></label>';
      }).join('') + '</fieldset>',
      foot: '<button type="button" class="btn btn--outline" data-f-reset>Сбросить</button><button type="button" class="btn" data-f-apply>Показать ' + things(count()) + '</button>',
      onOpen: function (panel) {
        var apply = $('[data-f-apply]', panel);
        bindOpts(panel, function () {
          temp = $$('input[name="f-' + key + '"]:checked', panel).map(function (x) { return x.value; });
          apply.textContent = 'Показать ' + things(count());
        });
        $('[data-f-reset]', panel).addEventListener('click', function () {
          $$('input', panel).forEach(function (x) { x.checked = false; var l = x.closest('.opt'); if (l) l.classList.remove('is-checked'); });
          temp = [];
          apply.textContent = 'Показать ' + things(count());
        });
        apply.addEventListener('click', function () { F[key] = temp; closeSheet(refresh); });
      }
    });
  }
  function openSort() {
    openSheet({
      title: 'Сортировка',
      html: '<fieldset><legend class="vh">Сортировка</legend>' + D.sorts.map(function (s) {
        var on = s.id === F.sort;
        return '<label class="opt' + (on ? ' is-checked' : '') + '"><span>' + esc(s.name) + '</span><input type="radio" class="vh" name="sort" value="' + s.id + '"' + (on ? ' checked' : '') + '><span class="opt__box">' + ic('check') + '</span></label>';
      }).join('') + '</fieldset>',
      onOpen: function (panel) {
        bindOpts(panel, function (inp) { F.sort = inp.value; setTimeout(function () { closeSheet(refresh); }, reduced() ? 0 : 160); });
      }
    });
  }

  /* ================= Карточка товара ================= */
  function vProduct(p) {
    var it = shelfById(p.id);
    if (!it) return { redirect: 'shelf' };
    var st = storeById(it.store), os = openState(st), rs = reservedFor(it.id);
    var html = topbar('Полка −40%', { back: 'shelf', h1: false }) +
      '<div class="gallery"><div class="gallery__track" tabindex="0" aria-label="Фото: ' + esc(it.name) + '">' + media(it.img, it.alt, { eager: true }) + media(it.detail, it.alt + ', крупный план') + '</div>' +
      '<span class="gallery__count" aria-hidden="true"><span data-gidx>1</span> / 2</span></div>' +
      '<div class="pp"><div class="row-between"><span class="badge badge--accent">×1,5</span><span class="small muted">На Полке ' + days(it.days) + '</span></div>' +
      '<h1 class="t-h2 mt-12">' + esc(it.name) + '</h1>' +
      '<p class="pp__prices"><span class="pp__new" data-pay></span><s class="strike pp__old" data-old><span class="vh">без баллов: </span>' + money(it.price) + '</s></p>' +
      '<p class="small muted mt-4" data-pay-note></p>' +
      (rs ? reservedBlock(rs, st) : buyBlock(it)) +
      '<div class="avail mt-24">' + ic('pin') + '<div><p class="row__title">В наличии: ' + esc(st.short) + ', ' + esc(st.city) + '</p><p class="small muted mt-4">' + esc(st.address) + ' · ' + esc(st.spot) + '</p><p class="small muted">' + os.text + '</p></div></div>' +
      '<div class="acc mt-32">' +
        '<button type="button" class="acc__btn" aria-expanded="false" aria-controls="accComp" data-toggle>Состав и уход' + ic('chevron-down') + '</button>' +
        '<div class="collapse" id="accComp"><div class="acc__body"><p>' + esc(it.composition) + ' Деликатная стирка при 30 °C, не отбеливать.</p></div></div>' +
        '<button type="button" class="acc__btn" aria-expanded="false" aria-controls="accPts" data-toggle>Как работают баллы' + ic('chevron-down') + '</button>' +
        '<div class="collapse" id="accPts"><div class="acc__body"><p>1 балл = 1,5 ₸. Баллы покрывают до 40% цены вещи на Полке. Баллы спишутся, когда вы отложите вещь; если отмените бронь — вернутся.</p></div></div>' +
      '</div></div>';
    return {
      title: it.name, html: html,
      mount: function (el, ctx) { productMount(el, ctx, it, st); }
    };
  }
  function buyBlock(it) {
    var single = it.sizes.length === 1;
    return '<fieldset class="mt-24"><legend class="label">Размер</legend><div class="sizes mt-8">' + it.sizes.map(function (s) {
      var ok = it.available.indexOf(s) >= 0, on = single && ok;
      return '<label class="size' + (s === 'ONE SIZE' ? ' size--wide' : '') + (ok ? '' : ' is-disabled') + (on ? ' is-checked' : '') + '"><input type="radio" class="vh" name="size" value="' + s + '"' + (ok ? '' : ' disabled') + (on ? ' checked' : '') + '><span>' + (s === 'ONE SIZE' ? 'Один размер' : s) + '</span>' + (ok ? '' : '<span class="vh"> — нет в наличии</span>') + '</label>';
    }).join('') + '</div></fieldset><p class="field__error" id="sizeErr" hidden>Выберите размер</p>' +
      '<div class="switch-row mt-16"><span id="usePtsLbl"><span class="row__title">Списать баллы</span><span class="row__sub" data-use-note></span></span>' +
      '<button type="button" class="switch" role="switch" aria-labelledby="usePtsLbl" aria-checked="' + (S.points > 0) + '"' + (S.points > 0 ? '' : ' disabled') + ' data-use></button></div>' +
      '<dl data-totals></dl>' +
      '<div class="btn-stack mt-24"><button type="button" class="btn btn--block" data-reserve>Отложить в магазине</button></div>' +
      '<p class="small muted mt-8">Отложим вещь на 48 часов. Баллы спишутся сразу, при отмене брони — вернутся.</p>';
  }
  function reservedBlock(rs, st) {
    return '<div class="reserved-box mt-24"><p class="label live">' + ic('bookmark', 'ico--s') + 'Отложено до ' + dayWord(rs.until, true) + '</p>' +
      '<p class="body mt-8">Размер ' + esc(rs.size) + ' · ' + esc(st.short) + ', ' + esc(st.spot) + '</p>' +
      '<dl class="list mt-16">' + (rs.points ? kv('Списано баллов', pts(rs.points)) : '') + kv('К оплате в магазине', money(rs.pay), 'kv--total') + '</dl>' +
      '<div class="btn-row mt-16"><button type="button" class="btn" data-show-code>' + ic('qr') + 'Код</button><button type="button" class="btn btn--outline" data-cancel>Отменить</button></div></div>';
  }
  function productMount(el, ctx, it, st) {
    var track = $('.gallery__track', el), gidx = $('[data-gidx]', el);
    ctx.on(track, 'scroll', function () { gidx.textContent = Math.round(track.scrollLeft / Math.max(1, track.clientWidth)) + 1; }, { passive: true });
    var rs = reservedFor(it.id), useSwitch = $('[data-use]', el);
    var size = it.available.length === 1 && it.sizes.length === 1 ? it.available[0] : null;
    var use = !!useSwitch && useSwitch.getAttribute('aria-checked') === 'true';
    function prices() {
      var pay = $('[data-pay]', el), old = $('[data-old]', el), note = $('[data-pay-note]', el);
      if (rs) {
        pay.textContent = money(rs.pay);
        old.hidden = rs.pay === it.price;
        note.textContent = rs.points ? 'с учётом ' + pts(rs.points) : 'без баллов';
        return;
      }
      var a = applyPts(it.price, use ? S.points : 0);
      pay.textContent = money(a.pay);
      old.hidden = a.disc === 0;
      note.textContent = a.disc ? 'с баллами · без баллов ' + money(it.price) : 'Баллы покрывают до 40% цены';
      var un = $('[data-use-note]', el);
      if (un) {
        var full = applyPts(it.price, S.points);
        un.textContent = S.points > 0 ? '−' + pts(full.use) + ' = −' + money(full.disc) + (full.use < needPts(it.price) ? ' · все ваши баллы' : '') : 'Баллов пока нет — сдайте вещь';
      }
      $('[data-totals]', el).innerHTML = kv('Цена', money(it.price)) + (a.disc ? kv('Баллы · ' + pts(a.use), '−' + money(a.disc)) : '') + kv('К оплате', money(a.pay), 'kv--total');
    }
    prices();
    bindOpts(el, function (inp) { if (inp.name === 'size') { size = inp.value; var er = $('#sizeErr', el); if (er) er.hidden = true; } }, ctx);
    ctx.on(el, 'click', function (e) {
      if (e.target.closest('[data-use]')) {
        use = !use;
        useSwitch.setAttribute('aria-checked', String(use));
        prices();
        haptic();
        return;
      }
      if (e.target.closest('[data-reserve]')) {
        if (!size) { $('#sizeErr', el).hidden = false; haptic('error'); var f = $('input[name="size"]:not([disabled])', el); if (f) f.focus(); return; }
        var a = applyPts(it.price, use ? S.points : 0);
        var r = { id: uid('r'), itemId: it.id, name: it.name, img: it.img.s, size: size, points: a.use, disc: a.disc, pay: a.pay, store: st.id, code: code6(), until: Date.now() + RESERVE_MS, at: Date.now() };
        if (a.use) { S.points -= a.use; addHistory('debit', a.use, 'Полка −40%: ' + it.name, st.name); }
        S.reserved.unshift(r);
        save();
        haptic('success');
        refresh();
        codeSheet('Вещь отложена', 'STOCKSWAP:RESERVE:' + r.id + ':' + r.code, r.code.slice(0, 3) + ' ' + r.code.slice(3),
          '<dl class="list mt-24">' + kv('Вещь', esc(it.name) + ', ' + esc(size === 'ONE SIZE' ? 'один размер' : size)) + kv('Магазин', esc(st.short)) + kv('Действует до', dayWord(r.until, true)) + kv('К оплате', money(r.pay), 'kv--total') + '</dl>');
        return;
      }
      if (e.target.closest('[data-show-code]')) {
        var cr = reservedFor(it.id);
        if (cr) codeSheet('Код брони', 'STOCKSWAP:RESERVE:' + cr.id + ':' + cr.code, cr.code.slice(0, 3) + ' ' + cr.code.slice(3), '<p class="small muted mt-16 center">' + esc(st.name) + ', ' + esc(st.spot) + '</p>');
        return;
      }
      if (e.target.closest('[data-cancel]')) {
        confirmSheet('Отменить бронь?', 'Вещь вернётся на Полку' + (rs && rs.points ? ', а ' + pts(rs.points) + ' — на ваш баланс.' : '.'), 'Отменить бронь', function () {
          cancelReserve(it.id);
          refresh();
        });
      }
    });
  }
  function cancelReserve(itemId) {
    var r = reservedFor(itemId);
    if (!r) return;
    S.reserved = S.reserved.filter(function (x) { return x !== r; });
    if (r.points) { S.points += r.points; addHistory('refund', r.points, 'Возврат: бронь отменена', r.name); }
    save();
    toast(r.points ? 'Бронь отменена, баллы вернулись' : 'Бронь отменена', { icon: 'check' });
  }
  function confirmSheet(title, text, yes, onYes) {
    openSheet({
      title: title, html: '<p class="body">' + text + '</p>',
      foot: '<button type="button" class="btn btn--outline" data-sheet-close>Назад</button><button type="button" class="btn" data-yes>' + esc(yes) + '</button>',
      onOpen: function (panel) { $('[data-yes]', panel).addEventListener('click', function () { closeSheet(onYes); }); }
    });
  }

  /* ================= Профиль ================= */
  function vProfile() {
    var unread = unreadCount(), ready = S.bookings.filter(function (b) { return b.status === 'ready'; }).length;
    var html = topbar('Профиль', { noBack: true }) +
      '<div class="profile-head"><p class="label muted">' + prettyPhone(S.user.phone) + '</p>' +
      '<p class="balance-big"><span>' + fmt(S.points) + '</span><small>' + plural(S.points, 'балл', 'балла', 'баллов') + '</small></p>' +
      '<p class="small muted">= ' + money(ptsToMoney(S.points)) + ' скидки на Полке −40%</p>' +
      '<div class="btn-row mt-24"><a class="btn btn--outline" href="#/history">' + ic('history') + 'История</a><a class="btn" href="#/scan">' + ic('camera') + 'Сдать вещь</a></div></div>' +
      '<nav class="sec" aria-label="Разделы профиля"><div class="list list--black">' +
        rowLink('#/items', 'package', 'Сданные вещи', 'На этой неделе ' + Math.min(S.weekly.count, R.weeklyLimit) + ' из ' + R.weeklyLimit, String(S.items.length)) +
        rowLink('#/drops/mine', 'ticket', 'Мои брони', ready ? 'Готово к выдаче: ' + ready : 'Депозиты и статусы', String(S.bookings.length)) +
        rowLink('#/reserved', 'bookmark', 'Отложено на Полке', 'Бронь на 48 часов', String(S.reserved.length)) +
        rowLink('#/stores', 'map', 'Магазины', 'Карта и список · ' + D.stores.length + ' боксов', '') +
        rowLink('#/notifications', 'bell', 'Уведомления', unread ? 'Непрочитанных: ' + unread : 'Всё прочитано', '') +
        rowLink('#/settings', 'settings', 'Настройки', 'Уведомления, аккаунт', '') +
        rowLink('#/support', 'message', 'Поддержка', 'Вопросы и связь с нами', '') +
      '</div>' +
      '<a class="owner" href="#/exchange"><span><span class="row__title">Я владелец магазина</span><span class="row__sub">Обмен неликвидом между магазинами сети</span></span>' + ic('arrow-right') + '</a></nav>' +
      '<p class="small muted pad mt-32">StockSwap · демо-версия. Данные хранятся только на этом устройстве.</p>';
    return { title: 'Профиль', html: html, live: true };
  }
  function vHistory() {
    var earned = 0, spent = 0;
    S.history.forEach(function (h) {
      if (h.type === 'credit') earned += h.amount;
      else if (h.type === 'debit') spent += h.amount;
      else if (h.type === 'refund') spent -= h.amount;
    });
    spent = Math.max(0, spent);
    var html = topbar('История баллов', { back: 'profile' }) +
      '<div class="profile-head"><p class="label muted">Баланс</p><p class="balance-big"><span>' + fmt(S.points) + '</span><small>' + plural(S.points, 'балл', 'балла', 'баллов') + '</small></p>' +
      '<div class="kpis mt-24"><div class="kpi"><p class="label">Начислено</p><p class="kpi__val">+' + fmt(earned) + '</p></div><div class="kpi"><p class="label">Потрачено</p><p class="kpi__val">−' + fmt(spent) + '</p></div></div></div>' +
      '<div class="sec"><ul class="list list--black">' + S.history.map(function (h) {
        var plus = h.type !== 'debit';
        return '<li class="row"><span class="row__main"><span class="row__title">' + esc(h.title) + '</span><span class="row__sub">' + esc(h.note) + (h.note ? ' · ' : '') + dateLabel(h.at) + '</span></span>' +
          '<span class="row__end' + (plus ? ' row__end--black' : '') + '"><span class="vh">' + (plus ? 'Начислено' : 'Списано') + ' </span>' + (plus ? '+' : '−') + fmt(h.amount) + '</span></li>';
      }).join('') + '</ul>' +
      '<a class="btn btn--block mt-24" href="#/shelf">Потратить на Полке</a></div>';
    return { title: 'История баллов', html: html, live: true };
  }
  function itemStatus(it) {
    if (it.status === 'credited') return '<span class="status status--black">Баллы начислены</span>';
    if (it.status === 'accepted') return '<span class="status">Принято</span>';
    return '<span class="status status--grey">Ожидает проверки</span>';
  }
  function vItems() {
    var total = 0;
    S.items.forEach(function (it) { if (it.status === 'credited') total += it.points; });
    var html = topbar('Сданные вещи', { back: 'profile' }) +
      '<div class="pp"><div class="kpis"><div class="kpi"><p class="label">На этой неделе</p><p class="kpi__val">' + Math.min(S.weekly.count, R.weeklyLimit) + ' / ' + R.weeklyLimit + '</p></div>' +
      '<div class="kpi"><p class="label">Начислено</p><p class="kpi__val">' + fmt(total) + '</p></div></div>' +
      (S.items.length
        ? '<ul class="mt-16">' + S.items.map(function (it) {
            return '<li><a class="row" href="#/handover/' + it.id + '">' + thumb(it.photo) + '<span class="row__main"><span class="row__title">' + esc(it.category) + (it.brand ? ' · ' + esc(it.brand) : '') + '</span>' +
              '<span class="row__sub">' + esc(storeById(it.store).short) + ' · ' + dateLabel(it.at, false) + '</span><span class="d-block mt-8">' + itemStatus(it) + '</span></span>' +
              '<span class="row__end row__end--black">' + (it.status === 'credited' ? '+' : '') + fmt(it.points) + '</span></a></li>';
          }).join('') + '</ul>'
        : empty('Пока пусто', 'Сфотографируйте первую вещь — AI оценит её в баллы.', '', '')) +
      '<a class="btn btn--block mt-24" href="#/scan">' + ic('camera') + 'Сдать вещь</a></div>';
    return { title: 'Сданные вещи', html: html, live: true };
  }
  function vReserved() {
    var html = topbar('Отложено', { back: 'profile' }) +
      (S.reserved.length
        ? '<div class="pad">' + S.reserved.map(function (r) {
            var st = storeById(r.store);
            return '<article class="booking">' + thumb(r.img) + '<div><span class="status status--black">До ' + dayWord(r.until, true) + '</span><h2 class="pname booking__name">' + esc(r.name) + '</h2>' +
              '<p class="small muted">Размер ' + esc(r.size === 'ONE SIZE' ? 'один' : r.size) + ' · ' + esc(st.short) + '</p><p class="small mt-8">К оплате ' + money(r.pay) + (r.points ? ' · списано ' + pts(r.points) : '') + '</p>' +
              '<div class="btn-row mt-12"><button type="button" class="btn" data-code="' + r.itemId + '">' + ic('qr') + 'Код</button><button type="button" class="btn btn--outline" data-cancel="' + r.itemId + '">Отменить</button></div></div></article>';
          }).join('') + '</div>'
        : empty('Ничего не отложено', 'Отложите вещь с Полки — она будет ждать вас в магазине 48 часов.', '#/shelf', 'На Полку'));
    return {
      title: 'Отложено', html: html,
      mount: function (el, ctx) {
        ctx.on(el, 'click', function (e) {
          var c = e.target.closest('[data-code]'), x = e.target.closest('[data-cancel]');
          if (c) {
            var r = reservedFor(c.getAttribute('data-code')), st = storeById(r.store);
            codeSheet('Код брони', 'STOCKSWAP:RESERVE:' + r.id + ':' + r.code, r.code.slice(0, 3) + ' ' + r.code.slice(3), '<p class="small muted mt-16 center">' + esc(st.name) + ', ' + esc(st.spot) + '</p>');
          } else if (x) {
            var id = x.getAttribute('data-cancel'), rr = reservedFor(id);
            confirmSheet('Отменить бронь?', 'Вещь вернётся на Полку' + (rr && rr.points ? ', а ' + pts(rr.points) + ' — на ваш баланс.' : '.'), 'Отменить бронь', function () { cancelReserve(id); refresh(); });
          }
        });
      }
    };
  }

  /* ================= Магазины ================= */
  var storesMode = 'list';
  function vStores() {
    var list = D.stores.slice().sort(function (a, b) { return a.km - b.km; });
    var html = topbar('Магазины', { back: 'profile' }) +
      '<div class="pad mt-8"><p class="label muted">' + esc(D.cityMap.name) + '</p><p class="body mt-4">' + list.length + ' ' + plural(list.length, 'бокс', 'бокса', 'боксов') + ' приёма у касс торговых центров. Вещи принимаем в часы их работы.</p></div>' +
      '<div class="segment mt-16" role="group" aria-label="Вид"><button type="button" data-mode="list" aria-pressed="' + (storesMode === 'list') + '">' + 'Список</button><button type="button" data-mode="map" aria-pressed="' + (storesMode === 'map') + '">Карта</button></div>' +
      (storesMode === 'map'
        ? '<div class="mt-16"><iframe class="map-frame" title="Карта: ' + esc(D.cityMap.name) + '" src="https://www.openstreetmap.org/export/embed.html?bbox=' + D.cityMap.bbox + '&amp;layer=mapnik" loading="lazy" referrerpolicy="no-referrer"></iframe>' +
          '<p class="small muted pad mt-8">Карта © участники OpenStreetMap. Точный адрес бокса — по кнопке «Маршрут» в 2ГИС.</p></div>'
        : '') +
      '<div class="pad mt-8">' + list.map(function (s) {
        var os = openState(s);
        return '<article class="store-card"><div class="row-between"><h2 class="t-h3">' + esc(s.name) + '</h2>' + (s.isNew ? '<span class="badge badge--black">Новый</span>' : '<span class="small muted">' + kmFmt(s.km) + '</span>') + '</div>' +
          '<p class="body mt-8">' + esc(s.address) + '</p><p class="small muted mt-4">' + esc(s.spot) + ' · ежедневно ' + esc(s.hours) + '</p><p class="small mt-4">' + os.text + '</p>' +
          '<a class="btn btn--outline btn--block mt-16" href="' + routeUrl(s) + '" target="_blank" rel="noopener" aria-label="Маршрут в 2ГИС: ' + esc(s.name) + '">' + ic('route') + 'Маршрут</a></article>';
      }).join('') + '</div>';
    return {
      title: 'Магазины', html: html,
      mount: function (el, ctx) {
        ctx.on(el, 'click', function (e) {
          var m = e.target.closest('[data-mode]');
          if (m) { storesMode = m.getAttribute('data-mode'); refresh(); }
        });
      }
    };
  }

  /* ================= Уведомления ================= */
  function vNotifications() {
    var list = S.notifications.slice();
    var html = topbar('Уведомления', { back: 'home' }) +
      (list.length
        ? '<ul class="pad">' + list.map(function (n) {
            return '<li><a class="row" href="' + esc(n.href || '#/home') + '"><span class="row__dot' + (n.read ? ' row__dot--off' : '') + '" aria-hidden="true"></span>' +
              '<span class="row__main"><span class="row__title">' + (n.read ? '' : '<span class="vh">Новое: </span>') + esc(n.title) + '</span><span class="row__sub">' + esc(n.text) + '</span><span class="row__sub">' + dateLabel(n.at) + '</span></span>' + ic('chevron-right') + '</a></li>';
          }).join('') + '</ul>'
        : empty('Уведомлений нет', 'Здесь появятся новости о баллах, дропах и бронях.', '', ''));
    return {
      title: 'Уведомления', html: html,
      mount: function () {
        var changed = false;
        S.notifications.forEach(function (n) { if (!n.read) { n.read = true; changed = true; } });
        if (changed) save();
      }
    };
  }

  /* ================= Настройки ================= */
  var NOTIF = [['drops', 'Новые дропы', 'Когда открывается голосование'], ['threshold', 'Порог набран', 'Когда модель набирает брони'], ['points', 'Баллы начислены', 'После проверки сданной вещи'], ['shelf', 'Новое на Полке', 'Свежие вещи в магазинах Актобе']];
  function vSettings() {
    var html = topbar('Настройки', { back: 'profile' }) +
      '<div class="pp"><h2 class="label">Уведомления</h2><div class="list list--black mt-8">' + NOTIF.map(function (n) {
        return '<div class="switch-row"><span id="nl-' + n[0] + '"><span class="row__title">' + n[1] + '</span><span class="row__sub">' + n[2] + '</span></span>' +
          '<button type="button" class="switch" role="switch" aria-checked="' + !!S.notif[n[0]] + '" aria-labelledby="nl-' + n[0] + '" data-notif="' + n[0] + '"></button></div>';
      }).join('') + '</div>' +
      '<h2 class="label mt-40">Город</h2><div class="list list--black mt-8"><a class="row" href="#/stores">' + ic('pin') + '<span class="row__main"><span class="row__title">Актобе</span><span class="row__sub">' + D.stores.length + ' ' + plural(D.stores.length, 'бокс', 'бокса', 'боксов') + ' приёма · ежедневно 10:00–22:00</span></span>' + ic('chevron-right') + '</a></div>' +
      '<h2 class="label mt-40">Аккаунт</h2><div class="list list--black mt-8"><div class="row"><span class="row__main"><span class="row__title">Телефон</span><span class="row__sub">' + prettyPhone(S.user.phone) + '</span></span></div>' +
      '<button type="button" class="row" data-logout>' + ic('logout') + '<span class="row__main"><span class="row__title">Выйти</span></span></button></div>' +
      '<h2 class="label mt-40">Приложение</h2><div class="list list--black mt-8">' +
      (isStandalone() ? '' : '<button type="button" class="row" data-install>' + ic('download') + '<span class="row__main"><span class="row__title">Установить на телефон</span><span class="row__sub">Иконка на главном экране, работает без сети</span></span></button>') +
      '<button type="button" class="row" data-reset-demo>' + ic('refresh') + '<span class="row__main"><span class="row__title">Сбросить демо-данные</span><span class="row__sub">Баланс 1 800, история и брони по умолчанию</span></span></button></div>' +
      '<p class="small muted mt-24">StockSwap 1.0 · демо</p></div>';
    return {
      title: 'Настройки', html: html,
      mount: function (el, ctx) {
        ctx.on(el, 'click', function (e) {
          var n = e.target.closest('[data-notif]');
          if (n) {
            var k = n.getAttribute('data-notif');
            S.notif[k] = !S.notif[k];
            save();
            n.setAttribute('aria-checked', String(S.notif[k]));
            haptic();
            return;
          }
          if (e.target.closest('[data-logout]')) {
            confirmSheet('Выйти из аккаунта?', 'Баллы и брони сохранятся на этом устройстве. Чтобы вернуться, войдите по номеру ещё раз.', 'Выйти', function () {
              S.user = null;
              save();
              store.del(USER_KEY);
              go('login', { replace: true });
            });
            return;
          }
          if (e.target.closest('[data-reset-demo]')) {
            confirmSheet('Сбросить демо-данные?', 'Баланс, история, сданные вещи и брони вернутся к исходным. Вход сохранится.', 'Сбросить', function () {
              var keep = { user: S.user, city: S.city };
              S = D.seed(Date.now());
              S.onboarded = true;
              S.user = keep.user;
              S.city = keep.city;
              save();
              toast('Демо-данные сброшены', { icon: 'check' });
              go('home', { replace: true });
            });
          }
        });
      }
    };
  }

  /* ================= Поддержка ================= */
  function vSupport() {
    var cfg = D.config;
    var html = topbar('Поддержка', { back: 'profile' }) +
      '<div class="pp"><h2 class="t-h2">Частые вопросы</h2><div class="acc mt-16">' + D.faq.map(function (f, i) {
        return '<button type="button" class="acc__btn" aria-expanded="false" aria-controls="faq' + i + '" data-toggle>' + esc(f.q) + ic('chevron-down') + '</button>' +
          '<div class="collapse" id="faq' + i + '"><div class="acc__body"><p>' + esc(f.a) + '</p></div></div>';
      }).join('') + '</div>' +
      '<h2 class="t-h2 mt-40">Связаться с нами</h2><p class="body muted mt-8">Отвечаем ежедневно с 9:00 до 21:00.</p>' +
      '<div class="btn-stack mt-16"><a class="btn btn--block" href="tel:' + esc(cfg.supportPhone) + '">' + ic('phone') + 'Позвонить</a></div></div>';
    return { title: 'Поддержка', html: html };
  }

  /* ================= Обмен для владельцев магазинов ================= */
  var EX_TYPES = { transfer: 'Перевод', swap: 'Обмен', buy: 'Покупка' }, exSel = {};
  function exOffer(item, type) { for (var i = 0; i < item.offers.length; i++) if (item.offers[i].type === type) return item.offers[i]; return item.offers[0]; }
  function exBest(item) { for (var i = 0; i < item.offers.length; i++) if (item.offers[i].best) return item.offers[i]; return item.offers[0]; }
  function exShort(o) {
    for (var i = 0; i < D.stores.length; i++) {
      var st = D.stores[i];
      if (st.name === o.partner) return st.short;
      if (o.partner.slice(-st.name.length) === st.name) return 'Партнёр · ' + st.short;
    }
    return o.partner;
  }
  function exDetail(o) { return '<b>' + EX_TYPES[o.type] + ' · ' + esc(o.partner) + '.</b> ' + esc(o.note) + '. Шанс продажи — ' + o.chance + '%.'; }
  function vExchange() {
    var ex = D.exchange, totalQty = 0, doneQty = 0;
    ex.items.forEach(function (it) { totalQty += it.qty; if (S.exchange[it.id]) doneQty += it.qty; });
    var proj = Math.round(ex.illiquid - 8 * doneQty / totalQty);
    var html = topbar('Обмен', { back: 'profile' }) +
      '<div class="pp"><p class="label muted">Кабинет магазина · ' + esc(ex.store) + '</p><h2 class="t-h1 mt-8">Вещи лежат больше 90 дней</h2>' +
      '<p class="label live mt-16">' + ic('sparkles', 'ico--s') + 'Рекомендации AI</p><p class="body muted mt-4">AI нашёл, где на них есть спрос, и предлагает сделку: перевод в другой магазин сети, обмен или выкуп у магазина-партнёра.</p>' +
      '<div class="kpis mt-24"><div class="kpi"><p class="label">Неликвид</p><p class="kpi__val">' + ex.illiquid + '%' + (proj < ex.illiquid ? ic('arrow-right') + proj + '%' : '') + '</p></div>' +
      '<div class="kpi"><p class="label">Позиций · шт.</p><p class="kpi__val">' + ex.items.length + ' · ' + totalQty + '</p></div></div>' +
      '<div class="mt-16">' + ex.items.map(function (it) {
        var deal = S.exchange[it.id];
        var head = '<div class="ex__head">' + media(it.img, it.name, { sizes: '88px' }) + '<div><h3 class="pname">' + esc(it.name) + '</h3>' +
          '<p class="small muted mt-4">' + it.qty + ' шт. · ' + days(it.days) + ' без продаж</p><p class="price mt-4">' + money(it.price) + '</p></div></div>';
        if (deal) {
          var o = exOffer(it, deal.type);
          return '<article class="ex">' + head + '<p class="ex__done mt-16">' + ic('check') + 'Сделка подтверждена</p><p class="small">' + EX_TYPES[o.type] + ' · ' + esc(o.partner) + ' · шанс ' + o.chance + '%</p>' +
            '<button type="button" class="textbtn textbtn--u mt-8" data-ex-cancel="' + it.id + '">Отменить сделку</button></article>';
        }
        var sel = exSel[it.id] || exBest(it).type;
        return '<article class="ex">' + head +
          '<fieldset class="ex__offers"><legend class="vh">Варианты сделки: ' + esc(it.name) + '</legend>' + it.offers.map(function (o) {
            var on = o.type === sel;
            return '<label class="ex__offer' + (on ? ' is-checked' : '') + '"><input type="radio" class="vh" name="ex-' + it.id + '" value="' + o.type + '"' + (on ? ' checked' : '') + '>' +
              (o.best ? '<span class="ex__ai" title="Рекомендация AI">AI</span>' : '') + '<span class="label">' + EX_TYPES[o.type] + '</span><span class="small">' + esc(exShort(o)) + '</span><b>' + o.chance + '%</b></label>';
          }).join('') + '</fieldset>' +
          '<p class="ex__detail" data-ex-detail="' + it.id + '">' + exDetail(exOffer(it, sel)) + '</p>' +
          '<button type="button" class="btn btn--block" data-ex-confirm="' + it.id + '">Подтвердить сделку</button></article>';
      }).join('') + '</div></div>';
    return {
      title: 'Обмен', html: html,
      mount: function (el, ctx) {
        bindOpts(el, function (inp) {
          if (inp.name.indexOf('ex-') !== 0) return;
          var id = inp.name.slice(3), it = byId(ex.items, id);
          exSel[id] = inp.value;
          $('[data-ex-detail="' + id + '"]', el).innerHTML = exDetail(exOffer(it, inp.value));
        }, ctx);
        ctx.on(el, 'click', function (e) {
          var c = e.target.closest('[data-ex-confirm]'), x = e.target.closest('[data-ex-cancel]');
          if (c) {
            var id = c.getAttribute('data-ex-confirm'), it = byId(ex.items, id), o = exOffer(it, exSel[id] || exBest(it).type);
            openSheet({
              title: 'Подтвердить сделку?',
              html: '<dl class="list">' + kv('Вещь', esc(it.name)) + kv('Количество', it.qty + ' шт.') + kv('Тип', EX_TYPES[o.type]) + kv('Партнёр', esc(o.partner)) + kv('Шанс продажи', o.chance + '%', 'kv--total') + '</dl>' +
                '<p class="small muted mt-16">' + esc(o.note) + '. Партнёр получит запрос и ответит в течение дня.</p>',
              foot: '<button type="button" class="btn btn--outline" data-sheet-close>Назад</button><button type="button" class="btn" data-yes>Подтвердить</button>',
              onOpen: function (panel) {
                $('[data-yes]', panel).addEventListener('click', function () {
                  S.exchange[id] = { type: o.type, at: Date.now() };
                  save();
                  haptic('success');
                  closeSheet(function () { refresh(); toast('Сделка подтверждена', { icon: 'check' }); });
                });
              }
            });
          } else if (x) {
            delete S.exchange[x.getAttribute('data-ex-cancel')];
            save();
            refresh();
          }
        });
      }
    };
  }

  /* ================= Установка (PWA) ================= */
  var installEvt = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; });
  window.addEventListener('appinstalled', function () { installEvt = null; toast('Приложение установлено', { icon: 'check' }); });
  function isStandalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function openInstall() {
    if (isStandalone()) { toast('Приложение уже установлено', { icon: 'check' }); return; }
    var steps = isIOS()
      ? ['Откройте эту страницу в Safari', 'Нажмите «Поделиться» внизу экрана', 'Выберите «На экран „Домой“» и нажмите «Добавить»']
      : ['Откройте меню браузера — три точки справа вверху', 'Выберите «Установить приложение» или «Добавить на главный экран»', 'Подтвердите установку'];
    openSheet({
      title: 'Установить на телефон',
      html: '<p class="body muted">StockSwap откроется с иконки на главном экране — как обычное приложение, во весь экран и без сети.</p>' +
        '<ol class="olist mt-24">' + steps.map(function (s, i) { return '<li><span class="olist__n" aria-hidden="true">' + (i + 1) + '</span><span>' + s + '</span></li>'; }).join('') + '</ol>' +
        '<div class="mt-24" data-native hidden><button type="button" class="btn btn--block" data-native-btn>' + ic('download') + 'Установить</button></div>',
      onOpen: function (panel) {
        var box = $('[data-native]', panel);
        function sync() { box.hidden = !installEvt; }
        sync();
        var t = setInterval(function () { if (!panel.isConnected) { clearInterval(t); return; } sync(); }, 500);
        $('[data-native-btn]', panel).addEventListener('click', function () {
          if (!installEvt) return;
          var ev = installEvt;
          installEvt = null;
          ev.prompt();
          (ev.userChoice || Promise.resolve({})).then(function () { closeSheet(); }, function () { closeSheet(); });
        });
      }
    });
  }

  /* ================= Старт ================= */
  function start() {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    var wantInstall = /(^|[?&])install=1(&|$)/.test(location.search);
    if (wantInstall) {
      var h = parseHash();
      history.replaceState({ ss: 1, idx: 0 }, '', location.pathname + '#/' + h.key);
    } else if (!history.state || !history.state.ss) {
      history.replaceState({ ss: 1, idx: 0 }, '');
    }
    render();
    setInterval(function () {
      if (tickState() && cur && cur.res && cur.res.live && !sheetStack.length) refresh();
    }, 1000);
    if (wantInstall) setTimeout(openInstall, 500);
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      var hasController = !!navigator.serviceWorker.controller, reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        // Первый service worker просто берёт страницу под контроль.
        if (!hasController) { hasController = true; return; }
        // Вышла новая версия: перезагружаемся один раз, чтобы не работать на старом коде.
        if (reloaded) return;
        reloaded = true;
        location.reload();
      });
      var reg = function () {
        navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (r) {
          doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'visible') r.update().catch(function () {}); });
        }).catch(function () { /* без офлайна */ });
      };
      if (doc.readyState === 'complete') reg(); else window.addEventListener('load', reg);
    }
  }
  start();
})();
