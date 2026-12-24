/* خياط — فواتير الخياطة */
(function () {
  'use strict';

  var LS = 'khayyat_v1';
  var SIZES = {
    a4: { name: 'A4', page: 'A4 portrait' },
    a5: { name: 'A5', page: 'A5 portrait' },
    a4r: { name: 'حراري على A4', page: 'A4 portrait' },
    w10: { name: '٢٠×١٠ سم', page: '200mm 100mm' },
    thermal: { name: 'حراري 80مم', page: '80mm 140mm' }
  };

  var app = document.getElementById('app');
  var printRoot = document.getElementById('printRoot');
  var toastEl = document.getElementById('toast');
  var pageStyle = document.createElement('style');
  document.head.appendChild(pageStyle);

  if (window.AndroidPrint && window.AndroidPrint.print) {
    window.print = function () { window.AndroidPrint.print(); };
  }
  var S = load();
  var view = { name: 'list', id: null, size: 'a4', q: '', pin: '', uid: null, day: null, filter: 'all' };
  var toastTimer = null;
  var deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredPrompt = e; });

  /* ---------------- storage ---------------- */
  function defaults() {
    return {
      v: 1, counter: 0, invoices: [],
      users: [{ id: 'u_admin', name: 'المدير', pin: '1234', role: 'admin' }],
      session: null, days: {},
      settings: {
        shop: '', tailor: '', teacher: '', tech3: '', currency: 'ر.س',
        complaints: '0596636606',
        reviewUrl: 'https://share.google/6ANcbavH3m0291kUw',
        qr: true,
        a4rPos: 'top',
        calib: {
          a4: { x: 0, y: 0, k: 1, grid: false },
          a5: { x: 0, y: 0, k: 1, grid: false },
          a4r: { x: 0, y: 0, k: 1, grid: false },
          w10: { x: 0, y: 0, k: 1, grid: false },
          thermal: { x: 0, y: 0, k: 1, grid: false }
        }
      }
    };
  }
  function load() {
    try {
      var raw = localStorage.getItem(LS);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && Array.isArray(o.invoices)) {
          var d = defaults();
          o.settings = Object.assign(d.settings, o.settings || {});
          o.counter = Number(o.counter) || 0;
          o.invoices = o.invoices.filter(function (x) { return x && x.id; });
          if (!Array.isArray(o.users) || !o.users.length) {
            o.users = [{ id: 'u_admin', name: 'المدير', pin: '1234', role: 'admin' }];
          }
          if (!o.days || typeof o.days !== 'object') o.days = {};
          if (!o.session || !o.session.uid) o.session = null;
          o.invoices.forEach(function (x) {
            if (!x.pay) x.pay = 'cash';
            if (!x.designer && x.teacher) x.designer = x.teacher;
            if (!x.invDate && x.createdAt) x.invDate = String(x.createdAt).slice(0, 10);
          });
          return o;
        }
      }
    } catch (e) {}
    return defaults();
  }
  function persist() {
    try { localStorage.setItem(LS, JSON.stringify(S)); }
    catch (e) { toast('مش قادر أحفظ على الجهاز — المساحة ممكن تكون مليانة'); }
  }

  /* ---------------- طابعة الفواتير (برنامج سطح المكتب) ---------------- */
  var PRN_PORTS = [7788, 7789, 7790];
  var prnPort = 0;
  function prnFind() {
    if (prnPort) return Promise.resolve(prnPort);
    if (!window.fetch) return Promise.resolve(0);
    return new Promise(function (res) {
      var i = 0;
      (function next() {
        if (i >= PRN_PORTS.length) return res(0);
        var port = PRN_PORTS[i++];
        var done = false;
        var t = setTimeout(function () { if (!done) { done = true; next(); } }, 1200);
        fetch('http://127.0.0.1:' + port + '/ping', { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (j) {
            if (done) return;
            done = true; clearTimeout(t);
            if (j && j.app === 'fatoura') { prnPort = port; res(port); } else { next(); }
          })
          .catch(function () { if (done) return; done = true; clearTimeout(t); next(); });
      })();
    });
  }
  function prnSend(list) {
    var arr = (list || []).filter(function (x) { return x && x.id; }).slice(-500);
    if (!arr.length) return Promise.resolve({ ok: false, reason: 'empty' });
    return prnFind().then(function (port) {
      if (!port) return { ok: false, reason: 'noprinter' };
      return fetch('http://127.0.0.1:' + port + '/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoices: arr })
      }).then(function (r) { return r.json(); })
        .then(function (j) { return { ok: !!(j && j.ok), count: (j && j.saved) || 0 }; })
        .catch(function () { prnPort = 0; return { ok: false, reason: 'fail' }; });
    });
  }
  function prnPushOne(inv) {
    if (!inv || !inv.id) return;
    prnSend([inv]).catch(function () {});
  }

  /* ---------------- helpers ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function money(v) {
    return num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function cur() { return S.settings.currency || 'ر.س'; }
  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1), day = String(d.getDate());
    return d.getFullYear() + '-' + (m.length < 2 ? '0' + m : m) + '-' + (day.length < 2 ? '0' + day : day);
  }
  function pad2(n){ return (n<10?'0':'')+n; }
  function parseDate(str) {
    if (!str) return '';
    var s = String(str).trim().replace(/[.\-\s]/g, '/');
    var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) {
      var d8 = s.replace(/\D/g, '');
      if (d8.length === 8) m = [null, d8.substr(0, 2), d8.substr(2, 2), d8.substr(4, 4)];
    }
    if (!m) return '';
    var d = +m[1], mo = +m[2], y = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2200) return '';
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return '';
    return y + '-' + pad2(mo) + '-' + pad2(d);
  }
  function dateFieldHTML(id, label, iso) {
    return '<div class="field datef"><label for="' + id + '">' + label + '</label>' +
      '<div class="datewrap">' +
        '<span class="dtxt' + (iso ? '' : ' ph') + '" id="' + id + '_txt">' + (iso ? fmtDate(iso) : 'يوم/شهر/سنة') + '</span>' +
        '<input type="date" class="datenative" id="' + id + '" value="' + (iso || '') + '" aria-label="' + label + '">' +
      '</div>' +
      '<p class="dhint" id="' + id + '_h">' + (iso ? 'هجري: ' + hijri(iso) + ' هـ' : 'هجري: —') + '</p></div>';
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    var p = String(iso).split('-');
    if (p.length !== 3) return esc(iso);
    return p[2] + '/' + p[1] + '/' + p[0];
  }
  function gregToJD(y, m, d) {
    if (m < 3) { y -= 1; m += 12; }
    var a = Math.floor(y / 100), b = 2 - a + Math.floor(a / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524;
  }
  function hijriFallback(y, m, d) {
    var l = gregToJD(y, m, d) - 1948440 + 10632;
    var n = Math.floor((l - 1) / 10631);
    l = l - 10631 * n + 354;
    var j = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
            Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
    l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
        Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
    var hm = Math.floor((24 * l) / 709);
    var hd = l - Math.floor((709 * hm) / 24);
    var hy = 30 * n + j - 30;
    return { d: pad2(hd), m: pad2(hm), y: hy };
  }
  function hijriParts(iso) {
    var p = String(iso || '').split('-');
    if (p.length !== 3) return null;
    var y = +p[0], m = +p[1], d = +p[2];
    if (!y || !m || !d) return null;
    try {
      var f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn',
        { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
      var o = {};
      f.formatToParts(new Date(Date.UTC(y, m - 1, d, 12))).forEach(function (x) { o[x.type] = x.value; });
      var hy = parseInt(String(o.year).replace(/[^0-9]/g, ''), 10);
      var hd = parseInt(String(o.day).replace(/[^0-9]/g, ''), 10);
      var hm = parseInt(String(o.month).replace(/[^0-9]/g, ''), 10);
      if (hy && hd && hm) return { d: pad2(hd), m: pad2(hm), y: hy };
    } catch (e) {}
    return hijriFallback(y, m, d);
  }
  function hijri(iso) {
    var h = hijriParts(iso);
    return h ? (h.d + '/' + h.m + '/' + h.y) : '—';
  }
  function dateCell(iso) {
    if (!iso) return '<b class="dh">—</b>';
    return '<b class="dh">' + hijri(iso) + ' <i class="hs">هـ</i></b>' +
           '<span class="dg">' + fmtDate(iso) + ' م</span>';
  }
  function fmtStamp() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function uid() {
    return 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  }
  function getInv(id) {
    for (var i = 0; i < S.invoices.length; i++) if (S.invoices[i].id === id) return S.invoices[i];
    return null;
  }
  function maxSerial() {
    var m = 0;
    S.invoices.forEach(function (x) { if (num(x.serial) > m) m = num(x.serial); });
    return m;
  }
  function remaining(inv) {
    var paid = num(inv.deposit) + (inv.deliv ? num(inv.deliv.paid) : 0);
    return num(inv.total) - num(inv.discount) - paid;
  }
  function itemsTotal(items) {
    var t = 0;
    (items || []).forEach(function (it) { t += num(it.price) * num(it.qty); });
    return t;
  }
  /* المبلغ كتابة */
  var AR_ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة',
    'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  var AR_TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  var AR_HUND = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
  function arHundreds(n) {
    var parts = [];
    var h = Math.floor(n / 100), r = n % 100;
    if (h) parts.push(AR_HUND[h]);
    if (r) {
      if (r < 20) parts.push(AR_ONES[r]);
      else {
        var t = Math.floor(r / 10), o = r % 10;
        if (o) parts.push(AR_ONES[o] + ' و' + AR_TENS[t]);
        else parts.push(AR_TENS[t]);
      }
    }
    return parts.join(' و');
  }
  function arThousands(n) {
    if (n < 1000) return arHundreds(n);
    var th = Math.floor(n / 1000), rest = n % 1000;
    var head;
    if (th === 1) head = 'ألف';
    else if (th === 2) head = 'ألفان';
    else if (th <= 10) head = arHundreds(th) + ' آلاف';
    else head = arHundreds(th) + ' ألف';
    return rest ? head + ' و' + arHundreds(rest) : head;
  }
  function amtWords(v, unit) {
    var n = Math.round(num(v) * 100) / 100;
    var whole = Math.floor(n);
    var frac = Math.round((n - whole) * 100);
    var cur = unit || (S.settings.currency || 'ريال');
    var out = whole ? (arThousands(whole) + ' ' + cur) : '';
    if (frac) out += (out ? ' و' : '') + arHundreds(frac) + ' هللة';
    if (!out) out = 'صفر ' + cur;
    return out;
  }
  function normPhone(v) {
    var s = String(v || '').replace(/[^0-9]/g, '');
    if (s.indexOf('00966') === 0) s = s.slice(5);
    else if (s.indexOf('966') === 0) s = s.slice(3);
    if (s.length === 9 && s.charAt(0) === '5') s = '0' + s;
    return s;
  }
  function phoneOK(v) { return /^05[0-9]{8}$/.test(normPhone(v)); }
  function waPhone(v) {
    var s = normPhone(v);
    return '966' + s.slice(1);
  }
  function complaints() { return S.settings.complaints || '0596636606'; }
  function reviewUrl() { return S.settings.reviewUrl || 'https://share.google/6ANcbavH3m0291kUw'; }
  function buildMsg(inv) {
    var lines = [];
    lines.push(shopName() + ' — برنامج فاتورة');
    lines.push('فاتورة رقم ' + (inv.origNo || '—') + ' — سيريال #' + inv.serial);
    lines.push('التاريخ: ' + hijri(inv.invDate) + ' هـ (' + fmtDate(inv.invDate) + ' م)');
    if (inv.delivDate) lines.push('التسليم: ' + hijri(inv.delivDate) + ' هـ (' + fmtDate(inv.delivDate) + ' م)');
    lines.push('الإجمالي: ' + money(inv.total) + ' ' + cur());
    lines.push('العربون: ' + money(inv.deposit) + ' ' + cur());
    lines.push('المتبقي: ' + money(remaining(inv)) + ' ' + cur());
    lines.push('قيّمنا على جوجل: ' + reviewUrl());
    lines.push('للشكاوى وخدمة العملاء: ' + complaints());
    return lines.join('\n');
  }

  /* ---------------- top bar ---------------- */
  function topbar(right) {
    return '' +
      '<div class="topbar">' +
        '<div class="brand">' +
          '<div class="mark">' + needleSVG() + '</div>' +
          '<div><h1>برنامج فاتورة</h1><p>فواتير الخياطة</p></div>' +
        '</div>' +
        '<div class="sp"></div>' +
        (right || '') +
        (me() ? '<span class="who">' + esc(me().name) + '</span>' : '') +
        (me() ? '<button class="icon-btn" data-act="logout" title="خروج" aria-label="خروج">⏻</button>' : '') +
      '</div>';
  }
  function needleSVG() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M18.5 3.5 6 16"/><path d="M6 16l-1.6 4.4L8.8 19z"/><circle cx="15.6" cy="6.4" r="1.1"/><path d="M4 20c4-1 6-4 9-7"/></svg>';
  }

  /* ---------------- list ---------------- */
  function filtered() {
    var q = view.q.trim().toLowerCase();
    var arr = S.invoices.slice().sort(function (a, b) { return num(b.serial) - num(a.serial); });
    if (view.filter === 'open') arr = arr.filter(function (x) { return !isDelivered(x); });
    else if (view.filter === 'done') arr = arr.filter(function (x) { return isDelivered(x); });
    if (!q) return arr;
    return arr.filter(function (x) {
      return String(x.serial).indexOf(q) > -1 ||
        String(x.origNo || '').toLowerCase().indexOf(q) > -1 ||
        String(x.tailor || '').toLowerCase().indexOf(q) > -1 ||
        String(x.teacher || '').toLowerCase().indexOf(q) > -1 ||
        String(x.tech3 || '').toLowerCase().indexOf(q) > -1 ||
        String(x.phone || '').indexOf(q) > -1 ||
        String(x.invDate || '').indexOf(q) > -1;
    });
  }
  function dueTotal() {
    var t = 0;
    S.invoices.forEach(function (x) { t += remaining(x); });
    return t;
  }
  function cardHTML(inv) {
    var rem = remaining(inv);
    return '' +
      '<article class="card">' +
        '<div class="card-top">' +
          '<span class="badge">#' + esc(inv.serial) + '</span>' +
          (isDelivered(inv) ? '<span class="badge done">مسلَّمة</span>' : '') +
          '<span class="orig">أصلي: ' + esc(inv.origNo || '—') + '</span>' +
          '<span class="dates">فاتورة ' + hijri(inv.invDate) + ' هـ · تسليم ' + hijri(inv.delivDate) + ' هـ' +
            '<span class="dg2">' + fmtDate(inv.invDate) + ' · ' + fmtDate(inv.delivDate) + ' م</span></span>' +
        '</div>' +
        '<div class="card-body">' +
          '<div class="names">' +
            (inv.phone ? '<span>جوال الزبونة:</span> ' + esc(inv.phone) + ' ' : '') +
            (inv.cust ? '<span>الزبونة:</span> ' + esc(inv.cust) + ' ' : '') +
            (inv.by ? '<span>الموظف:</span> ' + esc(inv.by) + ' ' : '') +
            '<span>المصمم:</span> ' + esc(inv.designer || '—') +
            '<span>الخياط:</span> ' + esc(inv.tailor || '—') +
            '<span>الفني الثالث:</span> ' + esc(inv.tech3 || '—') +
          '</div>' +
          '<div class="money-row">' +
            '<span class="pill pay">' + payLabel(inv.pay) + '</span>' +
            '<span class="pill">الإجمالي <b>' + money(inv.total) + '</b></span>' +
            '<span class="pill">العربون <b>' + money(inv.deposit) + '</b></span>' +
            '<span class="pill due">المتبقي <b>' + money(rem) + '</b> ' + esc(cur()) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="card-actions">' +
          (isDelivered(inv)
            ? '<button class="btn ghost sm" data-act="dprint" data-id="' + inv.id + '">سند التسليم</button>'
            : '<button class="btn gold sm" data-act="deliv" data-id="' + inv.id + '">تسليم</button>') +
          '<button class="btn primary sm" data-act="print" data-id="' + inv.id + '">طباعة</button>' +
          '<button class="btn ghost sm" data-act="send" data-id="' + inv.id + '">إرسال للزبونة</button>' +
          (canEdit(inv) ? '<button class="btn ghost sm" data-act="edit" data-id="' + inv.id + '">تعديل</button>' : '') +
          (isAdmin() ? '<button class="btn danger sm" data-act="del" data-id="' + inv.id + '">حذف</button>' : '') +
        '</div>' +
      '</article>';
  }
  function listHTML() {
    var arr = filtered();
    if (!arr.length) {
      if (S.invoices.length) {
        return '<div class="empty"><div class="big">🔍</div><h3>مفيش فاتورة بالبحث ده</h3><p>جرّب السيريال أو رقم الفاتورة الأصلي أو اسم الخياط.</p></div>';
      }
      return '<div class="empty"><div class="big">🧵</div><h3>مفيش فواتير لسه</h3><p>اضغط «فاتورة جديدة» وابدأ. السيريال بيزيد لوحده ومش بيتكرر.</p></div>';
    }
    return '<div class="list pad-fabs">' + arr.map(cardHTML).join('') + '</div>';
  }
  function renderList() {
    app.innerHTML = topbar() +
      '<main class="wrap">' +
        '<div class="stats">' +
          '<div class="stat"><span>عدد الفواتير</span><b>' + S.invoices.length + '</b></div>' +
          '<div class="stat"><span>إجمالي المتبقي</span><b>' + money(dueTotal()) + ' <small>' + esc(cur()) + '</small></b></div>' +
        '</div>' +
        '<div class="seg filterseg" id="filterSeg">' +
          '<button data-filter="all" class="' + (view.filter === 'all' ? 'on' : '') + '">الكل</button>' +
          '<button data-filter="open" class="' + (view.filter === 'open' ? 'on' : '') + '">غير مسلَّمة</button>' +
          '<button data-filter="done" class="' + (view.filter === 'done' ? 'on' : '') + '">مسلَّمة</button>' +
        '</div>' +
        '<div class="row-btns" style="margin-bottom:10px"><button class="btn ghost" data-act="delivnew">تسليم برقم</button></div>' +
        '<div class="search"><span class="ico">🔍</span>' +
          '<input id="q" type="search" inputmode="search" placeholder="ابحث بالسيريال أو الرقم الأصلي أو الاسم أو الجوال" value="' + esc(view.q) + '"></div>' +
        '<div id="listBox">' + listHTML() + '</div>' +
        appFoot() +
      '</main>' +
      '<div class="fabs">' +
        '<button class="fab" id="newInv">＋ فاتورة جديدة</button>' +
        '<button class="fab gold" id="fabDeliv">تسليم</button>' +
      '</div>' +
      tabbar('list');

    var q = document.getElementById('q');
    q.addEventListener('input', function () {
      view.q = q.value;
      document.getElementById('listBox').innerHTML = listHTML();
    });
    document.getElementById('newInv').addEventListener('click', function () { openForm(null); });
    document.getElementById('fabDeliv').addEventListener('click', function () { view.name = 'deliv'; view.id = null; render(); });
    document.getElementById('filterSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-filter]');
      if (!b) return;
      view.filter = b.getAttribute('data-filter');
      render();
    });
  }

  /* ---------------- form ---------------- */
  function openForm(id) {
    if (id && !canEdit(getInv(id))) { toast('الفاتورة دي بتاعة موظف تاني — مش مسموح تعدّلها'); return; }
    view.name = 'form'; view.id = id || null; render();
  }
  function renderForm() {
    var inv = view.id ? getInv(view.id) : null;
    var isNew = !inv;
    var nextSerial = S.counter + 1;
    var v = inv || {
      serial: nextSerial, origNo: '', invDate: todayISO(), delivDate: '',
      designer: S.settings.designer || '', tailor: S.settings.tailor || '', tech3: S.settings.tech3 || '',
      cust: '', total: '', deposit: ''
    };

    app.innerHTML = topbar('<button class="icon-btn" id="back" aria-label="رجوع">✕</button>') +
      '<main class="wrap narrow">' +
        '<div class="card form">' +
          '<div class="hd"><h2>' + (isNew ? 'فاتورة جديدة' : 'تعديل فاتورة #' + esc(inv.serial)) + '</h2>' +
            '<p>' + (isNew ? 'السيريال بيتحسب لوحده: <b>#' + nextSerial + '</b>' : 'السيريال ثابت ومش بيتغير') + '</p></div>' +
          '<div class="form-grid">' +
            '<div class="field ro"><label>سيريال الفاتورة</label><input value="#' + esc(v.serial) + '" readonly tabindex="-1"></div>' +
            '<div class="field"><label for="f_orig">رقم الفاتورة الأصلي</label>' +
              '<input id="f_orig" inputmode="numeric" placeholder="الرقم اللي مكتوب في دفترك" value="' + esc(v.origNo) + '"></div>' +
            '<div class="field"><label for="f_cust">اسم الزبونة <b class="req">*</b></label>' +
              '<input id="f_cust" placeholder="اسم الزبونة" value="' + esc(v.cust || '') + '"></div>' +
            '<div class="field"><label for="f_phone">رقم الجوال (اختياري)</label>' +
              '<input id="f_phone" inputmode="tel" autocomplete="tel" placeholder="05xxxxxxxx" value="' + esc(v.phone || '') + '">' +
              '<p class="dhint" id="f_phone_h">' + (v.phone ? 'رقم صحيح: ' + esc(normPhone(v.phone)) : 'اكتب 10 أرقام تبدأ بـ 05') + '</p></div>' +
            '<div class="field ro"><label>تاريخ الفاتورة (تلقائي — يوم إنشاء الفاتورة)</label>' +
              '<input value="' + fmtDate(v.invDate || todayISO()) + '" readonly tabindex="-1">' +
              '<p class="dhint">هجري: ' + hijri(v.invDate || todayISO()) + ' هـ — مش بيتغير</p></div>' +
            dateFieldHTML('f_deliv', 'تاريخ الاستلام / التسليم', v.delivDate) +
            '<div class="field"><label for="f_designer">اسم المصمم (اختياري)</label>' +
              '<input id="f_designer" placeholder="اسم المصمم" value="' + esc(v.designer || '') + '"></div>' +
            '<div class="field"><label for="f_tailor">اسم الخياط (اختياري)</label>' +
              '<input id="f_tailor" placeholder="اسم الخياط" value="' + esc(v.tailor) + '"></div>' +
            '<div class="field"><label for="f_tech3">اسم الفني الثالث (اختياري)</label>' +
              '<input id="f_tech3" placeholder="اسم الفني الثالث" value="' + esc(v.tech3) + '"></div>' +
          '</div>' +
          '<div class="amounts">' +
            '<div class="field"><label for="f_total">إجمالي المبلغ (' + esc(cur()) + ')</label>' +
              '<input id="f_total" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" value="' + (v.total === '' ? '' : num(v.total)) + '"></div>' +
            '<div class="field"><label for="f_deposit">العربون (' + esc(cur()) + ')</label>' +
              '<input id="f_deposit" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" value="' + (v.deposit === '' ? '' : num(v.deposit)) + '"></div>' +
            '<div class="field"><label for="f_discount">الخصم (' + esc(cur()) + ')</label>' +
              '<input id="f_discount" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" value="' + (v.discount ? num(v.discount) : '') + '"></div>' +
            '<div class="field full"><label for="f_pay">طريقة الدفع (بتتجمع في اليومية)</label>' +
              '<select id="f_pay">' +
                '<option value="cash"' + ((v.pay || 'cash') === 'cash' ? ' selected' : '') + '>كاش</option>' +
                '<option value="net"' + (v.pay === 'net' ? ' selected' : '') + '>شبكة (مدى/بطاقة)</option>' +
                '<option value="transfer"' + (v.pay === 'transfer' ? ' selected' : '') + '>تحويل</option>' +
              '</select></div>' +
          '</div>' +
          '<div class="items-edit">' +
            '<div class="ie-head"><b>الأصناف</b><span>لو ضفت أصناف، الإجمالي بيتحسب منها تلقائي</span></div>' +
            '<div id="itemsBox"></div>' +
            '<button type="button" class="btn ghost sm" id="addItem">＋ إضافة صنف</button>' +
          '</div>' +
          '<div class="remaining-box"><span>المبلغ المتبقي</span><b id="remLive">' + money(0) + ' ' + esc(cur()) + '</b></div>' +
          '<div class="form-actions">' +
            '<button class="btn primary" id="saveBtn">' + (isNew ? 'حفظ الفاتورة' : 'حفظ التعديل') + '</button>' +
            '<button class="btn ghost" id="cancelBtn">رجوع</button>' +
          '</div>' +
        '</div>' +
      '</main>';

    ['f_deliv'].forEach(function (id) {
      var inp = document.getElementById(id);
      var txtEl = document.getElementById(id + '_txt');
      var hint = document.getElementById(id + '_h');
      function paint() {
        var iso = inp.value;
        txtEl.textContent = iso ? fmtDate(iso) : 'يوم/شهر/سنة';
        txtEl.className = 'dtxt' + (iso ? '' : ' ph');
        if (hint) hint.textContent = iso ? 'هجري: ' + hijri(iso) + ' هـ' : 'هجري: —';
      }
      inp.addEventListener('input', paint);
      inp.addEventListener('change', paint);
      paint();
    });
    var phEl = document.getElementById('f_phone'), phHint = document.getElementById('f_phone_h');
    if (phEl && phHint) phEl.addEventListener('input', function () {
      var n = normPhone(phEl.value);
      phHint.textContent = !n ? 'اكتب 10 أرقام تبدأ بـ 05' : (phoneOK(n) ? 'رقم صحيح: ' + n : 'لسه ناقص أو مش صحيح (' + n.length + ' رقم)');
    });

    var totalEl = document.getElementById('f_total');
    var depEl = document.getElementById('f_deposit');
    var discEl = document.getElementById('f_discount');
    var itemsBox = document.getElementById('itemsBox');
    function itemRow(it) {
      it = it || { name: '', price: '', qty: 1 };
      var row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = '<input class="it-name" placeholder="الصنف" value="' + esc(it.name || '') + '">' +
        '<input class="it-price" type="number" inputmode="decimal" step="0.01" min="0" placeholder="السعر" value="' + (it.price === '' ? '' : num(it.price)) + '">' +
        '<input class="it-qty" type="number" inputmode="numeric" step="1" min="1" placeholder="الكمية" value="' + (it.qty === '' ? 1 : num(it.qty)) + '">' +
        '<button type="button" class="btn danger sm it-del">×</button>';
      row.querySelector('.it-del').addEventListener('click', function () { row.remove(); live(); });
      ['input'].forEach(function (ev) {
        row.querySelectorAll('input').forEach(function (inp) { inp.addEventListener(ev, live); });
      });
      return row;
    }
    (v.items || []).forEach(function (it) { itemsBox.appendChild(itemRow(it)); });
    document.getElementById('addItem').addEventListener('click', function () {
      itemsBox.appendChild(itemRow(null));
      var rows = itemsBox.querySelectorAll('.item-row');
      var last = rows[rows.length - 1];
      if (last) last.querySelector('.it-name').focus();
    });
    function readItems() {
      var out = [];
      itemsBox.querySelectorAll('.item-row').forEach(function (r) {
        var nm = r.querySelector('.it-name').value.trim();
        var pr = num(r.querySelector('.it-price').value);
        var qt = num(r.querySelector('.it-qty').value) || 1;
        if (nm || pr) out.push({ name: nm, price: pr, qty: qt });
      });
      return out;
    }
    function live() {
      var items = readItems();
      if (items.length) {
        totalEl.value = itemsTotal(items).toFixed(2);
        totalEl.readOnly = true;
      } else {
        totalEl.readOnly = false;
      }
      var left = num(totalEl.value) - num(discEl ? discEl.value : 0) - num(depEl.value);
      document.getElementById('remLive').textContent = money(left) + ' ' + cur();
    }
    totalEl.addEventListener('input', live);
    depEl.addEventListener('input', live);
    if (discEl) discEl.addEventListener('input', live);
    live();

    document.getElementById('back').addEventListener('click', backToList);
    document.getElementById('cancelBtn').addEventListener('click', backToList);
    document.getElementById('saveBtn').addEventListener('click', function () {
      var data = {
        origNo: document.getElementById('f_orig').value.trim(),
        delivDate: document.getElementById('f_deliv').value || '',
        designer: document.getElementById('f_designer').value.trim(),
        tailor: document.getElementById('f_tailor').value.trim(),
        tech3: document.getElementById('f_tech3').value.trim(),
        cust: document.getElementById('f_cust').value.trim(),
        phone: normPhone(document.getElementById('f_phone').value),
        pay: document.getElementById('f_pay').value || 'cash',
        items: readItems(),
        discount: num(discEl ? discEl.value : 0),
        total: num(totalEl.value),
        deposit: num(depEl.value)
      };
      var rawPhone = document.getElementById('f_phone').value.trim();
      if (!data.cust) {
        toast('اسم الزبونة مطلوب');
        document.getElementById('f_cust').focus();
        return;
      }
      if (rawPhone && !phoneOK(rawPhone)) {
        toast('جوال الزبونة لازم 10 أرقام تبدأ بـ 05');
        document.getElementById('f_phone').focus();
        return;
      }
      data.invDate = isNew ? todayISO() : (inv.invDate || todayISO());
      if (!totalEl.value.trim() && !data.deposit) {
        toast('اكتب إجمالي المبلغ الأول');
        totalEl.focus();
        return;
      }
      var saved;
      if (isNew) {
        saved = Object.assign({ id: uid(), serial: S.counter + 1, createdAt: new Date().toISOString(), by: (me() || {}).name || '' }, data);
        S.counter = saved.serial;
        S.invoices.push(saved);
      } else {
        Object.assign(inv, data);
        saved = inv;
      }
      persist();
      prnPushOne(saved);
      view.name = 'preview'; view.id = saved.id; view.size = 'a4';
      render();
      toast('تم الحفظ — سيريال #' + saved.serial);
    });
  }
  function backToList() { view.name = 'list'; view.id = null; render(); }

  /* ---------------- sheets ---------------- */
  function shopName() { return S.settings.shop || 'خياط'; }
  function wideSheet(inv, size) {
    var c = cur();
    return '' +
      '<div class="sheet ' + size + '">' +
        '<div class="sh-head">' +
          '<div>' +
            '<div class="sh-shop">' + esc(shopName()) + '</div>' +
            '<div class="sh-sub">فاتورة خياطة</div>' +
          '</div>' +
          '<div class="sh-serial"><div class="lbl">رقم الفاتورة</div><div class="num">#' + esc(invNo(inv)) + '</div>' +
            '<div class="sn">' + snLine(inv) + '</div></div>' +
        '</div>' +
        '<div class="sh-meta">' +
          '<div class="sh-box"><span>اسم الزبونة</span><b>' + esc(inv.cust || '—') + '</b></div>' +
          '<div class="sh-box"><span>رقم الجوال</span><b>' + esc(inv.phone || '—') + '</b></div>' +
        '</div>' +
        '<div class="sh-meta" style="grid-template-columns:repeat(2,minmax(0,1fr))">' +
          '<div class="sh-box"><span>تاريخ الفاتورة</span>' + dateCell(inv.invDate) + '</div>' +
          '<div class="sh-box"><span>' + (isDelivered(inv) ? 'تاريخ التسليم الفعلي' : 'تاريخ الاستلام / التسليم') + '</span>' +
            dateCell(isDelivered(inv) ? delivInfo(inv).date : inv.delivDate) + '</div>' +
        '</div>' +
        '<div class="sh-staff">' +
          '<div class="sh-box"><span>اسم المصمم</span><b>' + esc(inv.designer || '—') + '</b></div>' +
          '<div class="sh-box"><span>اسم الخياط</span><b>' + esc(inv.tailor || '—') + '</b></div>' +
          '<div class="sh-box"><span>اسم الفني الثالث</span><b>' + esc(inv.tech3 || '—') + '</b></div>' +
        '</div>' +
        ((inv.items && inv.items.length) ? '<table class="sh-items"><thead><tr><th>م</th><th>الصنف</th><th>سعر الوحدة</th><th>الكمية</th><th>الإجمالي</th></tr></thead><tbody>' +
          inv.items.map(function (it, i) {
            return '<tr><td>' + (i + 1) + '</td><td class="nm">' + esc(it.name || '') + '</td><td>' + money(it.price) +
              '</td><td>' + num(it.qty) + '</td><td>' + money(num(it.price) * num(it.qty)) + '</td></tr>';
          }).join('') + '</tbody></table>' : '') +
        '<table class="sh-amt">' +
          '<tr><th>إجمالي المبلغ</th><td>' + money(inv.total) + ' ' + esc(c) + '</td></tr>' +
          (num(inv.discount) ? '<tr><th>الخصم</th><td>' + money(inv.discount) + ' ' + esc(c) + '</td></tr>' : '') +
          '<tr><th>مبلغ العربون</th><td>' + money(inv.deposit) + ' ' + esc(c) + '</td></tr>' +
          '<tr class="due"><th>المبلغ المتبقي</th><td>' + money(remaining(inv)) + ' ' + esc(c) + '</td></tr>' +
          '<tr class="words"><th>المبلغ كتابة</th><td>' + esc(amtWords(inv.total - num(inv.discount))) + '</td></tr>' +
        '</table>' +
        (S.settings.terms ? '<div class="sh-terms">' + esc(S.settings.terms) + '</div>' : '') +
        '<div class="sh-foot"><span>' + esc(shopName()) + '</span>' +
          '<span>للشكاوى وخدمة العملاء: ' + esc(complaints()) + '</span>' +
          '<span>طُبعت في ' + fmtStamp() + '</span>' +
          (S.settings.qr ? '<img class="sh-qr" src="review-qr.svg" alt="QR">' : '') + '</div>' +
      '</div>';
  }
  function a4ReceiptSheet(inv) {
    var t = thermalSheet(inv).replace(/^\s*<div class="sheet thermal">/, '<div class="sheet thermal a4r-col">');
    var qr = S.settings.qr
      ? '<div class="a4r-qrin"><img src="review-qr.svg" alt="QR"><div class="a4r-qcap">امسح الكود وقيّمنا على جوجل</div></div>'
      : '';
    return '<div class="a4r-wrap">' + t.replace(/<\/div>\s*$/, qr + '</div>') + '</div>';
  }
  function thermalSheet(inv) {
    var c = cur();
    function line(label, val) {
      return '<div class="th-line"><span>' + label + '</span><b>' + esc(val || '—') + '</b></div>';
    }
    function dateLine(label, iso) {
      if (!iso) return '<div class="th-line"><span>' + label + '</span><b>—</b></div>';
      return '<div class="th-line"><span>' + label + '</span><b class="dh">' + hijri(iso) +
        ' <i class="hs">هـ</i><span class="dg">' + fmtDate(iso) + ' م</span></b></div>';
    }
    return '' +
      '<div class="sheet thermal">' +
        '<div class="th-shop">' + esc(shopName()) + '</div>' +
        '<div class="th-sub">فاتورة خياطة</div>' +
        '<hr class="th-hr">' +
        '<div class="th-serial"><div class="lbl">رقم الفاتورة</div><div class="num">#' + esc(invNo(inv)) + '</div>' +
          '<div class="sn">' + snLine(inv) + '</div></div>' +
        line('اسم الزبونة', inv.cust) +
        (inv.phone ? line('رقم الجوال', inv.phone) : '') +
        dateLine('تاريخ الفاتورة', inv.invDate) +
        dateLine(isDelivered(inv) ? 'تاريخ التسليم الفعلي' : 'تاريخ الاستلام / التسليم', isDelivered(inv) ? delivInfo(inv).date : inv.delivDate) +
        '<hr class="th-hr">' +
        (inv.designer ? line('اسم المصمم', inv.designer) : '') +
        (inv.tailor ? line('اسم الخياط', inv.tailor) : '') +
        (inv.tech3 ? line('اسم الفني الثالث', inv.tech3) : '') +
        ((inv.items && inv.items.length) ? '<hr class="th-hr">' + inv.items.map(function (it) {
          return '<div class="th-line"><span>' + esc(it.name || '') + ' ×' + num(it.qty) + '</span><b>' + money(num(it.price) * num(it.qty)) + '</b></div>';
        }).join('') : '') +
        '<hr class="th-hr">' +
        '<div class="th-amt">' +
          '<div class="th-line total"><span>الإجمالي</span><b>' + money(inv.total) + ' ' + esc(c) + '</b></div>' +
          (num(inv.discount) ? '<div class="th-line"><span>الخصم</span><b>' + money(inv.discount) + ' ' + esc(c) + '</b></div>' : '') +
          '<div class="th-line"><span>المدفوع / العربون</span><b>' + money(inv.deposit) + ' ' + esc(c) + '</b></div>' +
          '<div class="th-line due"><span>المتبقي</span><b>' + money(remaining(inv)) + ' ' + esc(c) + '</b></div>' +
        '</div>' +
        '<div class="th-words">المبلغ كتابة: ' + esc(amtWords(inv.total - num(inv.discount))) + '</div>' +
        (S.settings.terms ? '<div class="th-terms">' + esc(S.settings.terms) + '</div>' : '') +
        '<div class="th-thanks">شكراً لتعاملكم</div>' +
        '<div class="th-comp">للشكاوى وخدمة العملاء: ' + esc(complaints()) + '</div>' +
      '</div>';
  }
  function w10Sheet(inv) {
    var c = cur(), st = S.settings;
    var items = inv.items || [];
    var rows = items.map(function (it, i) {
      return '<tr><td>' + (i + 1) + '</td><td class="nm">' + esc(it.name || '') + '</td>' +
        '<td>' + money(it.price) + '</td><td>' + num(it.qty) + '</td>' +
        '<td>' + money(num(it.price) * num(it.qty)) + '</td></tr>';
    }).join('');
    var blanks = '';
    for (var i = items.length; i < 4; i++) blanks += '<tr><td>' + (i + 1) + '</td><td class="nm"></td><td></td><td></td><td></td></tr>';
    var disc = num(inv.discount);
    var paid = num(inv.deposit) + (inv.deliv ? num(inv.deliv.paid) : 0);
    return '' +
      '<div class="w10">' +
        '<div class="w10-head">' +
          '<div class="w10-r">' +
            '<div class="w10-shop">' + esc(shopName()) + '</div>' +
            '<div class="w10-tag">' + esc(st.tagline || 'خياطة وتصميم أزياء — تجزئة وجملة') + '</div>' +
            '<div class="w10-branch">' + esc(st.branch || '') + '</div>' +
          '</div>' +
          '<div class="w10-m">' +
            '<div class="w10-inv">فاتورة <b>' + esc(invNo(inv)) + '</b></div>' +
            '<div class="w10-sn">سيريال البرنامج: ' + esc(inv.serial) + '</div>' +
            '<div class="w10-date">' + hijri(inv.invDate) + ' هـ</div>' +
            '<div class="w10-date2">' + fmtDate(inv.invDate) + ' م — ' + esc(inv.createdAt ? new Date(inv.createdAt).toTimeString().slice(0, 5) : '') + '</div>' +
          '</div>' +
          '<div class="w10-l">' +
            (st.phone1 ? '<div>ج / ' + esc(st.phone1) + '</div>' : '') +
            (st.phone2 ? '<div>ت / ' + esc(st.phone2) + '</div>' : '') +
            (st.cr ? '<div>س.ت: ' + esc(st.cr) + '</div>' : '') +
            (st.vat ? '<div>الرقم الضريبي: ' + esc(st.vat) + '</div>' : '') +
          '</div>' +
        '</div>' +
        '<div class="w10-cust">' +
          '<span>اسم العميل: <b>' + esc(inv.cust || '—') + '</b></span>' +
          '<span>جوال: <b>' + esc(inv.phone || '—') + '</b></span>' +
          '<span>التسليم: <b>' + (inv.delivDate ? hijri(inv.delivDate) + ' هـ' : '—') + '</b></span>' +
          '<span>الموظف: <b>' + esc(inv.by || '—') + '</b></span>' +
        '</div>' +
        '<table class="w10-items">' +
          '<thead><tr><th>م</th><th>الصنف</th><th>سعر الوحدة</th><th>الكمية</th><th>الإجمالي</th></tr></thead>' +
          '<tbody>' + (rows + blanks) + '</tbody>' +
        '</table>' +
        '<div class="w10-tot">' +
          '<span>الإجمالي: <b>' + money(inv.total) + '</b></span>' +
          '<span>الخصم: <b>' + money(disc) + '</b></span>' +
          '<span>المدفوع: <b>' + money(paid) + '</b></span>' +
          '<span class="due">الباقي: <b>' + money(remaining(inv)) + '</b></span>' +
        '</div>' +
        '<div class="w10-words">المبلغ كتابة: <b>' + esc(amtWords(inv.total - disc)) + '</b></div>' +
        '<div class="w10-terms">' + esc(st.terms || 'هام: يلزم على الزبونة قراءة التعليمات في خلف الفاتورة والموافقة والتوقيع عليها — الأسعار تشمل ضريبة القيمة المضافة.') + '</div>' +
      '</div>';
  }

  var PAGE_DIMS = { a4: [210, 297], a5: [148, 210], a4r: [210, 297], thermal: [80, 140], w10: [200, 100] };
  function paperDims(size) {
    return PAGE_DIMS[size] || [210, 297];
  }
  function pageSizeFor(size) {
    return (SIZES[size] && SIZES[size].page) || 'A4 portrait';
  }
  function ensureCalib() {
    if (!S.settings.calib) S.settings.calib = {};
    ['a4', 'a5', 'a4r', 'thermal', 'w10'].forEach(function (k) {
      var c = S.settings.calib[k] || {};
      S.settings.calib[k] = { x: num(c.x), y: num(c.y), k: c.k ? num(c.k) : 1, grid: !!c.grid };
    });
  }
  function calibFor(size) { ensureCalib(); return S.settings.calib[size]; }
  function gridHTML(size) {
    var d = paperDims(size), w = d[0], h = d[1], out = '', i;
    for (i = 10; i < w; i += 10) out += '<i class="v" style="left:' + i + 'mm"></i>';
    for (i = 10; i < h; i += 10) out += '<i class="h" style="top:' + i + 'mm"></i>';
    for (i = 20; i < w; i += 20) out += '<b style="left:' + (i + 0.6) + 'mm;top:0.8mm">' + i + '</b>';
    for (i = 20; i < h; i += 20) out += '<b style="right:0.6mm;top:' + (i + 0.2) + 'mm">' + i + '</b>';
    return '<div class="gridlayer">' + out + '</div>';
  }
  function sheetFor(inv, size) {
    var c = calibFor(size);
    var inner;
    if (size === 'w10') {
      inner = w10Sheet(inv);
    } else if (size === 'a4r') {
      inner = a4ReceiptSheet(inv);
    } else {
      var html = size === 'thermal' ? thermalSheet(inv) : wideSheet(inv, size);
      inner = html.replace(/^\s*<div class="sheet [^"]*">/, '').replace(/<\/div>\s*$/, '');
    }
    var style = '--dx:' + c.x + 'mm;--dy:' + c.y + 'mm;--k:' + c.k;
    var grid = c.grid ? gridHTML(size) : '';
    var cls = size + (size === 'a4r' && (S.settings.a4rPos === 'center') ? ' pos-center' : '');
    return '<div class="sheet ' + cls + '" style="' + style + '">' + grid +
      '<div class="sheet-in">' + inner + '</div></div>';
  }

  /* تصغير تلقائي لقيمة الخانة لو أطول من عرضها */
  function fitBoxes(root) {
    if (!root) return;
    var els = root.querySelectorAll('.sh-box b, .th-line b, .sh-box .dg');
    Array.prototype.forEach.call(els, function (el) {
      el.style.fontSize = '';
      var base = parseFloat(getComputedStyle(el).fontSize) || 0;
      if (!base) return;
      var min = base * 0.55, guard = 0;
      while (el.scrollWidth > el.clientWidth + 1 && guard < 16) {
        var cur = parseFloat(getComputedStyle(el).fontSize) || base;
        var next = Math.max(min, cur * 0.94);
        el.style.fontSize = next + 'px';
        if (next <= min) break;
        guard++;
      }
    });
  }
  /* ---------------- preview ---------------- */
  function renderPreview() {
    var inv = getInv(view.id);
    if (!inv) { backToList(); return; }
    var tabs = '';
    Object.keys(SIZES).forEach(function (k) {
      tabs += '<button data-size="' + k + '" class="' + (view.size === k ? 'on' : '') + '">' + SIZES[k].name + '</button>';
    });
    app.innerHTML = topbar('<button class="icon-btn" id="back" aria-label="رجوع">✕</button>') +
      '<main class="wrap">' +
        '<div class="pv-head">' +
          '<div class="seg" id="seg">' + tabs + '</div>' +
        '</div>' +
        '<p class="pv-note">معاينة الطباعة، سيريال #' + esc(inv.serial) + '. اختار المقاس وبعدها «طباعة».<br>' +
          'في نافذة الطباعة: الهوامش <b>بلا (None)</b>، المقياس <b>100%</b>، وشغّل <b>رسومات الخلفية</b> لو ظهر الخيار. ولو الورق مطبوع جاهز، اضبط المحاذاة من «معايرة الطباعة».</p>' +
        '<div class="pv-stage"><div class="pv-inner" id="pvInner">' + sheetFor(inv, view.size) + '</div></div>' +
        '<div class="pv-actions">' +
          '<button class="btn primary" id="printBtn">طباعة ' + SIZES[view.size].name + '</button>' +
          '<button class="btn ghost" id="calibBtn">معايرة الطباعة</button>' +
          '<button class="btn ghost" id="editBtn">تعديل</button>' +
          '<button class="btn ghost" id="listBtn">كل الفواتير</button>' +
        '</div>' +
      '</main>';

    fitBoxes(document.getElementById('pvInner'));
    fitSheet();
    document.getElementById('seg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-size]');
      if (!b) return;
      view.size = b.getAttribute('data-size');
      renderPreview();
    });
    document.getElementById('back').addEventListener('click', backToList);
    document.getElementById('listBtn').addEventListener('click', backToList);
    document.getElementById('editBtn').addEventListener('click', function () { openForm(inv.id); });
    document.getElementById('calibBtn').addEventListener('click', function () { view.name = 'calib'; render(); });
    document.getElementById('printBtn').addEventListener('click', function () { doPrint(inv); });
  }
  function fitSheet() {
    var stage = document.querySelector('.pv-stage');
    var inner = document.getElementById('pvInner');
    if (!stage || !inner) return;
    var sheet = inner.querySelector('.sheet');
    if (!sheet) return;
    sheet.style.transform = 'none';
    inner.style.height = 'auto';
    inner.style.width = 'auto';
    var avail = stage.clientWidth - 24;
    var w = sheet.offsetWidth, h = sheet.offsetHeight;
    if (!w) return;
    var sc = Math.min(1, avail / w);
    sheet.style.transform = 'scale(' + sc + ')';
    inner.style.height = Math.ceil(h * sc) + 'px';
    inner.style.width = Math.ceil(w * sc) + 'px';
  }
  function applyPageSize(size) {
    pageStyle.textContent = '@page{size:' + pageSizeFor(size) + ';margin:0}';
    if (size !== 'thermal') return;
    var sh = printRoot.querySelector('.sheet.thermal');
    if (!sh) return;
    var h = Math.max(60, Math.ceil(sh.offsetHeight * 25.4 / 96) + 1);
    pageStyle.textContent = '@page{size:80mm ' + h + 'mm;margin:0}';
  }
  function printHTML(html, size) {
    pageStyle.textContent = '@page{size:' + pageSizeFor(size) + ';margin:0}';
    printRoot.innerHTML = html;
    fitBoxes(printRoot);
    applyPageSize(size);
    setTimeout(function () { window.print(); }, 150);
  }
  function doPrint(inv) { printHTML(sheetFor(inv, view.size), view.size); }
  window.addEventListener('afterprint', function () { printRoot.innerHTML = ''; });
  window.addEventListener('resize', fitSheet);


  /* ---------------- print calibration ---------------- */
  function sampleInvoice() {
    var arr = S.invoices.slice().sort(function (a, b) { return num(b.serial) - num(a.serial); });
    if (arr.length) return arr[0];
    return {
      serial: 1, origNo: '1204', invDate: todayISO(), delivDate: '',
      tailor: S.settings.tailor || 'اسم الخياط',
      teacher: S.settings.teacher || 'اسم المعلم',
      tech3: S.settings.tech3 || 'الفني الثالث',
      total: 1250, deposit: 500
    };
  }
  function calibRow(label, rangeId, numId, val, step) {
    return '<div class="calrow"><label>' + label + '</label>' +
      '<input type="range" id="' + rangeId + '" min="-40" max="40" step="' + step + '" value="' + val + '">' +
      '<input type="number" id="' + numId + '" min="-40" max="40" step="' + step + '" value="' + val + '">' +
      '<span>مم</span></div>';
  }
  function renderCalib() {
    var size = view.size || 'a4';
    var c = calibFor(size);
    var tabs = '';
    Object.keys(SIZES).forEach(function (k) {
      tabs += '<button data-size="' + k + '" class="' + (size === k ? 'on' : '') + '">' + SIZES[k].name + '</button>';
    });
    app.innerHTML = topbar('<button class="icon-btn" id="back" aria-label="رجوع">✕</button>') +
      '<main class="wrap">' +
        '<div class="sect"><h3>معايرة الطباعة</h3><div class="body">' +
          '<div class="seg" id="cseg" style="margin-bottom:14px">' + tabs + '</div>' +
          calibRow('إزاحة أفقية', 'cx', 'cxn', c.x, '0.5') +
          calibRow('إزاحة رأسية', 'cy', 'cyn', c.y, '0.5') +
          '<div class="calrow"><label>حجم الخط</label>' +
            '<input type="range" id="ck" min="60" max="140" step="1" value="' + Math.round(c.k * 100) + '">' +
            '<span id="ckv" style="min-width:56px;text-align:center">' + Math.round(c.k * 100) + '%</span></div>' +
          '<label class="chk"><input type="checkbox" id="cgrid"' + (c.grid ? ' checked' : '') + '> طباعة شبكة معايرة (خط كل 10 مم)</label>' +
          (size === 'a4r' ? '<div class="seg" id="cpos" style="margin-top:10px">' +
            '<button data-pos="top" class="' + (S.settings.a4rPos === 'center' ? '' : 'on') + '">الإيصال فوق</button>' +
            '<button data-pos="center" class="' + (S.settings.a4rPos === 'center' ? 'on' : '') + '">الإيصال وسط</button>' +
          '</div>' : '') +
          '<p class="note">اطبع ورقة عادية بالشبكة، حطها فوق الورق المطبوع، وقيس الفرق. بعدها عدّل الإزاحة لحد ما الكلام يقع جوه الخانات.</p>' +
        '</div></div>' +
        '<div class="pv-stage"><div class="pv-inner" id="pvInner">' + sheetFor(sampleInvoice(), size) + '</div></div>' +
        '<p class="pv-note">في نافذة الطباعة: الهوامش <b>بلا (None)</b>، المقياس <b>100%</b>، وشغّل <b>رسومات الخلفية</b> لو محتاج الشبكة تطلع. لو الورق مطبوع جاهز، اختار نفس مقاس الورقة من إعدادات الطابعة.</p>' +
        '<div class="pv-actions">' +
          '<button class="btn primary" id="cPrint">طباعة تجريبية</button>' +
          '<button class="btn ghost" id="cSave">حفظ</button>' +
        '</div>' +
      '</main>';
    fitBoxes(document.getElementById('pvInner'));
    fitSheet();
    function refresh() {
      var box = document.getElementById('pvInner');
      box.innerHTML = sheetFor(sampleInvoice(), view.size);
      fitBoxes(box);
      fitSheet();
    }
    function bindNum(rangeId, numId, key) {
      var r = document.getElementById(rangeId), n = document.getElementById(numId);
      function apply(v) {
        v = Math.max(-40, Math.min(40, num(v)));
        calibFor(view.size)[key] = v;
        r.value = v; n.value = v;
        refresh();
      }
      r.addEventListener('input', function () { apply(r.value); });
      n.addEventListener('change', function () { apply(n.value); });
    }
    bindNum('cx', 'cxn', 'x');
    bindNum('cy', 'cyn', 'y');
    document.getElementById('ck').addEventListener('input', function () {
      var v = Math.max(0.6, Math.min(1.4, num(this.value) / 100));
      calibFor(view.size).k = v;
      document.getElementById('ckv').textContent = Math.round(v * 100) + '%';
      refresh();
    });
    var cpos = document.getElementById('cpos');
    if (cpos) cpos.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-pos]');
      if (!b) return;
      S.settings.a4rPos = b.getAttribute('data-pos');
      persist();
      Array.prototype.forEach.call(cpos.querySelectorAll('button'), function (x) {
        x.classList.toggle('on', x === b);
      });
      refresh();
    });
    document.getElementById('cgrid').addEventListener('change', function () {
      calibFor(view.size).grid = this.checked;
      refresh();
    });
    document.getElementById('cseg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-size]');
      if (!b) return;
      view.size = b.getAttribute('data-size');
      renderCalib();
    });
    document.getElementById('back').addEventListener('click', function () {
      if (view.id) { view.name = 'preview'; render(); } else backToList();
    });
    document.getElementById('cSave').addEventListener('click', function () {
      persist();
      toast('تم حفظ معايرة ' + SIZES[view.size].name);
      if (view.id) { view.name = 'preview'; render(); } else backToList();
    });
    document.getElementById('cPrint').addEventListener('click', function () {
      printRoot.innerHTML = sheetFor(sampleInvoice(), view.size);
      fitBoxes(printRoot);
      applyPageSize(view.size);
      setTimeout(function () { window.print(); }, 150);
    });
  }

  /* ---------------- settings ---------------- */
  function renderSend() {
    var inv = getInv(view.id);
    if (!inv) { backToList(); return; }
    var phone = inv.phone || '';
    app.innerHTML = topbar('<button class="icon-btn" id="back" aria-label="رجوع">✕</button>') +
      '<main class="wrap narrow">' +
        '<div class="card form">' +
          '<div class="hd"><h2>إرسال فاتورة #' + esc(inv.serial) + ' للزبونة</h2>' +
            '<p>راجع النص وعدّله لو عايز، وبعدها افتح واتساب.</p></div>' +
          '<div class="form-grid">' +
          '<div class="field full"><label for="s_phone">جوال الزبونة</label>' +
            '<input id="s_phone" inputmode="tel" placeholder="05xxxxxxxx" value="' + esc(phone) + '">' +
            '<p class="dhint" id="s_phone_h">' + (phoneOK(phone) ? 'رقم صحيح' : 'اكتب 10 أرقام تبدأ بـ 05') + '</p></div>' +
          '<div class="field full"><label for="s_text">نص الرسالة</label>' +
            '<textarea id="s_text" rows="9">' + esc(buildMsg(inv)) + '</textarea></div>' +
          '</div>' +
          '<div class="row-btns" style="margin-top:6px">' +
            '<button class="btn primary" id="waBtn">افتح واتساب</button>' +
            '<button class="btn ghost" id="smsBtn">رسالة SMS</button>' +
            '<button class="btn ghost" id="cpBtn">نسخ النص</button>' +
          '</div>' +
          '<p class="note">واتساب بيفتح على رقم الزبونة برسالة جاهزة. لو الجهاز مفيهوش واتساب، استخدم «رسالة SMS».</p>' +
        '</div>' +
      '</main>';

    document.getElementById('back').addEventListener('click', backToList);
    var ph = document.getElementById('s_phone'), hint = document.getElementById('s_phone_h'), tx = document.getElementById('s_text');
    ph.addEventListener('input', function () {
      var n = normPhone(ph.value);
      hint.textContent = phoneOK(n) ? 'رقم صحيح' : 'اكتب 10 أرقام تبدأ بـ 05';
      if (phoneOK(n)) { inv.phone = n; persist(); }
    });
    document.getElementById('waBtn').addEventListener('click', function () {
      var n = normPhone(ph.value);
      if (!phoneOK(n)) { toast('اكتب جوال صحيح للزبونة الأول'); ph.focus(); return; }
      inv.phone = n; persist();
      window.open('https://wa.me/' + waPhone(n) + '?text=' + encodeURIComponent(tx.value), '_blank', 'noopener');
    });
    document.getElementById('smsBtn').addEventListener('click', function () {
      var n = normPhone(ph.value);
      if (!phoneOK(n)) { toast('اكتب جوال صحيح للزبونة الأول'); ph.focus(); return; }
      inv.phone = n; persist();
      location.href = 'sms:' + n + '?&body=' + encodeURIComponent(tx.value);
    });
    document.getElementById('cpBtn').addEventListener('click', function () {
      tx.select();
      try { document.execCommand('copy'); toast('تم نسخ النص'); } catch (e) { toast('مش قادر أنسخ — حدد النص وانسخه'); }
    });
  }
  function appFoot() {
    return '<div class="app-foot">' +
      '<a href="' + esc(reviewUrl()) + '" target="_blank" rel="noopener">قيّمنا على جوجل ★</a>' +
      '<span>للشكاوى وخدمة العملاء: ' + esc(complaints()) + '</span>' +
    '</div>';
  }
  function renderSettings() {
    var st = S.settings;
    app.innerHTML = topbar('<button class="icon-btn" id="back" aria-label="رجوع">✕</button>') +
      '<main class="wrap narrow">' +
        '<div class="sect"><h3>بيانات المحل</h3><div class="body">' +
          '<div class="field"><label for="s_shop">اسم المحل (بيظهر فوق الفاتورة)</label>' +
            '<input id="s_shop" placeholder="مثال: خياط الأناقة" value="' + esc(st.shop) + '"></div>' +
          '<div class="field"><label for="s_cur">العملة</label>' +
            '<input id="s_cur" placeholder="ر.س" value="' + esc(st.currency) + '"></div>' +
          '<div class="field"><label for="s_tag">الوصف تحت اسم المحل (الترويسة)</label>' +
            '<input id="s_tag" placeholder="خياطة وتصميم أزياء — تجزئة وجملة" value="' + esc(st.tagline || '') + '"></div>' +
          '<div class="field"><label for="s_branch">الفرع</label>' +
            '<input id="s_branch" placeholder="الفرع الأول" value="' + esc(st.branch || '') + '"></div>' +
          '<div class="field"><label for="s_ph1">جوال المحل</label>' +
            '<input id="s_ph1" inputmode="tel" value="' + esc(st.phone1 || '') + '"></div>' +
          '<div class="field"><label for="s_ph2">تليفون المحل</label>' +
            '<input id="s_ph2" inputmode="tel" value="' + esc(st.phone2 || '') + '"></div>' +
          '<div class="field"><label for="s_cr">السجل التجاري</label>' +
            '<input id="s_cr" value="' + esc(st.cr || '') + '"></div>' +
          '<div class="field"><label for="s_vat">الرقم الضريبي</label>' +
            '<input id="s_vat" value="' + esc(st.vat || '') + '"></div>' +
          '<div class="field full"><label for="s_terms">سطر الشروط أسفل الفاتورة</label>' +
            '<input id="s_terms" value="' + esc(st.terms || 'هام: يلزم على الزبونة قراءة التعليمات في خلف الفاتورة والموافقة والتوقيع عليها — الأسعار تشمل ضريبة القيمة المضافة.') + '"></div>' +
        '</div></div>' +
        '<div class="sect"><h3>أسماء افتراضية</h3><div class="body">' +
          '<div class="field"><label for="s_designer">اسم المصمم</label><input id="s_designer" value="' + esc(st.designer || '') + '"></div>' +
          '<div class="field"><label for="s_tailor">اسم الخياط</label><input id="s_tailor" value="' + esc(st.tailor) + '"></div>' +
          '<div class="field"><label for="s_tech3">الفني الثالث</label><input id="s_tech3" value="' + esc(st.tech3) + '"></div>' +
          '<p class="note">بتتحط لوحدها في كل فاتورة جديدة، وتقدر تغيّرها في الفاتورة نفسها.</p>' +
        '</div></div>' +
        '<div class="sect"><h3>السيريال</h3><div class="body">' +
          '<div class="field"><label for="s_next">السيريال الجاي</label>' +
            '<input id="s_next" type="number" min="1" step="1" value="' + (S.counter + 1) + '"></div>' +
          '<p class="note">بيزيد لوحده مع كل فاتورة ومش بيتكرر. غيّره بس لو بدأت من رقم قديم في دفترك — مش هيقبل رقم أقل من آخر سيريال مستخدم (' + maxSerial() + ').</p>' +
        '</div></div>' +
        '<div class="sect"><h3>التواصل والتقييم</h3><div class="body">' +
          '<div class="field"><label for="s_comp">رقم الشكاوى وخدمة العملاء</label>' +
            '<input id="s_comp" inputmode="tel" value="' + esc(st.complaints || '0596636606') + '"></div>' +
          '<div class="field"><label for="s_rev">لينك تقييم جوجل</label>' +
            '<input id="s_rev" dir="ltr" value="' + esc(reviewUrl()) + '"></div>' +
          '<label class="chk"><input type="checkbox" id="s_qr"' + (st.qr ? ' checked' : '') + '> طبع QR للتقييم على الفاتورة (A4 و«حراري على A4»)</label>' +
          '<p class="note">الرقم واللينك بيظهروا في أسفل الفاتورة المطبوعة وفي فوتر البرنامج.</p>' +
        '</div></div>' +
        '<div class="sect"><h3>تثبيت البرنامج</h3><div class="body">' +
          '<p class="note" style="margin-top:0">البرنامج بيشتغل أوفلاين بعد أول فتح، وبيتثبت كتطبيق على الكمبيوتر أو الموبايل من غير متجر.</p>' +
          '<button class="btn ghost" id="installBtn">تثبيت على الجهاز</button>' +
          '<p class="note" id="installHint"></p>' +
        '</div></div>' +
        '<div class="sect"><h3>معايرة الطباعة</h3><div class="body">' +
          '<p class="note" style="margin-top:0">لو بتطبع على ورق فواتير مطبوع جاهز، اضبط إزاحة كل قالب (A4 / A5 / حراري على A4 / حراري 80مم) وحجم الخط من هنا — كل قالب بيتحفظ لوحده.</p>' +
          '<button class="btn ghost" id="calibOpen">فتح معايرة الطباعة</button>' +
        '</div></div>' +
        '<div class="sect"><h3>طابعة الفواتير على الكمبيوتر</h3><div class="body">' +
          '<p class="note" style="margin-top:0">لو برنامج «طابعة الفواتير» مفتوح على نفس الكمبيوتر، كل فاتورة بتتسجل هنا بتوصل عليه لوحدها وبتفتح جاهزة للطباعة.</p>' +
          '<button class="btn ghost" id="prnAll">إرسال كل الفواتير للطابعة</button>' +
          '<p class="note" id="prnHint">بيدوّر على الطابعة…</p>' +
        '</div></div>' +
        '<div class="sect"><h3>النسخ الاحتياطي</h3><div class="body">' +
          '<div class="row-btns">' +
            '<button class="btn primary" id="expBtn">نسخة احتياطية (JSON + Excel)</button>' +
            '<button class="btn ghost" id="expCsv">فواتير Excel (CSV)</button>' +
          '</div>' +
          '<div class="row-btns" style="margin-top:8px">' +
            '<button class="btn ghost" id="impBtn">استرجاع من نسخة</button>' +
            '<input id="impFile" type="file" accept="application/json,.json" style="display:none">' +
          '</div>' +
          '<p class="note">النسخة بتنزل على الجهاز اللي انت عليه (كمبيوتر أو جوال). البيانات محفوظة جوه متصفح الجهاز ده بس — مفيش سيرفر ولا سحابة، ومفيش تزامن بين جهازين. لو عايز نفس البيانات على جهاز تاني: نزّل النسخة من هنا واسترجعها هناك.</p>' +
        '</div></div>' +
        '<div class="form-actions"><button class="btn primary block" id="saveSet">حفظ الإعدادات</button></div>' +
        appFoot() +
      '</main>' + tabbar('settings');

    document.getElementById('back').addEventListener('click', backToList);
    document.getElementById('saveSet').addEventListener('click', function () {
      st.shop = document.getElementById('s_shop').value.trim();
      st.currency = document.getElementById('s_cur').value.trim() || 'ر.س';
      st.tagline = document.getElementById('s_tag').value.trim();
      st.branch = document.getElementById('s_branch').value.trim();
      st.phone1 = document.getElementById('s_ph1').value.trim();
      st.phone2 = document.getElementById('s_ph2').value.trim();
      st.cr = document.getElementById('s_cr').value.trim();
      st.vat = document.getElementById('s_vat').value.trim();
      st.terms = document.getElementById('s_terms').value.trim();
      st.designer = document.getElementById('s_designer').value.trim();
      st.tailor = document.getElementById('s_tailor').value.trim();
      st.tech3 = document.getElementById('s_tech3').value.trim();
      st.complaints = document.getElementById('s_comp').value.trim() || '0596636606';
      st.reviewUrl = document.getElementById('s_rev').value.trim() || 'https://share.google/6ANcbavH3m0291kUw';
      st.qr = document.getElementById('s_qr').checked;
      var next = parseInt(document.getElementById('s_next').value, 10);
      if (isFinite(next) && next > 0) {
        if (next - 1 < maxSerial()) {
          toast('السيريال مش يقل عن #' + maxSerial() + ' — الفواتير المحفوظة مستخدمة');
        } else {
          S.counter = next - 1;
        }
      }
      persist();
      toast('تم حفظ الإعدادات');
      backToList();
    });
    var prnBtn = document.getElementById('prnAll');
    if (prnBtn) {
      prnBtn.addEventListener('click', function () {
        var hint = document.getElementById('prnHint');
        hint.textContent = 'بيبعت ' + S.invoices.length + ' فاتورة…';
        prnSend(S.invoices).then(function (r) {
          hint.textContent = r.ok
            ? ('اتبعت ' + r.count + ' فاتورة للطابعة ✓')
            : 'الطابعة مش مفتوحة على الكمبيوتر ده — افتح برنامج «طابعة الفواتير» الأول.';
          if (r.ok) toast('اتبعت للطابعة');
        });
      });
      prnFind().then(function (p) {
        var hint = document.getElementById('prnHint');
        if (hint) hint.textContent = p ? 'الطابعة متصلة ✓' : 'الطابعة مش مفتوحة دلوقتي — افتح برنامج «طابعة الفواتير» على الكمبيوتر.';
      });
    }
    var ib = document.getElementById('installBtn');
    ib.addEventListener('click', function () {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt = null;
      } else {
        toast('من قائمة المتصفح: تثبيت التطبيق / Install app');
      }
    });
    document.getElementById('installHint').textContent = deferredPrompt
      ? 'اضغط الزرار وهيتثبت على الجهاز.'
      : 'لو الزرار مش شغال: من Chrome أو Edge افتح القائمة (⋮) واختار «تثبيت التطبيق» أو «Install app».';
    document.getElementById('calibOpen').addEventListener('click', function () { view.size = 'a4'; view.name = 'calib'; render(); });
    document.getElementById('expBtn').addEventListener('click', exportData);
    document.getElementById('expCsv').addEventListener('click', function () { exportCSV(); toast('تم تنزيل ملف الفواتير CSV'); });
    document.getElementById('impBtn').addEventListener('click', function () { document.getElementById('impFile').click(); });
    document.getElementById('impFile').addEventListener('change', importData);
  }
  function download(filename, text, mime) {
    if (window.AndroidSave && window.AndroidSave.save) {
      try { window.AndroidSave.save(filename, text); toast('اتحفظ في مجلد التنزيلات'); return; } catch (e) {}
    }
    var blob = new Blob([text], { type: mime || 'application/json;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function invoicesCSV() {
    var head = ['سيريال', 'رقم الفاتورة الأصلي', 'اسم الزبونة', 'الجوال', 'تاريخ الفاتورة', 'تاريخ التسليم',
      'المصمم', 'الخياط', 'الفني الثالث', 'الإجمالي', 'العربون', 'مدفوع عند التسليم', 'المتبقي',
      'طريقة الدفع', 'الحالة', 'الموظف'];
    var rows = [head.join(',')];
    S.invoices.slice().sort(function (a, b) { return num(a.serial) - num(b.serial); }).forEach(function (x) {
      var d = delivInfo(x);
      rows.push([x.serial, x.origNo || '', x.cust || '', x.phone || '', fmtDate(x.invDate),
        x.delivDate ? fmtDate(x.delivDate) : '', x.designer || '', x.tailor || '', x.tech3 || '',
        num(x.total), num(x.deposit), isDelivered(x) ? num(d.paid) : 0, remaining(x),
        payLabel(x.pay), isDelivered(x) ? 'مسلّمة' : 'غير مسلّمة', x.by || ''].map(csvCell).join(','));
    });
    return '\ufeff' + rows.join('\r\n');
  }
  function exportCSV() {
    download('فواتير-' + todayISO() + '.csv', invoicesCSV(), 'text/csv;charset=utf-8');
  }
  function exportData() {
    download('نسخة-برنامج-فاتورة-' + todayISO() + '.json', JSON.stringify(S, null, 2));
    setTimeout(exportCSV, 400);
    toast('تم تنزيل النسخة (JSON + CSV)');
  }

  function importData(e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var o = JSON.parse(r.result);
        if (!o || !Array.isArray(o.invoices)) throw new Error('bad');
        if (!confirm('هيتم استبدال كل الفواتير الحالية بالنسخة المستوردة (' + o.invoices.length + ' فاتورة). تكمل؟')) return;
        var d = defaults();
        var keepUid = S.session && S.session.uid;
        S = {
          v: 1, invoices: o.invoices, counter: Number(o.counter) || maxSerial(),
          settings: Object.assign(d.settings, o.settings || {}),
          users: (Array.isArray(o.users) && o.users.length) ? o.users : users(),
          days: (o.days && typeof o.days === 'object') ? o.days : {},
          session: null
        };
        S.session = S.users.some(function (u) { return u.id === keepUid; }) ? { uid: keepUid, at: new Date().toISOString() } : null;
        persist();
        toast('تم استيراد ' + S.invoices.length + ' فاتورة');
        backToList();
      } catch (err) {
        toast('الملف مش نسخة صحيحة');
      }
    };
    r.readAsText(f);
  }

  /* ---------------- users & auth ---------------- */
  function users() {
    if (!Array.isArray(S.users) || !S.users.length) {
      S.users = [{ id: 'u_admin', name: 'المدير', pin: '1234', role: 'admin' }];
    }
    return S.users;
  }
  function me() {
    var uid = S.session && S.session.uid;
    if (!uid) return null;
    var u = users().filter(function (x) { return x.id === uid; })[0];
    return u || null;
  }
  function isAdmin() { var u = me(); return !!u && u.role === 'admin'; }
  function canEdit(inv) {
    if (isAdmin()) return true;
    var u = me();
    return !!u && !!inv && inv.by === u.name;
  }
  function roleLabel(r) { return r === 'admin' ? 'مدير' : 'مستخدم'; }
  function pinOK(p) { return /^[0-9]{4,6}$/.test(String(p || '')); }
  function defAdminPin() {
    return users().some(function (x) { return x.role === 'admin' && String(x.pin) === '1234'; });
  }

  function renderLogin() {
    var us = users();
    var uid = view.uid || (us[0] && us[0].id);
    var u = us.filter(function (x) { return x.id === uid; })[0] || us[0];
    if (!u) return;
    var len = Math.max(4, String(u.pin).length);
    var dots = '';
    for (var i = 0; i < len; i++) dots += '<i class="' + (i < view.pin.length ? 'on' : '') + '"></i>';
    var usersHtml = us.length > 1
      ? '<div class="seg login-users" id="userSeg">' + us.map(function (x) {
          return '<button data-uid="' + x.id + '" class="' + (x.id === u.id ? 'on' : '') + '">' + esc(x.name) + '</button>';
        }).join('') + '</div>'
      : '<p class="note" style="text-align:center">' + esc(u.name) + ' — ' + roleLabel(u.role) + '</p>';

    app.innerHTML = '' +
      '<div class="login">' +
        '<div class="mark lg">' + needleSVG() + '</div>' +
        '<h1>برنامج فاتورة</h1>' +
        '<p class="sub">اكتب رقم الدخول بتاعك</p>' +
        usersHtml +
        '<div class="dots" id="dots">' + dots + '</div>' +
        '<p class="pinerr" id="pinErr"></p>' +
        '<div class="pad" id="pad">' +
          ['1','2','3','4','5','6','7','8','9'].map(function (d) { return '<button data-k="' + d + '">' + d + '</button>'; }).join('') +
          '<button data-k="del" class="fn">⌫</button>' +
          '<button data-k="0">0</button>' +
          '<button data-k="ok" class="fn ok">دخول</button>' +
        '</div>' +
        (defAdminPin()
          ? '<p class="note login-note">أول مرة؟ المدير برقم <b>1234</b> — غيّره من الإعدادات بعد الدخول. البيانات محفوظة على الجهاز ده بس.</p>'
          : '<p class="note login-note">البيانات محفوظة على الجهاز ده بس. لو نسيت الرقم، مفيش استرجاع — لازم حد يعرف رقم المدير.</p>') +
      '</div>';

    var pin = view.pin;
    function paint() {
      var d = document.getElementById('dots');
      if (!d) return;
      d.innerHTML = '';
      for (var i = 0; i < len; i++) {
        var s = document.createElement('i');
        if (i < pin.length) s.className = 'on';
        d.appendChild(s);
      }
    }
    function tryLogin() {
      if (pin === String(u.pin)) {
        S.session = { uid: u.id, at: new Date().toISOString() };
        persist();
        view.pin = ''; view.uid = null;
        toast('أهلاً ' + u.name);
        view.name = 'list';
        render();
      } else {
        view.pin = '';
        paint();
        document.getElementById('pinErr').textContent = 'الرقم غلط، جرّب تاني';
      }
    }
    document.getElementById('pad').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-k]');
      if (!b) return;
      var k = b.getAttribute('data-k');
      if (k === 'del') { view.pin = pin.slice(0, -1); pin = view.pin; paint(); return; }
      if (k === 'ok') { tryLogin(); return; }
      if (pin.length >= len) return;
      pin += k; view.pin = pin; paint();
      document.getElementById('pinErr').textContent = '';
      if (pin.length === len) setTimeout(tryLogin, 90);
    });
    var seg = document.getElementById('userSeg');
    if (seg) seg.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-uid]');
      if (!b) return;
      view.uid = b.getAttribute('data-uid');
      view.pin = '';
      render();
    });
  }
  function logout() {
    if (!confirm('تخرج من البرنامج؟')) return;
    S.session = null;
    persist();
    view.name = 'list'; view.id = null; view.pin = '';
    render();
  }

  /* ---------------- day (اليومية) ---------------- */
  function invDay(inv) {
    var d = String(inv.invDate || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
    return String(inv.createdAt || '').slice(0, 10) || todayISO();
  }
  function dayInv(iso) { return S.invoices.filter(function (x) { return invDay(x) === iso; }); }
  function dayRec(iso) {
    if (!S.days) S.days = {};
    if (!S.days[iso]) S.days[iso] = { expenses: [] };
    if (!Array.isArray(S.days[iso].expenses)) S.days[iso].expenses = [];
    return S.days[iso];
  }
  function payLabel(p) { return p === 'net' ? 'شبكة' : (p === 'transfer' ? 'تحويل' : 'كاش'); }
  function dayStats(iso) {
    var invs = dayInv(iso).slice().sort(function (a, b) { return num(a.serial) - num(b.serial); });
    var depCash = 0, depNet = 0, depTr = 0, total = 0, collected = 0;
    invs.forEach(function (x) {
      var paid = num(x.deposit), p = x.pay || 'cash';
      total += num(x.total); collected += paid;
      if (p === 'net') depNet += paid;
      else if (p === 'transfer') depTr += paid;
      else depCash += paid;
    });
    var dlvCash = 0, dlvNet = 0, dlvTr = 0, collectedDeliv = 0, dlvs = [];
    S.invoices.forEach(function (x) {
      if (!isDelivered(x) || x.deliv.date !== iso) return;
      var paid = num(x.deliv.paid), p = x.deliv.pay || 'cash';
      collectedDeliv += paid;
      if (p === 'net') dlvNet += paid;
      else if (p === 'transfer') dlvTr += paid;
      else dlvCash += paid;
      dlvs.push(x);
    });
    dlvs.sort(function (a, b) { return num(a.serial) - num(b.serial); });
    var exp = 0;
    dayRec(iso).expenses.forEach(function (e) { exp += num(e.amount); });
    var cash = depCash + dlvCash, net = depNet + dlvNet, transfer = depTr + dlvTr;
    return {
      iso: iso, invs: invs, dlvs: dlvs, count: invs.length, delivCount: dlvs.length,
      total: total, collected: collected, collectedDeliv: collectedDeliv,
      depCash: depCash, depNet: depNet, depTr: depTr,
      dlvCash: dlvCash, dlvNet: dlvNet, dlvTr: dlvTr,
      cash: cash, net: net, transfer: transfer, expenses: exp,
      expectedCash: cash - exp, netToday: collected + collectedDeliv - exp
    };
  }
  function shiftDay(iso, n) {
    var p = String(iso).split('-');
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function allDays() {
    var set = {};
    S.invoices.forEach(function (x) { var d = invDay(x); if (d) set[d] = 1; });
    if (S.days) Object.keys(S.days).forEach(function (d) { set[d] = 1; });
    return Object.keys(set).sort().reverse();
  }
  function dayRowHTML(iso) {
    var st = dayStats(iso);
    var cl = (S.days && S.days[iso] && S.days[iso].close) || null;
    return '<button class="dayrow" data-act="day" data-day="' + iso + '">' +
      '<span class="dd"><b>' + hijri(iso) + ' هـ</b><i>' + fmtDate(iso) + ' م</i></span>' +
      '<span class="dn">' + st.count + ' فاتورة</span>' +
      '<span class="dm">' + money(st.collected) + ' ' + esc(cur()) + '</span>' +
      '<span class="ds ' + (cl ? 'ok' : '') + '">' + (cl ? 'مقفّل' : 'مفتوح') + '</span>' +
      '</button>';
  }
  function renderDay() {
    if (!isAdmin()) { backToList(); return; }
    var iso = view.day || todayISO();
    view.day = iso;
    var st = dayStats(iso);
    var rec = dayRec(iso);
    var cl = rec.close;
    var invRows = st.invs.length
      ? st.invs.map(function (x) {
          return '<div class="exp-row inv">' +
            '<span class="er-d">#' + esc(x.serial) + (x.origNo ? ' · ' + esc(x.origNo) : '') + '</span>' +
            '<span class="er-p">' + payLabel(x.pay) + '</span>' +
            '<span class="er-a">' + money(x.deposit) + '</span>' +
            '<span class="er-w">' + esc(x.by || '—') + '</span>' +
            '</div>';
        }).join('')
      : '<p class="note">مفيش فواتير في اليوم ده.</p>';
    var expRows = rec.expenses.length
      ? rec.expenses.map(function (e) {
          return '<div class="exp-row">' +
            '<span class="er-d">' + esc(e.desc || 'مصروف') + '</span>' +
            '<span class="er-a">' + money(e.amount) + '</span>' +
            '<button class="btn danger sm" data-act="expdel" data-id="' + e.id + '">حذف</button>' +
            '</div>';
        }).join('')
      : '<p class="note">مفيش مصاريف مسجّلة.</p>';

    app.innerHTML = topbar() +
      '<main class="wrap">' +
        '<div class="dayhead">' +
          '<button class="icon-btn dark" data-act="daymove" data-n="-1" aria-label="اليوم السابق">‹</button>' +
          '<div class="dc"><b>' + hijri(iso) + ' هـ</b><span>' + fmtDate(iso) + ' م</span></div>' +
          '<button class="icon-btn dark" data-act="daymove" data-n="1" aria-label="اليوم التالي">›</button>' +
          '<button class="btn ghost sm" data-act="daytoday">اليوم</button>' +
        '</div>' +
        '<div class="stats">' +
          '<div class="stat"><span>عدد الفواتير</span><b>' + st.count + '</b></div>' +
          '<div class="stat"><span>إجمالي الفواتير</span><b>' + money(st.total) + ' <small>' + esc(cur()) + '</small></b></div>' +
          '<div class="stat"><span>شبكة (مدى/بطاقة)</span><b>' + money(st.net) + '</b></div>' +
          '<div class="stat"><span>كاش</span><b>' + money(st.cash) + '</b></div>' +
          '<div class="stat"><span>تحويلات</span><b>' + money(st.transfer) + '</b></div>' +
          '<div class="stat"><span>المصاريف</span><b>' + money(st.expenses) + '</b></div>' +
          '<div class="stat"><span>عربون فواتير جديدة</span><b>' + money(st.collected) + '</b></div>' +
          '<div class="stat"><span>تحصيل تسليمات</span><b>' + money(st.collectedDeliv) + '</b></div>' +
          '<div class="stat"><span>صافي اليوم</span><b>' + money(st.netToday) + '</b></div>' +
        '</div>' +
        '<div class="sect"><h3>فواتير اليوم</h3><div class="body">' +
          '<div class="exp-row hd"><span class="er-d">السيريال</span><span class="er-p">الدفع</span><span class="er-a">العربون</span><span class="er-w">الموظف</span></div>' +
          invRows +
        '</div></div>' +
        '<div class="sect"><h3>تسليمات اليوم (' + st.delivCount + ')</h3><div class="body">' +
          (st.dlvs.length ? st.dlvs.map(function (x) {
            return '<div class="exp-row inv">' +
              '<span class="er-d">#' + esc(x.serial) + (x.cust ? ' · ' + esc(x.cust) : '') + '</span>' +
              '<span class="er-p">' + payLabel(x.deliv.pay) + '</span>' +
              '<span class="er-a">' + money(x.deliv.paid) + '</span>' +
              '<span class="er-w">' + esc(x.deliv.to || '—') + '</span>' +
              '</div>';
          }).join('') : '<p class="note">مفيش تسليمات في اليوم ده.</p>') +
        '</div></div>' +
        '<div class="sect"><h3>مصاريف اليوم</h3><div class="body">' +
          expRows +
          '<div class="exp-add">' +
            '<input id="expDesc" placeholder="وصف المصروف (مثال: كهربا، خيط)">' +
            '<input id="expAmt" type="number" inputmode="decimal" step="0.01" min="0" placeholder="المبلغ">' +
            '<button class="btn ghost" id="expAdd">إضافة</button>' +
          '</div>' +
        '</div></div>' +
        (cl ? '<div class="sect"><h3>التقفيل</h3><div class="body">' +
            '<div class="krow"><span>النقد المتوقع في الدرج</span><b>' + money(cl.expectedCash) + ' ' + esc(cur()) + '</b></div>' +
            '<div class="krow"><span>النقد الفعلي</span><b>' + money(cl.actual) + ' ' + esc(cur()) + '</b></div>' +
            '<div class="krow ' + (num(cl.diff) < 0 ? 'bad' : 'good') + '"><span>الفرق</span><b>' + (num(cl.diff) < 0 ? 'عجز ' : (num(cl.diff) > 0 ? 'زيادة ' : '')) + money(Math.abs(num(cl.diff))) + ' ' + esc(cur()) + '</b></div>' +
            '<p class="note">اتقفل بواسطة ' + esc(cl.by || '—') + ' — ' + esc(cl.atText || '') + '</p>' +
          '</div></div>' : '') +
        '<div class="row-btns day-actions">' +
          '<button class="btn primary" data-act="close">' + (cl ? 'إعادة التقفيل' : 'تقفيل اليوم') + '</button>' +
          '<button class="btn ghost" data-act="dayprint">طباعة تقرير اليوم</button>' +
        '</div>' +
        '<div class="sect"><h3>الأيام السابقة</h3><div class="body">' +
          (allDays().length ? allDays().map(dayRowHTML).join('') : '<p class="note">لسه مفيش أيام.</p>') +
        '</div></div>' +
        appFoot() +
      '</main>' + tabbar('day');

    document.getElementById('expAdd').addEventListener('click', function () {
      var d = document.getElementById('expDesc').value.trim();
      var a = num(document.getElementById('expAmt').value);
      if (!a) { toast('اكتب مبلغ المصروف'); return; }
      rec.expenses.push({ id: uid(), desc: d || 'مصروف', amount: a, by: (me() || {}).name || '' });
      persist();
      toast('تم إضافة المصروف');
      renderDay();
    });
  }

  function renderClose() {
    if (!isAdmin()) { backToList(); return; }
    var iso = view.day || todayISO();
    var st = dayStats(iso);
    var rec = dayRec(iso);
    var cl = rec.close || {};
    var actual = cl.actual != null ? cl.actual : '';
    app.innerHTML = topbar('<button class="icon-btn" data-act="day" aria-label="رجوع">✕</button>') +
      '<main class="wrap narrow">' +
        '<div class="card form">' +
          '<div class="hd"><h2>تقفيل يوم ' + fmtDate(iso) + '</h2><p>' + hijri(iso) + ' هـ — راجع الأرقام واكتب النقد اللي في الدرج.</p></div>' +
          '<div class="form-grid">' +
            '<div class="krow"><span>شبكة (مدى/بطاقة)</span><b>' + money(st.net) + ' ' + esc(cur()) + '</b></div>' +
            '<div class="krow"><span>كاش (من الفواتير)</span><b>' + money(st.cash) + ' ' + esc(cur()) + '</b></div>' +
            '<div class="krow"><span>تحويلات</span><b>' + money(st.transfer) + ' ' + esc(cur()) + '</b></div>' +
            '<div class="krow"><span>المصاريف</span><b>' + money(st.expenses) + ' ' + esc(cur()) + '</b></div>' +
            '<div class="krow"><span>صافي اليوم</span><b>' + money(st.netToday) + ' ' + esc(cur()) + '</b></div>' +
            '<div class="krow hi"><span>النقد المتوقع في الدرج</span><b id="expCash">' + money(st.expectedCash) + ' ' + esc(cur()) + '</b></div>' +
            '<div class="field"><label for="c_actual">النقد الفعلي في الدرج (' + esc(cur()) + ')</label>' +
              '<input id="c_actual" type="number" inputmode="decimal" step="0.01" value="' + (actual === '' ? '' : num(actual)) + '" placeholder="0.00"></div>' +
            '<div class="krow" id="diffRow"><span>الفرق</span><b id="diffVal">—</b></div>' +
            '<p class="note">الفرق = الفعلي − النقد المتوقع. لو فيه عجز أو زيادة، راجع الفواتير والمصاريف قبل الحفظ.</p>' +
          '</div>' +
          '<div class="form-actions">' +
            '<button class="btn primary" id="closeSave">حفظ التقفيل</button>' +
            '<button class="btn ghost" id="closePrint">طباعة تقرير اليوم</button>' +
          '</div>' +
        '</div>' +
      '</main>';

    var ai = document.getElementById('c_actual');
    function paintDiff() {
      var box = document.getElementById('diffVal'), row = document.getElementById('diffRow');
      if (ai.value === '') { box.textContent = '—'; row.className = 'krow'; return; }
      var diff = num(ai.value) - st.expectedCash;
      row.className = 'krow ' + (diff < 0 ? 'bad' : 'good');
      box.textContent = (diff < 0 ? 'عجز ' : (diff > 0 ? 'زيادة ' : 'مطابق ')) + money(Math.abs(diff)) + ' ' + esc(cur());
    }
    ai.addEventListener('input', paintDiff);
    paintDiff();
    document.getElementById('closeSave').addEventListener('click', function () {
      if (ai.value === '') { toast('اكتب النقد الفعلي اللي في الدرج'); ai.focus(); return; }
      rec.close = {
        cash: st.cash, net: st.net, transfer: st.transfer, expenses: st.expenses,
        collected: st.collected, collectedDeliv: st.collectedDeliv, netToday: st.netToday, expectedCash: st.expectedCash,
        actual: num(ai.value), diff: num(ai.value) - st.expectedCash,
        count: st.count, by: (me() || {}).name || '', atText: fmtStamp(),
        at: new Date().toISOString()
      };
      persist();
      toast('تم تقفيل اليوم');
      view.name = 'day';
      render();
    });
    document.getElementById('closePrint').addEventListener('click', function () {
      view.name = 'dayprint'; view.size = 'a4'; render();
    });
  }

  /* ---------------- day report print ---------------- */
  function reportRows(iso, st, cl) {
    var c = cur();
    var rows = [
      ['عدد الفواتير', String(st.count)],
      ['عدد التسليمات', String(st.delivCount || 0)],
      ['إجمالي الفواتير', money(st.total) + ' ' + c],
      ['شبكة (مدى/بطاقة)', money(st.net) + ' ' + c],
      ['كاش', money(st.cash) + ' ' + c],
      ['تحويلات', money(st.transfer) + ' ' + c],
      ['عربون فواتير جديدة', money(st.collected) + ' ' + c],
      ['تحصيل تسليمات', money(st.collectedDeliv || 0) + ' ' + c],
      ['المصاريف', money(st.expenses) + ' ' + c],
      ['صافي اليوم', money(st.netToday) + ' ' + c],
      ['النقد المتوقع في الدرج', money(st.expectedCash) + ' ' + c]
    ];
    if (cl) {
      rows.push(['النقد الفعلي في الدرج', money(cl.actual) + ' ' + c]);
      rows.push(['الفرق', (num(cl.diff) < 0 ? 'عجز ' : (num(cl.diff) > 0 ? 'زيادة ' : 'مطابق ')) + money(Math.abs(num(cl.diff))) + ' ' + c]);
    }
    return rows;
  }
  function reportA4(iso, st, cl) {
    var rows = reportRows(iso, st, cl).map(function (r) {
      return '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>';
    }).join('');
    var inv = st.invs.map(function (x) {
      return '<tr><td>#' + esc(x.serial) + '</td><td>' + esc(x.origNo || '—') + '</td><td>' + payLabel(x.pay) +
        '</td><td>' + money(x.total) + '</td><td>' + money(x.deposit) + '</td><td>' + esc(x.by || '—') + '</td></tr>';
    }).join('');
    var exp = dayRec(iso).expenses.map(function (e) {
      return '<tr><td colspan="4">' + esc(e.desc || 'مصروف') + '</td><td>' + money(e.amount) + '</td><td>' + esc(e.by || '—') + '</td></tr>';
    }).join('');
    return '' +
      '<div class="sh-head">' +
        '<div><div class="sh-shop">' + esc(shopName()) + '</div><div class="sh-sub">تقرير اليوم والتقفيل</div></div>' +
        '<div class="sh-serial"><div class="lbl">التاريخ</div><div class="num">' + fmtDate(iso) + '</div></div>' +
      '</div>' +
      '<div class="sh-meta">' +
        '<div class="sh-box"><span>التاريخ الهجري</span><b>' + hijri(iso) + ' هـ</b></div>' +
        '<div class="sh-box"><span>التاريخ الميلادي</span><b>' + fmtDate(iso) + ' م</b></div>' +
        '<div class="sh-box"><span>الحالة</span><b>' + (cl ? 'مقفّل' : 'مفتوح') + '</b></div>' +
      '</div>' +
      '<table class="sh-amt">' + rows + '</table>' +
      '<div class="rep-h">فواتير اليوم</div>' +
      '<table class="rep-t"><thead><tr><th>سيريال</th><th>أصلي</th><th>الدفع</th><th>الإجمالي</th><th>العربون</th><th>الموظف</th></tr></thead>' +
        '<tbody>' + (inv || '<tr><td colspan="6">مفيش فواتير</td></tr>') + '</tbody></table>' +
      (exp ? '<div class="rep-h">المصاريف</div><table class="rep-t"><tbody>' + exp + '</tbody></table>' : '') +
      '<div class="sh-foot"><span>' + esc(shopName()) + '</span>' +
        '<span>للشكاوى وخدمة العملاء: ' + esc(complaints()) + '</span>' +
        '<span>' + (cl ? 'قفله ' + esc(cl.by || '—') + ' — ' + esc(cl.atText || '') : 'طُبع في ' + fmtStamp()) + '</span></div>';
  }
  function reportThermal(iso, st, cl) {
    var c = cur();
    function line(l, v) { return '<div class="th-line"><span>' + l + '</span><b>' + v + '</b></div>'; }
    var rows = reportRows(iso, st, cl).map(function (r) { return line(esc(r[0]), esc(r[1])); }).join('');
    var inv = st.invs.map(function (x) {
      return line('#' + esc(x.serial) + ' ' + payLabel(x.pay), money(x.deposit) + ' ' + esc(c));
    }).join('');
    return '' +
      '<div class="th-shop">' + esc(shopName()) + '</div>' +
      '<div class="th-sub">تقرير اليوم والتقفيل</div>' +
      '<hr class="th-hr">' +
      line('التاريخ', hijri(iso) + ' هـ<span class="dg">' + fmtDate(iso) + ' م</span>') +
      '<hr class="th-hr">' + rows + '<hr class="th-hr">' +
      '<div class="th-sub" style="text-align:center">فواتير اليوم</div>' + (inv || line('—', '—')) +
      '<hr class="th-hr">' +
      '<div class="th-thanks">شكراً لتعاملكم</div>' +
      '<div class="th-comp">للشكاوى وخدمة العملاء: ' + esc(complaints()) + '</div>';
  }
  function reportSheet(iso, size) {
    var st = dayStats(iso);
    var rec = dayRec(iso);
    var cl = rec.close || null;
    var tpl = size === 'thermal' ? 'thermal' : 'a4';
    var c = calibFor(tpl);
    var inner = tpl === 'thermal' ? reportThermal(iso, st, cl) : reportA4(iso, st, cl);
    var style = '--dx:' + c.x + 'mm;--dy:' + c.y + 'mm;--k:' + c.k;
    var grid = c.grid ? gridHTML(tpl) : '';
    return '<div class="sheet ' + tpl + (tpl === 'a4' ? ' rep' : '') + '" style="' + style + '">' + grid + '<div class="sheet-in">' + inner + '</div></div>';
  }
  function renderDayPrint() {
    if (!isAdmin()) { backToList(); return; }
    var iso = view.day || todayISO();
    var size = view.size === 'thermal' ? 'thermal' : 'a4';
    view.size = size;
    app.innerHTML = topbar('<button class="icon-btn" data-act="day" aria-label="رجوع">✕</button>') +
      '<main class="wrap">' +
        '<div class="pv-head"><div class="seg" id="seg">' +
          '<button data-size="a4" class="' + (size === 'a4' ? 'on' : '') + '">A4</button>' +
          '<button data-size="thermal" class="' + (size === 'thermal' ? 'on' : '') + '">حراري 80مم</button>' +
        '</div></div>' +
        '<p class="pv-note">تقرير يوم ' + fmtDate(iso) + ' — ' + hijri(iso) + ' هـ.</p>' +
        '<div class="pv-stage"><div class="pv-inner" id="pvInner">' + reportSheet(iso, size) + '</div></div>' +
        '<div class="pv-actions">' +
          '<button class="btn primary" id="printBtn">طباعة التقرير</button>' +
          '<button class="btn ghost" data-act="day">رجوع لليومية</button>' +
        '</div>' +
      '</main>';
    fitBoxes(document.getElementById('pvInner'));
    fitSheet();
    document.getElementById('seg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-size]');
      if (!b) return;
      view.size = b.getAttribute('data-size');
      render();
    });
    document.getElementById('printBtn').addEventListener('click', function () {
      printHTML(reportSheet(iso, view.size), view.size);
    });
  }

  /* ---------------- users ---------------- */
  function renderUsers() {
    if (!isAdmin()) { backToList(); return; }
    var us = users();
    var rows = us.map(function (u) {
      var self = me() && me().id === u.id;
      return '<div class="urow">' +
        '<div class="ui"><b>' + esc(u.name) + (self ? ' (أنت)' : '') + '</b><span>' + roleLabel(u.role) + '</span></div>' +
        '<button class="btn ghost sm" data-act="upin" data-id="' + u.id + '">تغيير الرقم</button>' +
        (self ? '' : '<button class="btn danger sm" data-act="udel" data-id="' + u.id + '">حذف</button>') +
        '</div>';
    }).join('');
    app.innerHTML = topbar() +
      '<main class="wrap narrow">' +
        '<div class="sect"><h3>المستخدمين</h3><div class="body">' + rows +
          '<p class="note">المدير: كل حاجة. المستخدم: يعمل فواتير ويطبع ويبعت للزبونة بس — من غير تقارير ولا إعدادات ولا حذف.</p>' +
        '</div></div>' +
        '<div class="sect"><h3>إضافة مستخدم</h3><div class="body">' +
          '<div class="field"><label for="u_name">الاسم</label><input id="u_name" placeholder="اسم الموظف"></div>' +
          '<div class="field"><label for="u_pin">رقم الدخول (4 إلى 6 أرقام)</label>' +
            '<input id="u_pin" inputmode="numeric" autocomplete="off" placeholder="مثال: 4321"></div>' +
          '<div class="field"><label for="u_role">الصلاحية</label><select id="u_role">' +
            '<option value="user">مستخدم (فواتير بس)</option>' +
            '<option value="admin">مدير (كل حاجة)</option>' +
          '</select></div>' +
          '<button class="btn primary block" id="u_add">إضافة المستخدم</button>' +
        '</div></div>' +
        '<div class="sect"><h3>خروج</h3><div class="body">' +
          '<button class="btn ghost block" data-act="logout">تسجيل الخروج (' + esc((me() || {}).name || '') + ')</button>' +
        '</div></div>' +
        appFoot() +
      '</main>' + tabbar('users');
    document.getElementById('u_add').addEventListener('click', function () {
      var n = document.getElementById('u_name').value.trim();
      var p = document.getElementById('u_pin').value.trim();
      var r = document.getElementById('u_role').value;
      if (!n) { toast('اكتب اسم المستخدم'); return; }
      if (!pinOK(p)) { toast('رقم الدخول 4 إلى 6 أرقام'); return; }
      if (users().some(function (x) { return x.name === n; })) { toast('الاسم موجود بالفعل'); return; }
      S.users.push({ id: uid(), name: n, pin: p, role: r });
      persist();
      toast('تم إضافة ' + n);
      render();
    });
  }


  /* ---------------- delivery (تسليم) ---------------- */
  function isDelivered(inv) { return !!(inv && inv.deliv && inv.deliv.date); }
  function invNo(inv) { var o = String(inv.origNo || '').trim(); return o || String(inv.serial || ''); }
  function snLine(inv) { return 'سيريال البرنامج: ' + esc(inv.serial); }
  function delivInfo(inv) {
    var d = (inv && inv.deliv) || {};
    return {
      date: d.date || inv.delivDate || '',
      paid: num(d.paid),
      pay: d.pay || 'cash',
      to: d.to || '',
      by: d.by || ''
    };
  }
  function delivMatches(q) {
    var raw = String(q || '').trim().toLowerCase();
    var digits = normPhone(raw);
    if (raw.length < 2) return [];
    return S.invoices.filter(function (x) {
      var o = String(x.origNo || '').toLowerCase();
      var cu = String(x.cust || '').toLowerCase();
      var s = String(x.serial || '');
      var p = String(x.phone || '');
      return (o && o.indexOf(raw) > -1) || (cu && cu.indexOf(raw) > -1) || (s && s.indexOf(raw) > -1) ||
        (digits && p.indexOf(digits) > -1) || (p && p.indexOf(raw) > -1);
    }).sort(function (a, b) { return num(b.serial) - num(a.serial); });
  }
  function delivSearchHTML() {
    return '<div class="sect"><h3>تسليم برقم</h3><div class="body">' +
      '<div class="field"><label for="d_q">دوّر برقم الفاتورة الأصلي أو سيريال البرنامج أو جوال الزبونة</label>' +
      '<input id="d_q" inputmode="search" autocomplete="off" placeholder="مثال: 1204 أو 12345 أو 0551234567"></div>' +
      '<div id="d_res"></div></div></div>';
  }
  function bindDelivSearch() {
    var q = document.getElementById('d_q'), box = document.getElementById('d_res');
    if (!q || !box) return;
    function paint() {
      var raw = String(q.value || '').trim();
      if (raw.length < 2) { box.innerHTML = '<p class="note">اكتب رقم الفاتورة أو السيريال أو جوال الزبونة.</p>'; return; }
      var arr = delivMatches(raw);
      if (!arr.length) { box.innerHTML = '<p class="note">مفيش فاتورة بالرقم ده.</p>'; return; }
      box.innerHTML = arr.slice(0, 15).map(function (x) {
        return '<button class="dayrow" data-act="delivpick" data-id="' + x.id + '">' +
          '<span class="dd"><b>#' + esc(invNo(x)) + (x.cust ? ' · ' + esc(x.cust) : '') + '</b>' +
            '<i>سيريال ' + esc(x.serial) + (x.phone ? ' · ' + esc(x.phone) : '') + '</i></span>' +
          '<span class="dn">' + hijri(x.invDate) + ' هـ</span>' +
          '<span class="dm">' + money(remaining(x)) + '</span>' +
          '<span class="ds ' + (isDelivered(x) ? 'ok' : '') + '">' + (isDelivered(x) ? 'مسلَّمة' : 'مفتوحة') + '</span>' +
          '</button>';
      }).join('');
    }
    q.addEventListener('input', paint);
    paint();
  }
  function renderDeliv() {
    var inv = view.id ? getInv(view.id) : null;
    if (!inv) {
      app.innerHTML = topbar('<button class="icon-btn" id="back" aria-label="رجوع">✕</button>') +
        '<main class="wrap narrow">' + delivSearchHTML() + '</main>';
      document.getElementById('back').addEventListener('click', backToList);
      bindDelivSearch();
      return;
    }
    var d = delivInfo(inv);
    var rem = remaining(inv);
    var today = todayISO();
    var initDate = isDelivered(inv) ? d.date : today;
    var initPaid = isDelivered(inv) ? d.paid : rem;
    app.innerHTML = topbar('<button class="icon-btn" id="back" aria-label="رجوع">✕</button>') +
      '<main class="wrap narrow">' +
        delivSearchHTML() +
        '<div class="card form">' +
          '<div class="hd"><h2>تسليم فاتورة رقم ' + esc(inv.serial) + '</h2>' +
            '<p>' + esc(inv.cust || 'زبونة') + (inv.phone ? ' — ' + esc(inv.phone) : '') +
            ' · المتبقي قبل التسليم: <b>' + money(rem) + ' ' + esc(cur()) + '</b></p></div>' +
          '<div class="form-grid">' +
            dateFieldHTML('d_date', 'تاريخ التسليم', initDate) +
            '<div class="field"><label for="d_paid">المبلغ المسدد الآن (' + esc(cur()) + ')</label>' +
              '<input id="d_paid" type="number" inputmode="decimal" step="0.01" min="0" value="' + (initPaid === '' ? '' : num(initPaid)) + '">' +
              '<p class="dhint" id="d_paid_h"></p></div>' +
            '<div class="field"><label for="d_pay">طريقة الدفع</label><select id="d_pay">' +
              '<option value="cash"' + (d.pay === 'cash' ? ' selected' : '') + '>كاش</option>' +
              '<option value="net"' + (d.pay === 'net' ? ' selected' : '') + '>شبكة (مدى/بطاقة)</option>' +
              '<option value="transfer"' + (d.pay === 'transfer' ? ' selected' : '') + '>تحويل</option>' +
            '</select></div>' +
            '<div class="field full"><label for="d_to">اسم المستلم (اختياري)</label>' +
              '<input id="d_to" placeholder="مين استلم الطلب؟" value="' + esc(d.to) + '"></div>' +
          '</div>' +
          '<div class="remaining-box"><span>المتبقي بعد التسليم</span><b id="d_rem">' + money(rem) + ' ' + esc(cur()) + '</b></div>' +
          '<div class="form-actions">' +
            '<button class="btn primary" id="d_save">حفظ التسليم</button>' +
            '<button class="btn gold" id="d_saveprint">حفظ وطباعة سند تسليم</button>' +
            '<button class="btn ghost" id="d_cancel">رجوع</button>' +
          '</div>' +
        '</div>' +
      '</main>';

    var paidEl = document.getElementById('d_paid');
    var remEl = document.getElementById('d_rem');
    var hintEl = document.getElementById('d_paid_h');
    function paint() {
      var v = num(paidEl.value);
      var left = num(inv.total) - num(inv.deposit) - v;
      remEl.textContent = money(left) + ' ' + cur();
      hintEl.textContent = v > rem ? 'أكبر من المتبقي (' + money(rem) + ')' : 'المتبقي قبل التسليم ' + money(rem) + ' ' + cur();
    }
    paidEl.addEventListener('input', paint);
    paint();

    function save(goPrint) {
      var iso = document.getElementById('d_date').value;
      if (!iso) { toast('اختار تاريخ التسليم'); return; }
      inv.deliv = {
        date: iso,
        paid: num(paidEl.value),
        pay: document.getElementById('d_pay').value || 'cash',
        to: document.getElementById('d_to').value.trim(),
        by: (me() || {}).name || '',
        at: new Date().toISOString()
      };
      if (!inv.delivPlan && inv.delivDate && inv.delivDate !== iso) inv.delivPlan = inv.delivDate;
      inv.delivDate = iso;
      persist();
      prnPushOne(inv);
      toast('تم تسجيل التسليم');
      if (goPrint) { view.name = 'dprint'; view.size = 'a4'; render(); }
      else { backToList(); }
    }
    bindDelivSearch();
    document.getElementById('back').addEventListener('click', backToList);
    document.getElementById('d_cancel').addEventListener('click', backToList);
    document.getElementById('d_save').addEventListener('click', function () { save(false); });
    document.getElementById('d_saveprint').addEventListener('click', function () { save(true); });
  }

  function delivThermalBody(inv) {
    var c = cur(), d = delivInfo(inv);
    function line(l, v) { return '<div class="th-line"><span>' + l + '</span><b>' + v + '</b></div>'; }
    var dateHtml = d.date
      ? '<b class="dh">' + hijri(d.date) + ' <i class="hs">هـ</i><span class="dg">' + fmtDate(d.date) + ' م</span></b>'
      : '<b>—</b>';
    return '' +
      '<div class="th-shop">' + esc(shopName()) + '</div>' +
      '<div class="th-sub">سند تسليم</div>' +
      '<hr class="th-hr">' +
      '<div class="th-serial"><div class="lbl">رقم الفاتورة</div><div class="num">#' + esc(invNo(inv)) + '</div>' +
        '<div class="sn">' + snLine(inv) + '</div></div>' +
      line('اسم الزبونة', esc(inv.cust || '—')) +
      (inv.phone ? line('رقم الجوال', esc(inv.phone)) : '') +
      '<div class="th-line"><span>تاريخ التسليم الفعلي</span>' + dateHtml + '</div>' +
      line('اسم المصمم', esc(inv.designer || '—')) +
      line('اسم الخياط', esc(inv.tailor || '—')) +
      line('اسم الفني الثالث', esc(inv.tech3 || '—')) +
      (d.to ? line('المستلم', esc(d.to)) : '') +
      '<hr class="th-hr">' +
      '<div class="th-amt">' +
        '<div class="th-line"><span>إجمالي الفاتورة</span><b>' + money(inv.total) + ' ' + esc(c) + '</b></div>' +
        '<div class="th-line"><span>عربون مدفوع قبل</span><b>' + money(inv.deposit) + ' ' + esc(c) + '</b></div>' +
        '<div class="th-line"><span>مدفوع عند التسليم</span><b>' + money(d.paid) + ' ' + esc(c) + '</b></div>' +
        '<div class="th-line due"><span>المتبقي</span><b>' + money(remaining(inv)) + ' ' + esc(c) + '</b></div>' +
      '</div>' +
      '<div class="th-sign">توقيع المستلم: ............................</div>' +
      '<div class="th-thanks">شكراً لتعاملكم</div>' +
      '<div class="th-comp">للشكاوى وخدمة العملاء: ' + esc(complaints()) + '</div>';
  }
  function delivA4Body(inv) {
    var c = cur(), d = delivInfo(inv);
    return '' +
      '<div class="sh-head">' +
        '<div><div class="sh-shop">' + esc(shopName()) + '</div><div class="sh-sub">سند تسليم</div></div>' +
        '<div class="sh-serial"><div class="lbl">رقم الفاتورة</div><div class="num">#' + esc(invNo(inv)) + '</div>' +
          '<div class="sn">' + snLine(inv) + '</div></div>' +
      '</div>' +
      '<div class="sh-meta">' +
        '<div class="sh-box"><span>اسم الزبونة</span><b>' + esc(inv.cust || '—') + '</b></div>' +
        '<div class="sh-box"><span>رقم الجوال</span><b>' + esc(inv.phone || '—') + '</b></div>' +
      '</div>' +
      '<div class="sh-meta" style="grid-template-columns:repeat(3,minmax(0,1fr))">' +
        '<div class="sh-box"><span>تاريخ الفاتورة</span>' + dateCell(inv.invDate) + '</div>' +
        '<div class="sh-box"><span>تاريخ التسليم الفعلي</span>' + dateCell(d.date) + '</div>' +
        '<div class="sh-box"><span>المستلم</span><b>' + esc(d.to || '—') + '</b></div>' +
      '</div>' +
      '<div class="sh-staff">' +
        '<div class="sh-box"><span>اسم المصمم</span><b>' + esc(inv.designer || '—') + '</b></div>' +
        '<div class="sh-box"><span>اسم الخياط</span><b>' + esc(inv.tailor || '—') + '</b></div>' +
        '<div class="sh-box"><span>اسم الفني الثالث</span><b>' + esc(inv.tech3 || '—') + '</b></div>' +
      '</div>' +
      '<table class="sh-amt">' +
        '<tr><th>إجمالي الفاتورة</th><td>' + money(inv.total) + ' ' + esc(c) + '</td></tr>' +
        '<tr><th>عربون مدفوع قبل</th><td>' + money(inv.deposit) + ' ' + esc(c) + '</td></tr>' +
        '<tr><th>مدفوع عند التسليم (' + payLabel(d.pay) + ')</th><td>' + money(d.paid) + ' ' + esc(c) + '</td></tr>' +
        '<tr class="due"><th>المتبقي</th><td>' + money(remaining(inv)) + ' ' + esc(c) + '</td></tr>' +
      '</table>' +
      '<div class="sh-sign" style="margin-top:14mm">' +
        '<div>توقيع المستلم</div><div>الختم</div>' +
      '</div>' +
      '<div class="sh-foot"><span>' + esc(shopName()) + '</span>' +
        '<span>للشكاوى وخدمة العملاء: ' + esc(complaints()) + '</span>' +
        '<span>طُبع في ' + fmtStamp() + '</span>' +
        (S.settings.qr ? '<img class="sh-qr" src="review-qr.svg" alt="QR">' : '') + '</div>';
  }
  function delivSheet(inv, size) {
    var tpl = size === 'thermal' ? 'thermal' : (size === 'a4r' ? 'a4r' : 'a4');
    var c = calibFor(tpl);
    var style = '--dx:' + c.x + 'mm;--dy:' + c.y + 'mm;--k:' + c.k;
    var grid = c.grid ? gridHTML(tpl) : '';
    var inner;
    if (tpl === 'a4r') {
      var qr = S.settings.qr
        ? '<div class="a4r-qrin"><img src="review-qr.svg" alt="QR"><div class="a4r-qcap">امسح الكود وقيّمنا على جوجل</div></div>'
        : '';
      inner = '<div class="a4r-wrap"><div class="sheet thermal a4r-col">' + delivThermalBody(inv) + qr + '</div></div>';
      return '<div class="sheet a4r' + (S.settings.a4rPos === 'center' ? ' pos-center' : '') + '" style="' + style + '">' +
        grid + '<div class="sheet-in">' + inner + '</div></div>';
    }
    inner = tpl === 'thermal' ? delivThermalBody(inv) : delivA4Body(inv);
    return '<div class="sheet ' + tpl + '" style="' + style + '">' + grid + '<div class="sheet-in">' + inner + '</div></div>';
  }
  function renderDelivPrint() {
    var inv = getInv(view.id);
    if (!inv) { backToList(); return; }
    var size = ['a4', 'a4r', 'thermal'].indexOf(view.size) >= 0 ? view.size : 'a4';
    view.size = size;
    var names = { a4: 'A4', a4r: 'حراري على A4', thermal: 'حراري 80مم' };
    app.innerHTML = topbar('<button class="icon-btn" id="back" aria-label="رجوع">✕</button>') +
      '<main class="wrap">' +
        '<div class="pv-head"><div class="seg" id="seg">' +
          ['a4', 'a4r', 'thermal'].map(function (k) {
            return '<button data-size="' + k + '" class="' + (size === k ? 'on' : '') + '">' + names[k] + '</button>';
          }).join('') +
        '</div></div>' +
        '<p class="pv-note">سند تسليم فاتورة #' + esc(inv.serial) + '.</p>' +
        '<div class="pv-stage"><div class="pv-inner" id="pvInner">' + delivSheet(inv, size) + '</div></div>' +
        '<div class="pv-actions">' +
          '<button class="btn primary" id="printBtn">طباعة سند التسليم</button>' +
          '<button class="btn ghost" id="editBtn">تعديل بيانات التسليم</button>' +
          '<button class="btn ghost" id="listBtn">كل الفواتير</button>' +
        '</div>' +
      '</main>';
    fitBoxes(document.getElementById('pvInner'));
    fitSheet();
    document.getElementById('seg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-size]');
      if (!b) return;
      view.size = b.getAttribute('data-size');
      render();
    });
    document.getElementById('back').addEventListener('click', backToList);
    document.getElementById('listBtn').addEventListener('click', backToList);
    document.getElementById('editBtn').addEventListener('click', function () { view.name = 'deliv'; render(); });
    document.getElementById('printBtn').addEventListener('click', function () {
      printHTML(delivSheet(inv, view.size), view.size);
    });
  }

  /* ---------------- nav ---------------- */
  function tabbar(active) {
    var items = [{ k: 'list', t: 'الفواتير', i: '🧾' }];
    if (isAdmin()) {
      items.push({ k: 'day', t: 'اليومية', i: '📅' });
      items.push({ k: 'users', t: 'المستخدمين', i: '👤' });
      items.push({ k: 'settings', t: 'الإعدادات', i: '⚙' });
    }
    if (items.length < 2) return '';
    return '<nav class="tabbar">' + items.map(function (x) {
      return '<button data-act="tab" data-tab="' + x.k + '" class="' + (active === x.k ? 'on' : '') + '">' +
        '<span class="ti">' + x.i + '</span><span>' + x.t + '</span></button>';
    }).join('') + '</nav>';
  }

  /* ---------------- events / render ---------------- */
  app.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-act]');
    if (!b) return;
    var id = b.getAttribute('data-id');
    var act = b.getAttribute('data-act');
    if (act === 'print') { view.name = 'preview'; view.id = id; view.size = 'a4'; render(); }
    else if (act === 'edit') { openForm(id); }
    else if (act === 'send') { view.name = 'send'; view.id = id; render(); }
    else if (act === 'deliv') { view.name = 'deliv'; view.id = id; render(); }
    else if (act === 'delivnew') { view.name = 'deliv'; view.id = null; render(); }
    else if (act === 'delivpick') { view.name = 'deliv'; view.id = id; render(); }
    else if (act === 'dprint') { view.name = 'dprint'; view.id = id; view.size = 'a4'; render(); }
    else if (act === 'logout') { logout(); }
    else if (act === 'tab') {
      var tab = b.getAttribute('data-tab');
      if (tab === 'day' && !view.day) view.day = todayISO();
      view.name = tab; view.id = null;
      render();
    }
    else if (act === 'day') { view.day = b.getAttribute('data-day') || view.day || todayISO(); view.name = 'day'; render(); }
    else if (act === 'daymove') {
      view.day = shiftDay(view.day || todayISO(), parseInt(b.getAttribute('data-n'), 10) || 0);
      render();
    }
    else if (act === 'daytoday') { view.day = todayISO(); render(); }
    else if (act === 'close') { view.name = 'close'; render(); }
    else if (act === 'dayprint') { view.name = 'dayprint'; view.size = 'a4'; render(); }
    else if (act === 'expdel') {
      var rec = dayRec(view.day || todayISO());
      rec.expenses = rec.expenses.filter(function (x) { return x.id !== id; });
      persist();
      toast('تم حذف المصروف');
      render();
    }
    else if (act === 'upin') {
      var u = users().filter(function (x) { return x.id === id; })[0];
      if (!u) return;
      var np = prompt('رقم الدخول الجديد لـ ' + u.name + ' (4 إلى 6 أرقام)', '');
      if (np === null) return;
      if (!pinOK(np.trim())) { toast('الرقم لازم 4 إلى 6 أرقام'); return; }
      u.pin = np.trim();
      persist();
      toast('تم تغيير الرقم');
      render();
    }
    else if (act === 'udel') {
      if (users().length <= 1) { toast('لازم يفضل مستخدم واحد على الأقل'); return; }
      var uu = users().filter(function (x) { return x.id === id; })[0];
      if (!uu) return;
      if (!confirm('تحذف المستخدم ' + uu.name + '؟')) return;
      S.users = users().filter(function (x) { return x.id !== id; });
      persist();
      toast('تم الحذف');
      render();
    }
    else if (act === 'del') {
      if (!isAdmin()) { toast('الحذف للمدير بس'); return; }
      var inv = getInv(id);
      if (!inv) return;
      if (!confirm('تحذف فاتورة سيريال #' + inv.serial + '؟ السيريال مش هيتكرر تاني.')) return;
      S.invoices = S.invoices.filter(function (x) { return x.id !== id; });
      persist();
      toast('تم الحذف');
      render();
    }
  });

  function render() {
    if (!me()) { renderLogin(); window.scrollTo(0, 0); return; }
    if (view.name === 'form') renderForm();
    else if (view.name === 'preview') renderPreview();
    else if (view.name === 'settings') renderSettings();
    else if (view.name === 'calib') renderCalib();
    else if (view.name === 'send') renderSend();
    else if (view.name === 'deliv') renderDeliv();
    else if (view.name === 'dprint') renderDelivPrint();
    else if (view.name === 'day') renderDay();
    else if (view.name === 'close') renderClose();
    else if (view.name === 'dayprint') renderDayPrint();
    else if (view.name === 'users') renderUsers();
    else renderList();
    window.scrollTo(0, 0);
  }

  render();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();
