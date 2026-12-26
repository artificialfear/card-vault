/* Connects the app to its Google Sheet. Gives the page the same small set of services
 * (cards, photos, photo reading, file saving) through FCV.use(name). */
'use strict';
window.FCV = (function () {
  var API = (window.FCV_CONFIG && FCV_CONFIG.API_URL) || '';
  var ls = { get: function (k) { try { return localStorage.getItem('fcv.' + k) || ''; } catch (e) { return ''; } },
    set: function (k, v) { try { localStorage.setItem('fcv.' + k, v); } catch (e) { /* private mode */ } },
    del: function (k) { try { localStorage.removeItem('fcv.' + k); } catch (e) { /* ignore */ } } };
  var code = ls.get('code'), cards = [], listeners = [], writes = 0, lastLoad = 0, opened, ready = new Promise(function (y) { opened = y; }), isOpen = false;
  /* Accepts a bare passcode or any form of the link. Phones and texting apps can drop or encode the #, change dashes,
   * capitalize the first letter or add a period, so all of that is forgiven. */
  function codeFrom(v) {
    v = String(v || ''); try { v = decodeURIComponent(v); } catch (e) { /* use as is */ }
    var m = v.match(/code=([^&#]+)/i); if (m) v = m[1];
    v = v.replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[^\w-]/g, '');
    var g = v.match(/gridiron-?([0-9a-f]{12})/i); return g ? 'gridiron-' + g[1].toLowerCase() : v;
  }
  // Invite link: keep the passcode on this device. It also stays in the address, so sharing or bookmarking the page works.
  function takeLink() { var c = /code(=|%3D)/i.test(location.href) ? codeFrom(location.href) : ''; if (!c) return false; code = c; ls.set('code', c); return true; }
  function showLink() { history.replaceState(null, '', home() + '?code=' + encodeURIComponent(code)); }
  function home() { return location.pathname.replace(/(%23|#).*$/, ''); }
  takeLink();
  addEventListener('hashchange', function () { var was = code; if (takeLink() && code !== was) location.reload(); });

  // ms: give up after this long. Only for loading, which is safe to repeat.
  function api(action, data, ms) {
    var stop = ms && window.AbortController ? new AbortController() : null, timer = stop && setTimeout(function () { stop.abort(); }, ms);
    var p = fetch(API, { method: 'POST', signal: stop ? stop.signal : undefined, body: JSON.stringify(Object.assign({ action: action, code: code }, data)) })
      .then(function (r) { if (!r.ok) throw { code: 'server', message: 'The server had a problem. Try again.' }; return r.json(); },
        function () { throw { code: 'offline', message: 'No connection. Try again when you’re back online.' }; })
      .then(function (o) { if (!o.ok) throw { code: o.code, message: o.error }; return o; });
    if (stop) { var end = function () { clearTimeout(timer); }; p.then(end, end); }
    return p;
  }
  function emit(cached) {
    if (!cached) ls.set('cards', JSON.stringify(cards));
    var s = { empty: !cards.length, metadata: { fromCache: !!cached }, docs: cards.map(function (c) { return { id: c.id, data: function () { return c; } }; }) };
    listeners.forEach(function (f) { f(s); });
  }
  function open(o) { if (!isOpen) { isOpen = true; opened(o); } }
  function load() {
    var w = writes; lastLoad = Date.now();
    return api('list', null, FCV_CONFIG.WAIT || 12000).then(function (o) { open(o); ls.set('code', code); showLink(); if (w === writes) { cards = o.cards; emit(); } return o; });
  }
  function start() {
    if (!API) return note('This copy isn’t connected to its Google Sheet yet.');
    if (!code) return gate('Your phone didn’t pass along the code at the end of the link. Type the passcode here once and this phone will remember it.');
    try { cards = JSON.parse(ls.get('cards') || '[]'); } catch (e) { cards = []; }
    if (cards.length) emit(true);
    first(0);
  }
  // First load: a stalled request is dropped and tried again, so the page can never sit on "Opening the vault" for good.
  var turn = 0;
  function first(n) {
    var me = ++turn;
    load().catch(function (e) {
      if (me !== turn || isOpen) return;
      if (e.code !== 'auth' && n < 2) { if (!cards.length) document.getElementById('sub').textContent = 'Still opening. Trying again…'; return setTimeout(function () { if (me === turn) first(n + 1); }, 800); }
      if (e.code === 'auth') { ls.del('code'); ls.del('cards'); code = ''; cards = []; history.replaceState(null, '', location.pathname); return gate(e.message); }
      if (!cards.length) document.getElementById('view').replaceChildren();
      note(cards.length ? 'Showing the cards saved on this device. ' + (e.message || '') : e.message || 'The cards didn’t load.');
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn go'; b.textContent = 'Try again'; b.style.cssText = 'display:block;margin-top:12px';
      b.addEventListener('click', function () { document.getElementById('note').textContent = 'Trying again…'; first(0); });
      document.getElementById('note').append(b);
    });
  }
  function note(m) { var n = document.getElementById('note'); n.hidden = false; n.textContent = m; if (!cards.length) document.getElementById('sub').textContent = ''; }
  function gate(msg) {
    document.getElementById('sub').textContent = 'Locked.';
    var f = document.createElement('form'), h = document.createElement('h2'), l = document.createElement('label'), i = document.createElement('input'), b = document.createElement('button'), p = document.createElement('p');
    f.style.maxWidth = '420px'; h.textContent = 'Open the vault'; l.textContent = 'Passcode or invite link'; l.style.margin = '14px 0';
    i.type = 'text'; i.id = 'gate'; i.autocomplete = 'off'; i.autocapitalize = 'none'; i.spellcheck = false; l.append(i); b.className = 'btn go'; b.textContent = 'Open'; p.textContent = msg; p.setAttribute('role', 'alert');
    f.append(h, l, b, p);
    f.addEventListener('submit', function (e) {
      e.preventDefault(); code = codeFrom(i.value); if (!code) return; b.disabled = true; p.textContent = 'Checking…';
      load().then(null, function (x) { code = ''; b.disabled = false; p.textContent = x.message; });
    });
    document.getElementById('view').replaceChildren(f);
  }
  // iPhones freeze a request when you switch apps, so start over on return if the cards never arrived.
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !isOpen && code && turn && Date.now() - lastLoad > 3000) first(0); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && isOpen && Date.now() - lastLoad > 60000) load().catch(function () {}); });
  function b64(blob) { return new Promise(function (y, n) { var r = new FileReader(); r.onload = function () { y(String(r.result).split(',')[1]); }; r.onerror = n; r.readAsDataURL(blob); }); }

  var services = {
    db: { collection: function () { return { onSnapshot: function (f) { listeners.push(f); start(); } }; },
      doc: function (path) { var id = path.split('/')[1]; return {
        set: function (d) { writes++; return api('save', { card: Object.assign({}, d, { id: id }) }).then(function () { writes++; var c = Object.assign({}, d, { id: id }), i = cards.findIndex(function (x) { return x.id === id; }); cards = cards.slice(); if (i < 0) cards.push(c); else cards[i] = c; emit(); }); },
        delete: function () { writes++; return api('delete', { id: id }).then(function () { writes++; cards = cards.filter(function (x) { return x.id !== id; }); emit(); }); } }; } },
    assets: { upload: function (b) { return b64(b).then(function (d) { return api('upload', { data: d }); }); }, delete: function (id) { return api('trash', { id: id }); } },
    downloads: { save: function (r) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r.data], { type: 'text/csv' })); a.download = r.filename; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000); return Promise.resolve(); } },
    sample: { limits: function () { return ready.then(function (o) { return { images: o.reads }; }); },
      json: function (prompt, o) { return Promise.all(o.images.map(function (x) { return x instanceof Blob ? b64(x).then(function (d) { return { data: d }; }) : { id: x.id }; })).then(function (im) { return api('read', { prompt: prompt, images: im }); }).then(function (r) { return r.result; }); } }
  };
  return { estimate: function (id) { return api('estimate', { id: id }).then(function (o) { return o.result; }); }, setKey: function (k) { return api('setKey', { key: k }); }, use: function (n) { return Promise.resolve(services[n] || null); }, invite: function () { return location.origin + home() + '?code=' + encodeURIComponent(code); } };
})();
