/* Connects the app to its Google Sheet. Gives the page the same small set of services
 * (cards, photos, photo reading, file saving) through FCV.use(name). */
'use strict';
window.FCV = (function () {
  var API = (window.FCV_CONFIG && FCV_CONFIG.API_URL) || '';
  var ls = { get: function (k) { try { return localStorage.getItem('fcv.' + k) || ''; } catch (e) { return ''; } },
    set: function (k, v) { try { localStorage.setItem('fcv.' + k, v); } catch (e) { /* private mode */ } },
    del: function (k) { try { localStorage.removeItem('fcv.' + k); } catch (e) { /* ignore */ } } };
  var code = ls.get('code'), cards = [], listeners = [], writes = 0, lastLoad = 0, opened, ready = new Promise(function (y) { opened = y; }), isOpen = false;
  function codeFrom(v) { v = String(v || '').trim(); var m = v.match(/code=([^&#\s]+)/); if (!m) return v; try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; } }
  // Invite link: keep the passcode on this device. It also stays in the address, so sharing or bookmarking the page works.
  function takeLink() { if (!/[#&]code=/.test(location.hash)) return false; code = codeFrom(location.hash); ls.set('code', code); return true; }
  function showLink() { history.replaceState(null, '', location.pathname + '#code=' + encodeURIComponent(code)); }
  takeLink();
  addEventListener('hashchange', function () { var was = code; if (takeLink() && code !== was) location.reload(); });

  function api(action, data) {
    return fetch(API, { method: 'POST', body: JSON.stringify(Object.assign({ action: action, code: code }, data)) })
      .then(function (r) { if (!r.ok) throw { code: 'server', message: 'The server had a problem. Try again.' }; return r.json(); },
        function () { throw { code: 'offline', message: 'No connection. Try again when you’re back online.' }; })
      .then(function (o) { if (!o.ok) throw { code: o.code, message: o.error }; return o; });
  }
  function emit(cached) {
    if (!cached) ls.set('cards', JSON.stringify(cards));
    var s = { empty: !cards.length, metadata: { fromCache: !!cached }, docs: cards.map(function (c) { return { id: c.id, data: function () { return c; } }; }) };
    listeners.forEach(function (f) { f(s); });
  }
  function open(o) { if (!isOpen) { isOpen = true; opened(o); } }
  function load() {
    var w = writes; lastLoad = Date.now();
    return api('list').then(function (o) { open(o); ls.set('code', code); showLink(); if (w === writes) { cards = o.cards; emit(); } return o; });
  }
  function start() {
    if (!API) return note('This copy isn’t connected to its Google Sheet yet.');
    if (!code) return gate('This link is missing its passcode, so no cards can show. Ask for the full invite link, which ends in a code, and open or paste that.');
    try { cards = JSON.parse(ls.get('cards') || '[]'); } catch (e) { cards = []; }
    if (cards.length) emit(true);
    load().catch(function (e) {
      if (e.code === 'auth') { ls.del('code'); ls.del('cards'); code = ''; cards = []; history.replaceState(null, '', location.pathname); return gate(e.message); }
      note(cards.length ? 'Showing the cards saved on this device. ' + e.message : e.message);
    });
  }
  function note(m) { var n = document.getElementById('note'); n.hidden = false; n.textContent = m; if (!cards.length) document.getElementById('sub').textContent = ''; }
  function gate(msg) {
    document.getElementById('sub').textContent = 'Locked.';
    var f = document.createElement('form'), h = document.createElement('h2'), l = document.createElement('label'), i = document.createElement('input'), b = document.createElement('button'), p = document.createElement('p');
    f.style.maxWidth = '420px'; h.textContent = 'Open the vault'; l.textContent = 'Passcode or invite link'; l.style.margin = '14px 0';
    i.type = 'password'; i.id = 'gate'; i.autocomplete = 'current-password'; l.append(i); b.className = 'btn go'; b.textContent = 'Open'; p.textContent = msg; p.setAttribute('role', 'alert');
    f.append(h, l, b, p);
    f.addEventListener('submit', function (e) {
      e.preventDefault(); code = codeFrom(i.value); if (!code) return; b.disabled = true; p.textContent = 'Checking…';
      load().then(null, function (x) { code = ''; b.disabled = false; p.textContent = x.message; });
    });
    document.getElementById('view').replaceChildren(f);
  }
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
  return { estimate: function (id) { return api('estimate', { id: id }).then(function (o) { return o.result; }); }, setKey: function (k) { return api('setKey', { key: k }); }, use: function (n) { return Promise.resolve(services[n] || null); }, invite: function () { return location.origin + location.pathname + '#code=' + encodeURIComponent(code); } };
})();
