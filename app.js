'use strict';
/* מעטפות: מתנות באירועים. הכל נשמר רק במכשיר, בלי שרת ובלי חשבון. */
(function () {
  if (window.top !== window.self) {
    document.documentElement.innerHTML = '';
    return;
  }

  const LS = 'envelopes.device';
  const EVENTS = [
    { id: 'wedding', label: 'חתונה', emoji: '💍' },
    { id: 'henna', label: 'חינה', emoji: '✨' },
    { id: 'bar_mitzvah', label: 'בר מצווה', emoji: '🎂' },
    { id: 'bat_mitzvah', label: 'בת מצווה', emoji: '🎂' },
    { id: 'brit', label: 'ברית', emoji: '👶' },
    { id: 'britah', label: 'בריתה', emoji: '👶' },
  ];
  const PRESETS = [250, 300, 500, 700, 800, 1000, 1500];
  const SAMPLES = [
    { eventType: 'wedding', hostName: 'רותם ורביב', attended: true, partyType: 'couple', partyCount: 2, amountGiven: 1500 },
    { eventType: 'henna', hostName: 'רותם ורביב', attended: true, partyType: 'couple', partyCount: 2, amountGiven: 800 },
    { eventType: 'britah', hostName: 'אוראל חן', attended: false, partyType: 'couple', partyCount: 2, amountGiven: 300 },
  ];

  const $view = document.getElementById('view');
  const $dlg = document.getElementById('dlg');
  const $nav = document.getElementById('nav');

  let data = load();
  let screen = 'home';
  let editingId = null;
  let returnTo = 'home';
  let form = blankForm();
  let query = '';
  let eventFilter = 'all';
  let attendFilter = 'all';
  let rizikaId = null;
  let rizikaDraft = '';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) {
    return Math.round(Number(n) || 0).toLocaleString('he-IL');
  }
  function money(n) { return fmt(n) + ' ₪'; }
  function netText(n) {
    const r = Math.round(Number(n) || 0);
    return (r > 0 ? '+' : '') + r.toLocaleString('he-IL') + ' ₪';
  }
  function eventById(id) { return EVENTS.find(function (e) { return e.id === id; }) || { id: 'other', label: 'אחר', emoji: '•' }; }
  function uid() {
    return (crypto.randomUUID && crypto.randomUUID()) || Math.random().toString(36).slice(2, 12);
  }

  function blankForm() {
    return {
      eventType: 'wedding', hostName: '', attended: true, partyType: 'couple',
      children: 1, amount: '', eventDate: '', notes: '', error: '',
    };
  }
  function partyCount(type, children) {
    if (type === 'solo') return 1;
    if (type === 'couple') return 2;
    return 2 + Math.max(1, Math.min(12, children || 1));
  }
  function partyLabel(item) {
    if (!item.attended) return 'לא הגעתי';
    if (item.partyType === 'solo') return 'הגעתי · לבד (1)';
    if (item.partyType === 'couple') return 'הגעתי · זוג (2)';
    const kids = Math.max(1, item.partyCount - 2);
    return 'הגעתי · זוג + ' + (kids === 1 ? 'ילד' : kids + ' ילדים');
  }
  function kidsLabel(n) { return n === 1 ? 'ילד אחד' : n + ' ילדים'; }

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(LS));
      if (s && Array.isArray(s.items)) {
        s.name = String(s.name || '');
        return s;
      }
    } catch (e) { /* מתחילים מפנקס ריק */ }
    const s = { name: '', items: [] };
    localStorage.setItem(LS, JSON.stringify(s));
    return s;
  }
  function persist() {
    localStorage.setItem(LS, JSON.stringify(data));
  }

  function stats() {
    const items = data.items;
    let given = 0;
    let receivedCount = 0;
    let net = 0;
    items.forEach(function (t) {
      given += Number(t.amountGiven) || 0;
      if (t.amountReceived != null && t.amountReceived !== '') {
        receivedCount += 1;
        net += (Number(t.amountReceived) || 0) - (Number(t.amountGiven) || 0);
      }
    });
    return { given: given, count: items.length, receivedCount: receivedCount, net: net };
  }

  function hosts() {
    const seen = {};
    const list = [];
    data.items.forEach(function (t) {
      const name = String(t.hostName || '').trim();
      if (!name || seen[name]) return;
      seen[name] = true;
      list.push(name);
    });
    return list;
  }

  function suggestions() {
    const q = form.hostName.trim().toLowerCase();
    if (!q) return [];
    return hosts().filter(function (h) {
      return h.toLowerCase().indexOf(q) >= 0 && h !== form.hostName.trim();
    }).slice(0, 5);
  }

  function filtered() {
    const q = query.trim().toLowerCase();
    return data.items.filter(function (t) {
      if (q && String(t.hostName).toLowerCase().indexOf(q) < 0) return false;
      if (eventFilter !== 'all' && t.eventType !== eventFilter) return false;
      if (attendFilter === 'yes' && !t.attended) return false;
      if (attendFilter === 'no' && t.attended) return false;
      return true;
    }).slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
  }

  function groups() {
    const map = {};
    data.items.forEach(function (t) {
      const key = String(t.hostName || '').trim();
      if (!map[key]) map[key] = { host: key, items: [], given: 0, attended: 0 };
      map[key].items.push(t);
      map[key].given += Number(t.amountGiven) || 0;
      if (t.attended) map[key].attended += 1;
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.given - a.given; });
  }

  function viewHome() {
    const s = stats();
    const hello = data.name
      ? 'שלום, <button type="button" class="name-btn" data-act="name">' + esc(data.name) + '</button>'
      : 'שלום. <button type="button" class="name-btn" data-act="name">איך קוראים לך?</button>';
    const netCls = s.receivedCount === 0 ? 'muted' : s.net >= 0 ? 'pos' : 'neg';
    const net = s.receivedCount === 0 ? '—' : netText(s.net);
    return '<p class="kicker">מעטפות</p><h1>' + hello + '</h1>' +
      '<section class="hero" aria-label="סה״כ שניתן"><div class="label">סה״כ נתתי</div><p class="num">' + money(s.given) + '</p></section>' +
      '<div class="stats">' +
      '<div class="stat"><span>סה״כ אירועים</span><strong>' + s.count + '</strong></div>' +
      '<div class="stat"><span>התקבל מול ניתן</span><strong class="' + netCls + '">' + esc(net) + '</strong></div>' +
      '</div>' +
      '<div class="stack">' +
      '<button type="button" class="btn" data-act="goto" data-v="list">לרשימת המעטפות שלי</button>' +
      '<button type="button" class="btn ghost" data-act="add">＋ מעטפה חדשה</button>' +
      '</div>' +
      '<p class="foot">הנתונים נשמרים רק במכשיר הזה.<br>באייפון, ב-Safari: כפתור השיתוף, ואז הוסף למסך הבית.</p>' +
      (data.items.length ? '<button type="button" class="btn quiet danger" data-act="wipe">מחיקת הפנקס מהמכשיר</button>' : '');
  }

  function viewList() {
    const rows = filtered();
    let h = '<h2>רשימת מעטפות</h2><p class="sub">' + rows.length + ' רשומות</p>' +
      '<div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input id="q" class="field" placeholder="חיפוש לפי שם" value="' + esc(query) + '" autocomplete="off" aria-label="חיפוש לפי שם"></div>' +
      '<div class="filters">' + chip('event', 'all', 'הכל', eventFilter === 'all') +
      EVENTS.map(function (e) { return chip('event', e.id, e.label, eventFilter === e.id); }).join('') +
      '</div><div class="pills">' +
      chip('attend', 'all', 'הכל', attendFilter === 'all', true) +
      chip('attend', 'yes', 'הגעתי', attendFilter === 'yes', true) +
      chip('attend', 'no', 'לא הגעתי', attendFilter === 'no', true) +
      '</div>';
    if (!data.items.length) {
      return h + '<div class="empty"><p>עדיין אין מעטפות בפנקס.</p>' +
        '<button type="button" class="btn" data-act="samples">טען 3 דוגמאות</button>' +
        '<button type="button" class="btn quiet" data-act="add">או הוסיפו מעטפה חדשה</button></div>';
    }
    if (!rows.length) return h + '<p class="empty">לא נמצאו תוצאות.</p>';
    return h + rows.map(card).join('');
  }

  function chip(act, value, label, on, pill) {
    return '<button type="button" class="' + (pill ? 'pill' : 'chip') + (on ? ' on' : '') + '" data-act="' + act + '" data-v="' + esc(value) + '">' + esc(label) + '</button>';
  }

  function card(t) {
    const ev = eventById(t.eventType);
    const net = t.amountReceived == null || t.amountReceived === '' ? null : Number(t.amountReceived) - Number(t.amountGiven);
    const extra = [t.eventDate, t.notes].filter(Boolean).join(' · ');
    let h = '<article class="card"><div class="card-top"><div><div>' +
      '<span class="badge ' + esc(t.eventType) + '">' + ev.emoji + ' ' + esc(ev.label) + '</span> ' +
      '<span class="meta">' + esc(partyLabel(t)) + '</span></div>' +
      '<h3>' + esc(t.hostName) + '</h3>' +
      (extra ? '<p class="note">' + esc(extra) + '</p>' : '') +
      '</div><div><p class="amount">' + money(t.amountGiven) + '</p>' +
      (net == null ? '' : '<p class="net ' + (net >= 0 ? 'pos' : 'neg') + '">' + esc(netText(net)) + '</p>') +
      '</div></div><div class="row-actions">' +
      '<button type="button" class="mini gold" data-act="rizika" data-v="' + esc(t.id) + '">הריזיקה</button>' +
      '<button type="button" class="mini" data-act="edit" data-v="' + esc(t.id) + '">עריכה</button>' +
      '<button type="button" class="mini danger" data-act="remove" data-v="' + esc(t.id) + '">מחיקה</button>' +
      '</div>';
    if (rizikaId === t.id) {
      h += '<div class="rizika"><label class="label" for="rec">כמה החזירו לי באירוע שלי</label>' +
        '<div class="inline"><input id="rec" class="field" inputmode="numeric" value="' + esc(rizikaDraft) + '" placeholder="סכום בש״ח" aria-label="סכום שהתקבל">' +
        '<button type="button" class="btn" data-act="save-rec" data-v="' + esc(t.id) + '">שמור</button></div></div>';
    }
    return h + '</article>';
  }

  function viewPeople() {
    const list = groups();
    let h = '<h2>סיכום לפי אנשים</h2><p class="sub">קיבוץ לפי בעלי השמחה, נוח לרשימת אורחים בהמשך.</p>';
    if (!list.length) return h + '<p class="empty">עדיין אין רשומות לקיבוץ.</p>';
    return h + list.map(function (g) {
      return '<section class="person"><div class="card-top"><div><h3>' + esc(g.host) + '</h3>' +
        '<p class="meta">' + g.items.length + ' אירועים · הגענו ל־' + g.attended + '</p>' +
        '<div class="tags">' + g.items.map(function (t) {
          return '<span class="tag">' + esc(eventById(t.eventType).label) + '</span>';
        }).join('') + '</div></div><p class="amount">' + money(g.given) + '</p></div></section>';
    }).join('');
  }

  function viewForm() {
    const sug = suggestions();
    const title = editingId ? 'עריכת מעטפה' : 'מעטפה חדשה';
    let h = '<button type="button" class="back" data-act="cancel">→ חזרה</button><h2>' + title + '</h2>' +
      '<span class="label">סוג השמחה</span><div class="choices">' +
      EVENTS.map(function (e) {
        return '<button type="button" class="choice' + (form.eventType === e.id ? ' on' : '') + '" data-act="type" data-v="' + e.id + '">' + e.emoji + ' ' + esc(e.label) + '</button>';
      }).join('') + '</div>' +
      '<label class="label" for="host">מי הזמין / בעלי השמחה</label>' +
      '<input id="host" class="field" maxlength="80" autocomplete="off" placeholder="לדוגמה: רותם ורביב" value="' + esc(form.hostName) + '">' +
      (sug.length ? '<ul class="suggest">' + sug.map(function (name, i) {
        return '<li><button type="button" data-act="pick" data-v="' + i + '">' + esc(name) + '</button></li>';
      }).join('') + '</ul>' : '') +
      '<span class="label">הגעה</span><div class="grid2">' +
      choice('attend-set', 'yes', 'הגעתי', form.attended) +
      choice('attend-set', 'no', 'לא הגעתי', !form.attended) +
      '</div>';
    if (form.attended) {
      h += '<span class="label">כמה הגענו</span><div class="grid3">' +
        choice('party', 'solo', 'לבד (1)', form.partyType === 'solo', true) +
        choice('party', 'couple', 'זוג (2)', form.partyType === 'couple', true) +
        choice('party', 'family', 'זוג + ילדים', form.partyType === 'family', true) +
        '</div>';
      if (form.partyType === 'family') {
        h += '<div class="stepper"><button type="button" data-act="kid" data-v="-1" aria-label="פחות">−</button><strong>' +
          esc(kidsLabel(form.children)) + '</strong><button type="button" data-act="kid" data-v="1" aria-label="עוד">+</button></div>';
      }
    }
    h += '<label class="label" for="amount">כמה שמתי בש״ח</label>' +
      '<input id="amount" class="field" inputmode="numeric" autocomplete="off" placeholder="סכום" value="' + esc(form.amount) + '">' +
      '<div class="presets">' + PRESETS.map(function (p) {
        return '<button type="button" class="pill' + (String(form.amount) === String(p) ? ' on' : '') + '" data-act="preset" data-v="' + p + '">' + fmt(p) + '</button>';
      }).join('') + '</div>' +
      '<label class="label" for="date">תאריך / שנה <span class="hint">(לא חובה)</span></label>' +
      '<input id="date" class="field" maxlength="40" autocomplete="off" placeholder="לדוגמה: 12/06/2024 או 2022" value="' + esc(form.eventDate) + '">' +
      '<label class="label" for="notes">הערות <span class="hint">(לא חובה)</span></label>' +
      '<textarea id="notes" class="field" maxlength="300" placeholder="לדוגמה: העברה בביט, חברים מהצבא">' + esc(form.notes) + '</textarea>' +
      (form.error ? '<p class="err" role="alert">' + esc(form.error) + '</p>' : '') +
      '<div class="stack"><button type="button" class="btn" data-act="save">שמירה</button></div>';
    return h;
  }

  function choice(act, value, label, on, gold) {
    return '<button type="button" class="choice' + (gold ? ' gold' : '') + (on ? ' on' : '') + '" data-act="' + act + '" data-v="' + value + '">' + esc(label) + '</button>';
  }

  function render(focusId) {
    document.body.classList.toggle('form', screen === 'form');
    $nav.querySelectorAll('[data-nav]').forEach(function (b) {
      const id = b.dataset.nav;
      const current = id !== 'add' && id === screen;
      if (current) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    const active = document.activeElement;
    const keep = focusId || (active && active.id && $view.contains(active) ? active.id : '');
    const caret = keep && active && active.id === keep && active.selectionStart != null ? active.selectionStart : null;
    let html = viewHome();
    if (screen === 'list') html = viewList();
    else if (screen === 'people') html = viewPeople();
    else if (screen === 'form') html = viewForm();
    $view.innerHTML = html;
    if (keep) {
      const el = document.getElementById(keep);
      if (el) {
        el.focus();
        if (caret != null && el.setSelectionRange) {
          const n = Math.min(caret + (focusId ? 0 : 0), el.value.length);
          try { el.setSelectionRange(n, n); } catch (e) { /* תאריך בלי סמן */ }
        }
      }
    }
  }

  function openForm(id, back) {
    editingId = id;
    returnTo = back || screen;
    const cur = id ? data.items.find(function (t) { return t.id === id; }) : null;
    form = blankForm();
    if (cur) {
      form.eventType = eventById(cur.eventType).id === 'other' ? 'wedding' : cur.eventType;
      form.hostName = cur.hostName;
      form.attended = !!cur.attended;
      form.partyType = cur.partyType || 'couple';
      form.children = Math.max(1, (cur.partyCount || 2) - 2);
      form.amount = String(cur.amountGiven);
      form.eventDate = cur.eventDate || '';
      form.notes = cur.notes || '';
    }
    screen = 'form';
    render();
    window.scrollTo(0, 0);
  }

  function saveForm() {
    const host = form.hostName.trim();
    const amount = Number(String(form.amount).replace(/[^\d.]/g, ''));
    if (!host) { form.error = 'צריך שם של מי שהזמין'; render('host'); return; }
    if (form.amount === '' || !isFinite(amount) || amount < 0) { form.error = 'צריך סכום תקין'; render('amount'); return; }
    const prev = editingId ? data.items.find(function (t) { return t.id === editingId; }) : null;
    const item = {
      id: prev ? prev.id : uid(),
      eventType: form.eventType,
      hostName: host.slice(0, 80),
      eventDate: form.eventDate.trim().slice(0, 40),
      attended: !!form.attended,
      partyType: form.attended ? form.partyType : 'couple',
      partyCount: form.attended ? partyCount(form.partyType, form.children) : 2,
      amountGiven: Math.round(amount),
      amountReceived: prev ? prev.amountReceived : null,
      notes: form.notes.trim().slice(0, 300),
      createdAt: prev ? prev.createdAt : new Date().toISOString(),
    };
    if (prev) data.items = data.items.map(function (t) { return t.id === item.id ? item : t; });
    else data.items.push(item);
    persist();
    editingId = null;
    screen = returnTo === 'form' ? 'home' : returnTo;
    render();
    window.scrollTo(0, 0);
  }

  function openName() {
    $dlg.innerHTML = '<h2>איך לקרוא לך במכשיר הזה?</h2>' +
      '<input id="name" class="field" maxlength="40" autocomplete="off" value="' + esc(data.name) + '">' +
      '<button type="button" class="btn" data-dlg="name">שמירה</button>' +
      '<button type="button" class="btn ghost" data-dlg="close">ביטול</button>';
    $dlg.showModal();
    const input = document.getElementById('name');
    input.focus();
    input.select();
  }

  function ask(title, message, okLabel, onOk) {
    $dlg.innerHTML = '<h2>' + esc(title) + '</h2><p>' + esc(message) + '</p>' +
      '<button type="button" class="btn danger" id="dlg-ok">' + esc(okLabel) + '</button>' +
      '<button type="button" class="btn ghost" data-dlg="close">ביטול</button>';
    $dlg.showModal();
    document.getElementById('dlg-ok').onclick = function () {
      $dlg.close();
      onOk();
    };
  }

  $view.addEventListener('click', function (ev) {
    const b = ev.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    const v = b.dataset.v;
    if (act === 'goto') { screen = v; render(); window.scrollTo(0, 0); }
    else if (act === 'add') openForm(null, screen === 'form' ? 'home' : screen);
    else if (act === 'name') openName();
    else if (act === 'event') { eventFilter = v; render(); }
    else if (act === 'attend') { attendFilter = v; render(); }
    else if (act === 'edit') openForm(v, 'list');
    else if (act === 'rizika') {
      const same = rizikaId === v;
      rizikaId = same ? null : v;
      const item = data.items.find(function (t) { return t.id === v; });
      rizikaDraft = !same && item && item.amountReceived != null ? String(item.amountReceived) : '';
      render(same ? '' : 'rec');
    }
    else if (act === 'save-rec') {
      const raw = (document.getElementById('rec') || {}).value || '';
      const item = data.items.find(function (t) { return t.id === v; });
      if (!item) return;
      if (raw.trim() === '') item.amountReceived = null;
      else {
        const n = Number(raw);
        if (!isFinite(n) || n < 0) return;
        item.amountReceived = Math.round(n);
      }
      persist();
      rizikaId = null;
      render();
    }
    else if (act === 'remove') {
      const item = data.items.find(function (t) { return t.id === v; });
      if (!item) return;
      ask('למחוק מעטפה?', 'למחוק את המעטפה של ' + item.hostName + '?', 'מחיקה', function () {
        data.items = data.items.filter(function (t) { return t.id !== v; });
        persist();
        render();
      });
    }
    else if (act === 'samples') {
      SAMPLES.forEach(function (s) {
        data.items.push(Object.assign({
          id: uid(), eventDate: '', amountReceived: null, notes: '', createdAt: new Date().toISOString(),
        }, s));
      });
      persist();
      render();
    }
    else if (act === 'wipe') {
      ask('למחוק את הפנקס?', 'כל המעטפות יימחקו מהמכשיר הזה.', 'מחיקה', function () {
        data = { name: data.name, items: [] };
        persist();
        screen = 'home';
        render();
      });
    }
    else if (act === 'cancel') { editingId = null; screen = returnTo === 'form' ? 'home' : returnTo; render(); window.scrollTo(0, 0); }
    else if (act === 'type') { form.eventType = v; render(); }
    else if (act === 'attend-set') { form.attended = v === 'yes'; render(); }
    else if (act === 'party') { form.partyType = v; render(); }
    else if (act === 'kid') { form.children = Math.max(1, Math.min(12, form.children + Number(v))); render(); }
    else if (act === 'preset') { form.amount = v; render('amount'); }
    else if (act === 'pick') { form.hostName = suggestions()[Number(v)] || form.hostName; render('host'); }
    else if (act === 'save') saveForm();
  });

  $view.addEventListener('input', function (ev) {
    const el = ev.target;
    if (el.id === 'q') { query = el.value; render('q'); }
    else if (el.id === 'host') { form.hostName = el.value; form.error = ''; render('host'); }
    else if (el.id === 'amount') form.amount = el.value;
    else if (el.id === 'date') form.eventDate = el.value;
    else if (el.id === 'notes') form.notes = el.value;
    else if (el.id === 'rec') rizikaDraft = el.value;
  });

  $nav.addEventListener('click', function (ev) {
    const b = ev.target.closest('[data-nav]');
    if (!b) return;
    if (b.dataset.nav === 'add') openForm(null, screen === 'form' ? 'list' : screen);
    else { screen = b.dataset.nav; editingId = null; render(); window.scrollTo(0, 0); }
  });

  $dlg.addEventListener('click', function (ev) {
    const b = ev.target.closest('[data-dlg]');
    if (!b) return;
    if (b.dataset.dlg === 'close') $dlg.close();
    else if (b.dataset.dlg === 'name') {
      data.name = document.getElementById('name').value.trim().slice(0, 40);
      persist();
      $dlg.close();
      render();
    }
  });

  $dlg.addEventListener('close', function () { $dlg.innerHTML = ''; });

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  render();
})();
