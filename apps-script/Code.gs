/**
 * Football Card Vault backend. Bound to a Google Sheet owned by Mat's personal account.
 * Web app: Execute as Me, access Anyone. Every request must carry the passcode (Script Property FAMILY_CODE).
 * Script Properties: FAMILY_CODE (setup() makes one), GEMINI_KEY (optional, turns on photo reading),
 * GEMINI_MODEL (optional override), PHOTOS_FOLDER_ID (made by setup()).
 */
var VERSION = '1.0.0';
var SITE = 'https://artificialfear.github.io/card-vault/';
var HEADERS = ['id', 'collection', 'player', 'year', 'set', 'num', 'parallel', 'serial', 'team', 'rookie', 'auto', 'relic',
  'graded', 'company', 'grade', 'cert', 'cond', 'box', 'spot', 'paid', 'value', 'low', 'high', 'valuedAt', 'notes',
  'front', 'back', 'review', 'unsure', 'hist', 'addedAt'];
var NUMBERS = { paid: 1, value: 1, low: 1, high: 1, addedAt: 1 };
var BOOLS = { rookie: 1, auto: 1, relic: 1, graded: 1, review: 1 };
var LISTS = { unsure: 1, hist: 1 };
var MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];   // second is tried when the first is busy or gone
var MAX_PHOTO = 4 * 1024 * 1024;

/** Run once from the editor. Safe to run again. Prints the invite link in the log. */
function setup() {
  var sh = sheet_(), props = PropertiesService.getScriptProperties();
  sh.getRange(1, 1, sh.getMaxRows(), HEADERS.length).setNumberFormat('@');
  if (!props.getProperty('FAMILY_CODE')) props.setProperty('FAMILY_CODE', 'gridiron-' + Utilities.getUuid().replace(/-/g, '').slice(0, 12));
  folder_();
  var link = SITE + '#code=' + encodeURIComponent(props.getProperty('FAMILY_CODE'));
  Logger.log('Setup done. Invite link (keep it private): ' + link);
  return link;
}

function doGet() { return json_({ ok: true, app: 'Football Card Vault', version: VERSION }); }

function doPost(e) {
  try {
    return json_(handle_(JSON.parse((e && e.postData && e.postData.contents) || '{}')));
  } catch (err) {
    return json_({ ok: false, code: (err && err.code) || 'error', error: String((err && err.message) || err) });
  }
}

function handle_(req) {
  var props = PropertiesService.getScriptProperties(), code = props.getProperty('FAMILY_CODE');
  if (!code) throw new Error('Run setup() in the script editor first.');
  if (String(req.code || '') !== String(code)) return { ok: false, code: 'auth', error: 'That passcode isn’t right.' };
  switch (req.action) {
    case 'list': return { ok: true, version: VERSION, reads: !!props.getProperty('GEMINI_KEY'), cards: readCards_() };
    case 'save': return withLock_(function () { return saveCard_(req.card); });
    case 'delete': return withLock_(function () { var r = findRow_(req.id); if (r) sheet_().deleteRow(r); return { ok: true }; });
    case 'upload': return upload_(req.data);
    case 'trash': return trash_(req.id);
    case 'read': return { ok: true, result: readPhoto_(req.prompt, req.images) };
    default: throw new Error('Unknown action.');
  }
}

