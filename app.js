/* خياط — فواتير الخياطة */
(function () {
  'use strict';

  var LS = 'khayyat_v1';
  var SIZES = {
    a4: { name: 'A4', page: 'A4 portrait' },
    a5: { name: 'A5', page: 'A5 portrait' },
    a4r: { name: 'حراري على A4', page: 'A4 portrait' },
    thermal: { name: 'حراري 80مم', page: '80mm 140mm' }
  };

  var app = document.getElementById('app');
  var printRoot = document.getElementById('printRoot');
  var toastEl = document.getElementById('toast');
  var pageStyle = document.createElement('style');
  document.head.appendChild(pageStyle);

  var S = load();
  var view = { name: 'list', id: null, size: 'a4', q: '' };
  var toastTimer = null;
  var deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredPrompt = e; });

  /* ---------------- storage ---------------- */
  function defaults() {
    return {
      v: 1, counter: 0, invoices: [],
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
    return '<div class="field"><label for="' + id + '">' + label + '</label>' +
      '<div class="datewrap">' +
        '<input id="' + id + '" type="text" inputmode="numeric" autocomplete="off" placeholder="يوم/شهر/سنة" value="' + (iso ? fmtDate(iso) : '') + '">' +
        '<button type="button" class="calbtn" data-cal="' + id + '" aria-label="اختيار من التقويم">' +
          '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>' +
        '</button>' +
        '<input type="date" class="nativedate" id="' + id + '_native" value="' + (iso || '') + '" tabindex="-1" aria-hidden="true">' +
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
  function remaining(inv) { return num(inv.total) - num(inv.deposit); }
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
        (right || '<button class="icon-btn" id="goSettings" title="الإعدادات" aria-label="الإعدادات">⚙</button>') +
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
          '<span class="orig">أصلي: ' + esc(inv.origNo || '—') + '</span>' +
          '<span class="dates">فاتورة ' + hijri(inv.invDate) + ' هـ · تسليم ' + hijri(inv.delivDate) + ' هـ' +
            '<span class="dg2">' + fmtDate(inv.invDate) + ' · ' + fmtDate(inv.delivDate) + ' م</span></span>' +
        '</div>' +
        '<div class="card-body">' +
          '<div class="names">' +
            (inv.phone ? '<span>جوال الزبونة:</span> ' + esc(inv.phone) + ' ' : '') +
            '<span>الخياط:</span> ' + esc(inv.tailor || '—') +
            '<span>المعلم:</span> ' + esc(inv.teacher || '—') +
            '<span>الفني الثالث:</span> ' + esc(inv.tech3 || '—') +
          '</div>' +
          '<div class="money-row">' +
            '<span class="pill">الإجمالي <b>' + money(inv.total) + '</b></span>' +
            '<span class="pill">العربون <b>' + money(inv.deposit) + '</b></span>' +
            '<span class="pill due">المتبقي <b>' + money(rem) + '</b> ' + esc(cur()) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="card-actions">' +
          '<button class="btn primary sm" data-act="print" data-id="' + inv.id + '">طباعة</button>' +
          '<button class="btn ghost sm" data-act="send" data-id="' + inv.id + '">إرسال للزبونة</button>' +
          '<button class="btn ghost sm" data-act="edit" data-id="' + inv.id + '">تعديل</button>' +
          '<button class="btn danger sm" data-act="del" data-id="' + inv.id + '">حذف</button>' +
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
    return '<div class="list">' + arr.map(cardHTML).join('') + '</div>';
  }
  function renderList() {
    app.innerHTML = topbar() +
      '<main class="wrap">' +
        '<div class="stats">' +
          '<div class="stat"><span>عدد الفواتير</span><b>' + S.invoices.length + '</b></div>' +
          '<div class="stat"><span>إجمالي المتبقي</span><b>' + money(dueTotal()) + ' <small>' + esc(cur()) + '</small></b></div>' +
        '</div>' +
        '<div class="search"><span class="ico">🔍</span>' +
          '<input id="q" type="search" inputmode="search" placeholder="ابحث بالسيريال أو الرقم الأصلي أو الاسم أو الجوال" value="' + esc(view.q) + '"></div>' +
        '<div id="listBox">' + listHTML() + '</div>' +
        appFoot() +
      '</main>' +
      '<button class="fab" id="newInv">＋ فاتورة جديدة</button>';

    var q = document.getElementById('q');
    q.addEventListener('input', function () {
      view.q = q.value;
      document.getElementById('listBox').innerHTML = listHTML();
    });
    document.getElementById('newInv').addEventListener('click', function () { openForm(null); });
    document.getElementById('goSettings').addEventListener('click', function () { view.name = 'settings'; render(); });
  }

  /* ---------------- form ---------------- */
  function openForm(id) {
    view.name = 'form'; view.id = id || null; render();
  }
  function renderForm() {
    var inv = view.id ? getInv(view.id) : null;
    var isNew = !inv;
    var nextSerial = S.counter + 1;
    var v = inv || {
      serial: nextSerial, origNo: '', invDate: todayISO(), delivDate: '',
      tailor: S.settings.tailor || '', teacher: S.settings.teacher || '', tech3: S.settings.tech3 || '',
      total: '', deposit: ''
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
            dateFieldHTML('f_invDate', 'تاريخ الفاتورة', v.invDate) +
            dateFieldHTML('f_deliv', 'تاريخ التسليم', v.delivDate) +
            '<div class="field"><label for="f_tailor">اسم الخياط</label>' +
              '<input id="f_tailor" placeholder="اسم الخياط" value="' + esc(v.tailor) + '"></div>' +
            '<div class="field"><label for="f_teacher">اسم المعلم</label>' +
              '<input id="f_teacher" placeholder="اسم المعلم" value="' + esc(v.teacher) + '"></div>' +
            '<div class="field full"><label for="f_tech3">الفني الثالث</label>' +
              '<input id="f_tech3" placeholder="اسم الفني الثالث" value="' + esc(v.tech3) + '"></div>' +
            '<div class="field full"><label for="f_phone">جوال الزبونة (اختياري — بيستخدم في الإرسال واتساب)</label>' +
              '<input id="f_phone" inputmode="tel" autocomplete="tel" placeholder="05xxxxxxxx" value="' + esc(v.phone || '') + '">' +
              '<p class="dhint" id="f_phone_h">' + (v.phone ? 'رقم صحيح: ' + esc(normPhone(v.phone)) : 'اكتب 10 أرقام تبدأ بـ 05') + '</p></div>' +
          '</div>' +
          '<div class="amounts">' +
            '<div class="field"><label for="f_total">إجمالي المبلغ (' + esc(cur()) + ')</label>' +
              '<input id="f_total" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" value="' + (v.total === '' ? '' : num(v.total)) + '"></div>' +
            '<div class="field"><label for="f_deposit">العربون (' + esc(cur()) + ')</label>' +
              '<input id="f_deposit" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" value="' + (v.deposit === '' ? '' : num(v.deposit)) + '"></div>' +
          '</div>' +
          '<div class="remaining-box"><span>المبلغ المتبقي</span><b id="remLive">' + money(0) + ' ' + esc(cur()) + '</b></div>' +
          '<div class="form-actions">' +
            '<button class="btn primary" id="saveBtn">' + (isNew ? 'حفظ الفاتورة' : 'حفظ التعديل') + '</button>' +
            '<button class="btn ghost" id="cancelBtn">رجوع</button>' +
          '</div>' +
        '</div>' +
      '</main>';

    ['f_invDate', 'f_deliv'].forEach(function (id) {
      var txt = document.getElementById(id);
      var nat = document.getElementById(id + '_native');
      var hint = document.getElementById(id + '_h');
      var phEl = document.getElementById('f_phone'), phHint = document.getElementById('f_phone_h');
      if (phEl && phHint) phEl.addEventListener('input', function () {
        var n = normPhone(phEl.value);
        phHint.textContent = !n ? 'اكتب 10 أرقام تبدأ بـ 05' : (phoneOK(n) ? 'رقم صحيح: ' + n : 'لسه ناقص أو مش صحيح (' + n.length + ' رقم)');
      });
      function updHint(iso) {
        if (hint) hint.textContent = iso ? 'هجري: ' + hijri(iso) + ' هـ' : 'هجري: —';
      }
      txt.addEventListener('input', function () { updHint(parseDate(txt.value)); });
      txt.addEventListener('blur', function () {
        var iso = parseDate(txt.value);
        if (iso) { txt.value = fmtDate(iso); updHint(iso); }
      });
      nat.addEventListener('change', function () {
        if (nat.value) { txt.value = fmtDate(nat.value); updHint(nat.value); }
      });
      var btn = document.querySelector('[data-cal="' + id + '"]');
      btn.addEventListener('click', function () {
        var iso = parseDate(txt.value) || todayISO();
        nat.value = iso;
        try { if (nat.showPicker) { nat.showPicker(); return; } } catch (e) {}
        nat.focus(); nat.click();
      });
    });

    var totalEl = document.getElementById('f_total');
    var depEl = document.getElementById('f_deposit');
    function live() {
      document.getElementById('remLive').textContent = money(num(totalEl.value) - num(depEl.value)) + ' ' + cur();
    }
    totalEl.addEventListener('input', live);
    depEl.addEventListener('input', live);
    live();

    document.getElementById('back').addEventListener('click', backToList);
    document.getElementById('cancelBtn').addEventListener('click', backToList);
    document.getElementById('saveBtn').addEventListener('click', function () {
      var data = {
        origNo: document.getElementById('f_orig').value.trim(),
        invDate: parseDate(document.getElementById('f_invDate').value) || '',
        delivDate: parseDate(document.getElementById('f_deliv').value) || '',
        tailor: document.getElementById('f_tailor').value.trim(),
        teacher: document.getElementById('f_teacher').value.trim(),
        tech3: document.getElementById('f_tech3').value.trim(),
        phone: normPhone(document.getElementById('f_phone').value),
        total: num(totalEl.value),
        deposit: num(depEl.value)
      };
      var rawPhone = document.getElementById('f_phone').value.trim();
      if (rawPhone && !phoneOK(rawPhone)) {
        toast('جوال الزبونة لازم 10 أرقام تبدأ بـ 05');
        document.getElementById('f_phone').focus();
        return;
      }
      if (!data.invDate) {
        toast('تاريخ الفاتورة: اكتب يوم/شهر/سنة');
        document.getElementById('f_invDate').focus();
        return;
      }
      if (!totalEl.value.trim() && !data.deposit) {
        toast('اكتب إجمالي المبلغ الأول');
        totalEl.focus();
        return;
      }
      var saved;
      if (isNew) {
        saved = Object.assign({ id: uid(), serial: S.counter + 1, createdAt: new Date().toISOString() }, data);
        S.counter = saved.serial;
        S.invoices.push(saved);
      } else {
        Object.assign(inv, data);
        saved = inv;
      }
      persist();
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
          '<div class="sh-serial"><div class="lbl">سيريال</div><div class="num">#' + esc(inv.serial) + '</div></div>' +
        '</div>' +
        '<div class="sh-meta">' +
          '<div class="sh-box"><span>تاريخ الفاتورة</span>' + dateCell(inv.invDate) + '</div>' +
          '<div class="sh-box"><span>تاريخ التسليم</span>' + dateCell(inv.delivDate) + '</div>' +
          '<div class="sh-box"><span>رقم الفاتورة الأصلي</span><b>' + esc(inv.origNo || '—') + '</b></div>' +
        '</div>' +
        '<div class="sh-staff">' +
          '<div class="sh-box"><span>اسم الخياط</span><b>' + esc(inv.tailor || '—') + '</b></div>' +
          '<div class="sh-box"><span>اسم المعلم</span><b>' + esc(inv.teacher || '—') + '</b></div>' +
          '<div class="sh-box"><span>الفني الثالث</span><b>' + esc(inv.tech3 || '—') + '</b></div>' +
        '</div>' +
        '<table class="sh-amt">' +
          '<tr><th>إجمالي المبلغ</th><td>' + money(inv.total) + ' ' + esc(c) + '</td></tr>' +
          '<tr><th>مبلغ العربون</th><td>' + money(inv.deposit) + ' ' + esc(c) + '</td></tr>' +
          '<tr class="due"><th>المبلغ المتبقي</th><td>' + money(remaining(inv)) + ' ' + esc(c) + '</td></tr>' +
        '</table>' +
        '<div class="sh-foot"><span>' + esc(shopName()) + '</span>' +
          '<span>للشكاوى وخدمة العملاء: ' + esc(complaints()) + '</span>' +
          '<span>طُبعت في ' + fmtStamp() + '</span>' +
          (S.settings.qr ? '<img class="sh-qr" src="review-qr.svg" alt="QR">' : '') + '</div>' +
      '</div>';
  }
  function a4ReceiptSheet(inv) {
    var t = thermalSheet(inv).replace(/^\s*<div class="sheet thermal">/, '<div class="sheet thermal a4r-col">');
    return '<div class="a4r-wrap">' + t + '</div>' +
      (S.settings.qr ? '<div class="a4r-qr"><img src="review-qr.svg" alt="QR"></div>' : '');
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
        '<div class="th-serial"><div class="lbl">سيريال</div><div class="num">#' + esc(inv.serial) + '</div></div>' +
        line('رقم الفاتورة الأصلي', inv.origNo) +
        dateLine('تاريخ الفاتورة', inv.invDate) +
        dateLine('تاريخ التسليم', inv.delivDate) +
        '<hr class="th-hr">' +
        line('الخياط', inv.tailor) +
        line('المعلم', inv.teacher) +
        line('الفني الثالث', inv.tech3) +
        '<hr class="th-hr">' +
        '<div class="th-amt">' +
          '<div class="th-line total"><span>الإجمالي</span><b>' + money(inv.total) + ' ' + esc(c) + '</b></div>' +
          '<div class="th-line"><span>العربون</span><b>' + money(inv.deposit) + ' ' + esc(c) + '</b></div>' +
          '<div class="th-line due"><span>المتبقي</span><b>' + money(remaining(inv)) + ' ' + esc(c) + '</b></div>' +
        '</div>' +
        '<div class="th-thanks">شكراً لتعاملكم</div>' +
        '<div class="th-comp">للشكاوى وخدمة العملاء: ' + esc(complaints()) + '</div>' +
      '</div>';
  }
  var PAGE_DIMS = { a4: [210, 297], a5: [148, 210], a4r: [210, 297], thermal: [80, 140] };
  function paperDims(size) {
    return PAGE_DIMS[size] || [210, 297];
  }
  function pageSizeFor(size) {
    return (SIZES[size] && SIZES[size].page) || 'A4 portrait';
  }
  function ensureCalib() {
    if (!S.settings.calib) S.settings.calib = {};
    ['a4', 'a5', 'a4r', 'thermal'].forEach(function (k) {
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
    var html = size === 'thermal' ? thermalSheet(inv) : (size === 'a4r' ? a4ReceiptSheet(inv) : wideSheet(inv, size));
    var inner = html.replace(/^\s*<div class="sheet [^"]*">/, '').replace(/<\/div>\s*$/, '');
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
  function doPrint(inv) {
    pageStyle.textContent = '@page{size:' + pageSizeFor(view.size) + ';margin:0}';
    printRoot.innerHTML = sheetFor(inv, view.size);
    fitBoxes(printRoot);
    setTimeout(function () { window.print(); }, 150);
  }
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
      pageStyle.textContent = '@page{size:' + pageSizeFor(view.size) + ';margin:0}';
      printRoot.innerHTML = sheetFor(sampleInvoice(), view.size);
      fitBoxes(printRoot);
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
        '</div></div>' +
        '<div class="sect"><h3>أسماء افتراضية</h3><div class="body">' +
          '<div class="field"><label for="s_tailor">اسم الخياط</label><input id="s_tailor" value="' + esc(st.tailor) + '"></div>' +
          '<div class="field"><label for="s_teacher">اسم المعلم</label><input id="s_teacher" value="' + esc(st.teacher) + '"></div>' +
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
          '<p class="note" style="margin-top:0">لو بتطبع على ورق فواتير مطبوع جاهز، اضبط إزاحة كل قالب (A4 / A5 / عريضة / حراري) وحجم الخط من هنا — كل قالب بيتحفظ لوحده.</p>' +
          '<button class="btn ghost" id="calibOpen">فتح معايرة الطباعة</button>' +
        '</div></div>' +
        '<div class="sect"><h3>نسخة احتياطية</h3><div class="body">' +
          '<div class="row-btns">' +
            '<button class="btn ghost" id="expBtn">تصدير نسخة</button>' +
            '<button class="btn ghost" id="impBtn">استيراد نسخة</button>' +
            '<input id="impFile" type="file" accept="application/json,.json" style="display:none">' +
          '</div>' +
          '<p class="note">البيانات محفوظة على الجهاز ده بس. صدّر نسخة لو هتفتح البرنامج من جهاز تاني أو عايز تأمّنها.</p>' +
        '</div></div>' +
        '<div class="form-actions"><button class="btn primary block" id="saveSet">حفظ الإعدادات</button></div>' +
        appFoot() +
      '</main>';

    document.getElementById('back').addEventListener('click', backToList);
    document.getElementById('saveSet').addEventListener('click', function () {
      st.shop = document.getElementById('s_shop').value.trim();
      st.currency = document.getElementById('s_cur').value.trim() || 'ر.س';
      st.tailor = document.getElementById('s_tailor').value.trim();
      st.teacher = document.getElementById('s_teacher').value.trim();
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
    document.getElementById('impBtn').addEventListener('click', function () { document.getElementById('impFile').click(); });
    document.getElementById('impFile').addEventListener('change', importData);
  }
  function exportData() {
    var blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'khayyat-backup-' + todayISO() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
    toast('تم تصدير النسخة');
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
        S = { v: 1, invoices: o.invoices, counter: Number(o.counter) || maxSerial(), settings: Object.assign(d.settings, o.settings || {}) };
        persist();
        toast('تم استيراد ' + S.invoices.length + ' فاتورة');
        backToList();
      } catch (err) {
        toast('الملف مش نسخة صحيحة');
      }
    };
    r.readAsText(f);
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
    else if (act === 'del') {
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
    if (view.name === 'form') renderForm();
    else if (view.name === 'preview') renderPreview();
    else if (view.name === 'settings') renderSettings();
    else if (view.name === 'calib') renderCalib();
    else if (view.name === 'send') renderSend();
    else renderList();
    window.scrollTo(0, 0);
  }

  render();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();