/* ---- cards ---- */
function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('Cards');
  if (!sh) sh = ss.insertSheet('Cards');
  var have = sh.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  if (have.join('') === '') {
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (have.join('|') !== HEADERS.join('|')) {
    throw new Error('The column headings in the Cards tab were changed. Undo that change in the Sheet.');
  }
  return sh;
}
function readCards_() {
  return sheet_().getDataRange().getValues().slice(1).filter(function (r) { return r[0] !== ''; }).map(function (r) {
    var c = {};
    HEADERS.forEach(function (k, i) {
      var v = r[i];
      if (NUMBERS[k]) c[k] = v === '' ? null : Number(v);
      else if (BOOLS[k]) c[k] = String(v).toLowerCase() === 'yes' || v === true;
      else if (LISTS[k]) { try { c[k] = JSON.parse(v || '[]'); } catch (e) { c[k] = []; } }
      else c[k] = String(v).replace(/^'(?=[=+\-@])/, '');
    });
    return c;
  });
}
function findRow_(id) {
  var ids = sheet_().getDataRange().getValues();
  for (var i = 1; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 1;
  return 0;
}
/** Create or replace by id, so a request the network sends twice can't make a duplicate. */
function saveCard_(c) {
  if (!c || !/^[\w-]{4,60}$/.test(String(c.id || ''))) throw new Error('That card could not be saved.');
  var row = HEADERS.map(function (k) {
    var v = c[k];
    if (v === null || v === undefined || v === '') return '';
    if (NUMBERS[k]) return isFinite(Number(v)) ? String(Number(v)) : '';
    if (BOOLS[k]) return v === true ? 'yes' : '';
    if (LISTS[k]) return Array.isArray(v) ? JSON.stringify(v.slice(-60)).slice(0, 8000) : '';
    var s = String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, k === 'notes' ? 1000 : 150);
    return /^[=+\-@]/.test(s) ? "'" + s : s;   // never let text become a live formula
  });
  var sh = sheet_(), r = findRow_(c.id) || sh.getLastRow() + 1, range = sh.getRange(r, 1, 1, HEADERS.length);
  range.setNumberFormat('@');
  range.setValues([row]);
  return { ok: true };
}

/* ---- photos ---- */
function folder_() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('PHOTOS_FOLDER_ID');
  if (id) try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* gone: make a new one */ }
  f = DriveApp.createFolder('Card Vault Photos');
  props.setProperty('PHOTOS_FOLDER_ID', f.getId());
  return f;
}
function cleanB64_(data) {
  var b = String(data || '').replace(/^data:[^,]*,/, '');
  if (!b || b.length * 0.75 > MAX_PHOTO || !/^[A-Za-z0-9+\/=]+$/.test(b)) throw new Error('That photo could not be used.');
  return b;
}
function upload_(data) {
  var b = cleanB64_(data);
  var file = folder_().createFile(Utilities.newBlob(Utilities.base64Decode(b), 'image/jpeg', 'card-' + new Date().getTime() + '.jpg'));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { ok: true, id: file.getId() };
}
/** Only ever returns files that sit in the app's own photo folder. */
function ownPhoto_(id) {
  if (!/^[\w-]{5,100}$/.test(String(id || ''))) return null;
  try {
    var file = DriveApp.getFileById(id), p = file.getParents(), mine = PropertiesService.getScriptProperties().getProperty('PHOTOS_FOLDER_ID');
    while (p.hasNext()) if (p.next().getId() === mine) return file;
  } catch (e) { /* gone */ }
  return null;
}
function trash_(id) { var f = ownPhoto_(id); if (f) f.setTrashed(true); return { ok: true }; }

/* ---- photo reading (Google Gemini) ---- */
function coded_(code, msg) { var e = new Error(msg); e.code = code; return e; }
function readPhoto_(prompt, images) {
  var props = PropertiesService.getScriptProperties(), key = props.getProperty('GEMINI_KEY');
  if (!key) throw coded_('not_granted', 'Photo reading isn’t turned on.');
  if (!Array.isArray(images) || !images.length || images.length > 2) throw new Error('Send one or two photos.');
  var parts = images.map(function (im) {
    var b;
    if (im && im.id) { var f = ownPhoto_(im.id); if (!f) throw new Error('That photo is gone.'); b = Utilities.base64Encode(f.getBlob().getBytes()); }
    else b = cleanB64_(im && im.data);
    return { inlineData: { mimeType: 'image/jpeg', data: b } };
  });
  parts.push({ text: String(prompt || '').slice(0, 5000) });
  var body = JSON.stringify({ contents: [{ role: 'user', parts: parts }], generationConfig: { responseMimeType: 'application/json' } });
  var own = props.getProperty('GEMINI_MODEL'), models = own ? [own] : MODELS, busy = false, last = 0;
  for (var i = 0; i < models.length; i++) {
    var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(models[i]) + ':generateContent',
      { method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, payload: body, muteHttpExceptions: true });
    last = res.getResponseCode();
    if (last === 200) {
      var out = JSON.parse(res.getContentText()), cand = (out.candidates || [])[0];
      var text = ((cand && cand.content && cand.content.parts) || []).filter(function (p) { return p.text && !p.thought; }).map(function (p) { return p.text; }).join('');
      try { return JSON.parse(text.replace(/^\s*```(?:json)?|```\s*$/g, '')); } catch (e) { throw coded_('invalid_json', 'The photo could not be read.'); }
    }
    if (last === 429) busy = true;
    if ([404, 429, 500, 503].indexOf(last) < 0) break;
  }
  if (busy) throw coded_('rate_limited', 'Photo reading hit its free limit.');
  if (last === 400 || last === 401 || last === 403) throw coded_('not_granted', 'Google refused the photo reading key.');
  throw coded_('upstream_error', 'Photo reading is down right now.');
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new Error('Another save is still running. Try again.');
  try { return fn(); } finally { lock.releaseLock(); }
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
