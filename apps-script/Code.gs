/**
 * GrocerySmart price service (a standalone Google Apps Script project that uses the
 * "GrocerySmart Prices" Google Sheet, whose ID is in SHEET_ID below).
 *
 * What it does:
 *  - Serves prices to the website (doGet ?action=prices).
 *  - Saves shopper receipt/flyer photos to Drive and logs them (doPost action=receipt).
 *  - Logs requests for items GrocerySmart doesn't carry yet (doPost action=request).
 *  - Searches Kroger's shelves for any item and brand a shopper picks (doGet ?action=search).
 *  - Looks up a scanned barcode (doGet ?action=upc), with Open Food Facts as a backup.
 *  - Every morning, refreshes Kroger-family prices from Kroger's public API for the
 *    stores shoppers have actually picked (refreshKroger).
 *
 * Kroger keys are NEVER written in this file. Add them in the Apps Script editor:
 * Project Settings (gear) > Script Properties > Add script property:
 *   KROGER_ID = your Client ID, KROGER_SECRET = your Client Secret.
 * Then run testKroger to check them.
 */

var SHEET_ID = '1IdjoTDhU-gdCwTErwpbGJdvVVUWgO0Y4VII1iNcp6zs';
function ss_() { return SpreadsheetApp.openById(SHEET_ID); }

var CATALOG = [
  ['milk','Whole milk','gal',1,'whole milk gallon','milk'],
  ['milk2','2% milk','gal',1,'2% reduced fat milk gallon','milk'],
  ['eggs','Large eggs','dozen',1,'large white eggs 12 ct','egg'],
  ['bread','Whole wheat bread','oz',20,'100% whole wheat bread','bread'],
  ['butter','Butter','lb',1,'salted butter 4 sticks','butter'],
  ['cheese','Shredded cheddar','oz',8,'shredded mild cheddar cheese','cheddar'],
  ['yogurt','Plain yogurt','oz',32,'plain yogurt 32 oz','yogurt'],
  ['bananas','Bananas','lb',2,'bananas','banana'],
  ['apples','Gala apples','lb',3,'gala apples','apple'],
  ['potatoes','Russet potatoes','lb',5,'russet potatoes 5 lb','potato'],
  ['onions','Yellow onions','lb',3,'yellow onions 3 lb','onion'],
  ['chicken','Chicken breast','lb',2,'boneless skinless chicken breast','chicken'],
  ['beef','Ground beef 80/20','lb',1,'ground beef 80% lean','beef'],
  ['rice','Long grain rice','lb',5,'long grain white rice','rice'],
  ['pasta','Spaghetti','lb',1,'spaghetti pasta 16 oz','spaghetti'],
  ['cereal','Cheerios','oz',18,'cheerios','cheerios'],
  ['oats','Old fashioned oats','oz',42,'old fashioned oats','oat'],
  ['pb','Peanut butter','oz',40,'creamy peanut butter','peanut'],
  ['coffee','Ground coffee','oz',30,'ground coffee medium roast','coffee'],
  ['oj','Orange juice','gal',0.40625,'orange juice','orange juice'],
  ['beans','Black beans, canned','oz',15,'black beans 15 oz can','black bean'],
  ['tp','Toilet paper','roll',12,'toilet paper 12 rolls','toilet']
];

// Starter items compare the plain version, so these variants are skipped unless the item asks for them.
var SKIP_WORDS = /\b(decaf|decaffeinated|chocolate|honey nut|frosted|flavored|strawberry|vanilla|cinnamon|apple cinnamon|multi ?grain|organic|crunch|kona|french vanilla|hazelnut|drink|cocktail|mango|high pulp|calcium)\b/i;

var SHEETS = {
  Prices:   ['storeKey','itemId','price','amount','source','updated','note','regular'],
  Stores:   ['storeKey','chain','name','lat','lon','krogerLocationId','lastRequested','lastRefreshed'],
  Receipts: ['received','storeKey','storeName','chain','zip','photo','status','type','contributor','hash','pricesAdded','points'],
  Contributors: ['id','nickname','email','joined'],
  Requests: ['received','item','zip'],
  Catalog:  ['itemId','name','unit','amountOnList','krogerSearch','mustContain']
};

// ---------- setup ----------
// Run once from the editor: creates the tabs, the receipts folder and the daily 5 am refresh.
function setup() {
  var ss = ss_();
  Object.keys(SHEETS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) { sh.appendRow(SHEETS[name]); sh.setFrozenRows(1); }
  });
  var cat = ss.getSheetByName('Catalog');
  if (cat.getLastRow() < 2) cat.getRange(2, 1, CATALOG.length, 6).setValues(CATALOG);
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('RECEIPT_FOLDER')) {
    props.setProperty('RECEIPT_FOLDER', DriveApp.createFolder('GrocerySmart Receipts').getId());
  }
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'refreshKroger') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('refreshKroger').timeBased().everyDays(1).atHour(5).create();
  var def = ss.getSheetByName('Sheet1'); if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);
  Logger.log('GrocerySmart is set up.');
}

// Run after adding KROGER_ID and KROGER_SECRET in Project Settings > Script Properties.
function testKroger() {
  krogerToken_(true);
  Logger.log('Kroger keys work.');
}

// ---------- web app ----------
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'me') return json_(me_(String(p.id || '')));
  if (p.action === 'leaders') return json_({ ok: true, leaders: leaders_() });
  if (p.action === 'search') return json_(search_(p));
  if (p.action === 'upc') return json_(upc_(p));
  if (p.action !== 'prices') return json_({ ok: true, service: 'GrocerySmart' });
  var stores = [];
  try { stores = JSON.parse(p.stores || '[]').slice(0, 5); } catch (err) { return json_({ ok: false, error: 'bad stores' }); }
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { trackStores_(stores); fillNewKroger_(stores); } finally { lock.releaseLock(); }
  var want = {}; stores.forEach(function (s) { want[String(s.k)] = 1; });
  var out = {};
  rows_('Prices').forEach(function (r) {
    var k = String(r[0]); if (!want[k]) return;
    var item = String(r[1]), prev = out[k] && out[k][item];
    var entry = { p: +r[2], a: +r[3], src: String(r[4]), t: r[5] instanceof Date ? r[5].toISOString() : String(r[5]) };
    if (+r[7] > +r[2]) entry.r = +r[7]; // regular price when this one is a sale price
    if (!(entry.p > 0 && entry.a > 0)) return;
    if (!prev || new Date(entry.t) > new Date(prev.t)) { out[k] = out[k] || {}; out[k][item] = entry; }
  });
  return json_({ ok: true, prices: out });
}

function doPost(e) {
  var body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false }); }
  var ss = ss_();
  if (body.action === 'request') {
    ss.getSheetByName('Requests').appendRow([new Date(), String(body.name || '').slice(0, 80), String(body.zip || '').slice(0, 5)]);
    return json_({ ok: true });
  }
  if (body.action === 'profile') {
    var id = cleanId_(body.id); if (!id) return json_({ ok: false });
    setProfile_(id, String(body.nickname || '').replace(/[^\w .'-]/g, '').slice(0, 24), String(body.email || '').slice(0, 120));
    return json_({ ok: true });
  }
  if (body.action === 'receipt') {
    ensureColumns_();
    var m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(String(body.image || ''));
    if (!m || m[2].length > 8e6) return json_({ ok: false, error: 'photo' });
    var who = cleanId_(body.id), hash = String(body.hash || '').slice(0, 64), kind = body.type === 'flyer' ? 'flyer' : 'receipt';
    var lock = LockService.getScriptLock(); lock.waitLock(15000);
    try {
      var rec = rows_('Receipts'), today = new Date(new Date().toDateString()), mine = 0;
      for (var i = 0; i < rec.length; i++) {
        if (hash && String(rec[i][9]) === hash) return json_({ ok: false, error: 'duplicate' });
        if (who && String(rec[i][8]) === who && new Date(rec[i][0]) >= today) mine++;
      }
      if (mine >= 10) return json_({ ok: false, error: 'limit' });
      var st = body.store || {};
      var folder = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('RECEIPT_FOLDER'));
      var stamp = Utilities.formatDate(new Date(), 'America/New_York', 'yyyy-MM-dd HHmmss');
      var file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), 'image/' + m[1], stamp + ' ' + kind + ' ' + String(st.n || 'store').slice(0, 40) + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1])));
      ss.getSheetByName('Receipts').appendRow([new Date(), String(st.k || 'other'), String(st.n || ''), String(st.c || ''), String(body.zip || '').slice(0, 5), file.getUrl(), 'new', kind, who, hash, '', '']);
      if (st.k && st.k !== 'other') trackStores_([{ k: st.k, c: st.c, n: st.n, lat: st.lat, lon: st.lon }]);
    } finally { lock.releaseLock(); }
    return json_({ ok: true });
  }
  return json_({ ok: false });
}

// ---------- saver points ----------
// Points are awarded when a photo's prices are added (Receipts: status "added", pricesAdded, points).
// Receipt: 10 + 1 per price added. Flyer: 25 + 1 per price. +20 if it gave a store its first prices.
function cleanId_(id) { id = String(id || ''); return /^[a-z0-9-]{8,40}$/i.test(id) ? id : ''; }

function ensureColumns_() {
  var sh = ss_().getSheetByName('Receipts');
  var want = SHEETS.Receipts;
  if (sh.getLastColumn() < want.length) sh.getRange(1, 1, 1, want.length).setValues([want]);
  if (!ss_().getSheetByName('Contributors')) { var c = ss_().insertSheet('Contributors'); c.appendRow(SHEETS.Contributors); c.setFrozenRows(1); }
}

function setProfile_(id, nick, email) {
  ensureColumns_();
  var sh = ss_().getSheetByName('Contributors'), data = rows_('Contributors');
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][0]) === id) { sh.getRange(i + 2, 2, 1, 2).setValues([[nick, email]]); return; }
  }
  sh.appendRow([id, nick, email, new Date()]);
}

function me_(id) {
  id = cleanId_(id); if (!id) return { ok: false };
  var points = 0, pending = 0, added = 0, flyers = 0, pioneer = 0, prices = 0, nick = '';
  rows_('Receipts').forEach(function (r) {
    if (String(r[8]) !== id) return;
    if (r[6] === 'new') pending++;
    if (r[6] === 'added') { added++; points += +r[11] || 0; prices += +r[10] || 0; if (r[7] === 'flyer') flyers++; if (+r[11] >= 30 + (+r[10] || 0)) pioneer++; }
  });
  rows_('Contributors').forEach(function (r) { if (String(r[0]) === id) nick = String(r[1] || ''); });
  return { ok: true, points: points, pending: pending, photos: added, flyers: flyers, pioneer: pioneer, prices: prices, nickname: nick };
}

function leaders_() {
  var nick = {}, pts = {};
  rows_('Contributors').forEach(function (r) { if (r[1]) nick[String(r[0])] = String(r[1]); });
  rows_('Receipts').forEach(function (r) { if (r[6] === 'added' && nick[String(r[8])]) pts[String(r[8])] = (pts[String(r[8])] || 0) + (+r[11] || 0); });
  return Object.keys(pts).map(function (k) { return { n: nick[k], p: pts[k] }; }).sort(function (a, b) { return b.p - a.p; }).slice(0, 10);
}

// ---------- stores ----------
function rows_(name) {
  var sh = ss_().getSheetByName(name);
  return sh.getLastRow() < 2 ? [] : sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
}

function trackStores_(stores) {
  var sh = ss_().getSheetByName('Stores');
  var data = rows_('Stores'), index = {};
  data.forEach(function (r, i) { index[String(r[0])] = i + 2; });
  var now = new Date();
  stores.forEach(function (s) {
    if (!s || !s.k) return;
    var row = index[String(s.k)];
    if (row) sh.getRange(row, 7).setValue(now);
    else { sh.appendRow([String(s.k), String(s.c || 'other'), String(s.n || '').slice(0, 80), +s.lat || '', +s.lon || '', '', now, '']); index[String(s.k)] = sh.getLastRow(); }
  });
}

// ---------- Kroger ----------
function krogerToken_(force) {
  var cache = CacheService.getScriptCache();
  var tok = !force && cache.get('kroger_token'); if (tok) return tok;
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('KROGER_ID'), secret = props.getProperty('KROGER_SECRET');
  if (!id || !secret) throw new Error('Kroger keys not entered yet');
  var res = UrlFetchApp.fetch('https://api.kroger.com/v1/connect/oauth2/token', {
    method: 'post', muteHttpExceptions: true,
    headers: { Authorization: 'Basic ' + Utilities.base64Encode(id + ':' + secret) },
    payload: { grant_type: 'client_credentials', scope: 'product.compact' }
  });
  if (res.getResponseCode() !== 200) throw new Error('token ' + res.getResponseCode());
  var j = JSON.parse(res.getContentText());
  cache.put('kroger_token', j.access_token, Math.max(60, (j.expires_in || 1800) - 120));
  return j.access_token;
}

function krogerGet_(path, tok) {
  var res = UrlFetchApp.fetch('https://api.kroger.com/v1/' + path, { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' } });
  return res.getResponseCode() === 200 ? JSON.parse(res.getContentText()) : null;
}

// Converts a Kroger size string ("1 gal", "128 fl oz", "12 ct", "2 ct / 16 oz") into the catalog unit.
function amountIn_(size, unit) {
  var s = String(size || '').toLowerCase().replace(/,/g, '').replace(/\bhalf\s+gal/, '0.5 gal');
  var pack = 1, mp = /(\d+(?:\.\d+)?)\s*(?:ct|pk|pack)\s*\/\s*(.*)/.exec(s);
  if (mp) { pack = +mp[1]; s = mp[2]; }
  var m = /(\d+(?:\.\d+)?|\d+\/\d+)\s*(fl\s*oz|gal|gallon|oz|lb|lbs|ct|count|rolls?|rl|dozen|doz|qt|pt)\b/.exec(s);
  if (!m) return 0;
  var q = m[1].indexOf('/') > -1 ? eval_(m[1]) : +m[1], u = m[2].replace(/\s+/g, ' ');
  var v = 0;
  if (unit === 'gal') v = u === 'gal' || u === 'gallon' ? q : u === 'fl oz' ? q / 128 : u === 'qt' ? q / 4 : u === 'pt' ? q / 8 : 0;
  else if (unit === 'dozen') v = u === 'ct' || u === 'count' ? q / 12 : u === 'dozen' || u === 'doz' ? q : 0;
  else if (unit === 'lb') v = u === 'lb' || u === 'lbs' ? q : u === 'oz' ? q / 16 : 0;
  else if (unit === 'oz') v = u === 'oz' ? q : u === 'lb' || u === 'lbs' ? q * 16 : 0;
  else if (unit === 'roll') v = /roll|rl|ct|count/.test(u) ? q : 0;
  return v * pack;
}
function eval_(frac) { var p = frac.split('/'); return +p[0] / +p[1]; }

function refreshKroger() {
  var started = Date.now(), tok;
  try { tok = krogerToken_(); } catch (e) { Logger.log(e.message); return; }
  var ss = ss_(), storeSh = ss.getSheetByName('Stores'), priceSh = ss.getSheetByName('Prices');
  var monthAgo = Date.now() - 30 * 864e5, today = new Date(new Date().toDateString());
  var stores = rows_('Stores').map(function (r, i) { return { row: i + 2, r: r }; })
    .filter(function (x) { return x.r[1] === 'kroger' && x.r[6] && new Date(x.r[6]).getTime() > monthAgo && !(x.r[7] && new Date(x.r[7]) >= today); })
    .sort(function (a, b) { return new Date(a.r[7] || 0) - new Date(b.r[7] || 0); });
  for (var i = 0; i < stores.length; i++) {
    if (Date.now() - started > 4.5 * 60 * 1000) break; // finish the rest on the next run
    refreshStore_(stores[i], tok, storeSh, priceSh);
  }
  pruneOld_();
}

// Fetches today's Kroger prices for one store row ({row, r}) and appends them to Prices.
function refreshStore_(st, tok, storeSh, priceSh) {
  var cat = CATALOG, loc = st.r[5] ? ('00000000' + st.r[5]).slice(-8) : ''; // sheet drops the leading zero
  if (!loc) {
    var lj = krogerGet_('locations?filter.latLong.near=' + st.r[3] + ',' + st.r[4] + '&filter.radiusInMiles=1&filter.limit=1', tok);
    loc = lj && lj.data && lj.data[0] && lj.data[0].locationId;
    if (!loc) { storeSh.getRange(st.row, 8).setValue(new Date()); return 0; }
    storeSh.getRange(st.row, 6).setValue("'" + loc);
  }
  var reqs = cat.map(function (c) {
    return { url: 'https://api.kroger.com/v1/products?filter.term=' + encodeURIComponent(c[4]) + '&filter.locationId=' + loc + '&filter.limit=50',
             headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' }, muteHttpExceptions: true };
  });
  var res = UrlFetchApp.fetchAll(reqs), now = new Date(), out = [];
  res.forEach(function (r, ci) {
    if (r.getResponseCode() !== 200) return;
    var c = cat[ci], best = null;
    (JSON.parse(r.getContentText()).data || []).forEach(function (prod) {
      (prod.items || []).forEach(function (it) {
        var pr = it.price || {}, price = pr.promo > 0 ? pr.promo : pr.regular;
        var amt = amountIn_(it.size, c[2]);
        if (!(price > 0 && amt > 0)) return;
        if (amt < c[3] * 0.5 || amt > c[3] * 3) return; // compare similar sizes only
        if (String(prod.description || '').toLowerCase().indexOf(c[5]) < 0) return; // must be the right product
        if (SKIP_WORDS.test(prod.description || '') && !SKIP_WORDS.test(c[4])) return; // plain version only (no decaf, flavored...)
        if (!best || price / amt < best.price / best.amt) best = { price: price, amt: amt, desc: prod.description + ' ' + it.size, reg: +pr.regular || price };
      });
    });
    if (best) out.push([st.r[0], c[0], best.price, best.amt, 'kroger', now, best.desc, best.reg]);
  });
  ensurePriceHeader_(priceSh);
  if (out.length) priceSh.getRange(priceSh.getLastRow() + 1, 1, out.length, 8).setValues(out);
  storeSh.getRange(st.row, 8).setValue(now);
  return out.length;
}

// Fetches prices right away for Kroger stores a shopper just picked that have none yet (at most 2 per visit).
function fillNewKroger_(stores) {
  var want = {}; stores.forEach(function (s) { if (s && s.c === 'kroger') want[String(s.k)] = 1; });
  if (!Object.keys(want).length) return;
  var today = new Date(new Date().toDateString());
  var todo = rows_('Stores').map(function (r, i) { return { row: i + 2, r: r }; })
    .filter(function (x) { return want[String(x.r[0])] && !(x.r[7] && new Date(x.r[7]) >= today); }).slice(0, 2);
  if (!todo.length) return;
  var tok; try { tok = krogerToken_(); } catch (e) { return; }
  var ss = ss_(), storeSh = ss.getSheetByName('Stores'), priceSh = ss.getSheetByName('Prices');
  todo.forEach(function (st) { refreshStore_(st, tok, storeSh, priceSh); });
}

// Keeps the Prices sheet small: drops Kroger rows older than 14 days.
function pruneOld_() {
  var sh = ss_().getSheetByName('Prices'), data = rows_('Prices');
  var cut = Date.now() - 14 * 864e5;
  var keep = data.filter(function (r) { return r[4] !== 'kroger' || new Date(r[5]).getTime() > cut; });
  if (keep.length === data.length) return;
  writePrices_(sh, data.length, keep);
}

// Replaces all Prices rows (below the header) with `rows`, padding every row to the same width.
function writePrices_(sh, oldCount, rows) {
  var w = Math.max(8, sh.getLastColumn());
  if (oldCount) sh.getRange(2, 1, oldCount, w).clearContent();
  if (!rows.length) return;
  rows = rows.map(function (r) { r = r.slice(0, w); while (r.length < w) r.push(''); return r; });
  sh.getRange(2, 1, rows.length, w).setValues(rows);
}
function ensurePriceHeader_(sh) { if (sh.getRange(1, 8).getValue() !== 'regular') sh.getRange(1, 8).setValue('regular'); }

// Re-fetches Kroger prices now, replacing today's Kroger rows (use after changing the matching rules).
function rerunKroger() {
  var ss = ss_(), storeSh = ss.getSheetByName('Stores'), priceSh = ss.getSheetByName('Prices');
  var stores = rows_('Stores');
  stores.forEach(function (r, i) { if (r[1] === 'kroger') storeSh.getRange(i + 2, 8).setValue(''); });
  var data = rows_('Prices'), keep = data.filter(function (r) { return r[4] !== 'kroger'; });
  ensurePriceHeader_(priceSh);
  writePrices_(priceSh, data.length, keep);
  refreshKroger();
}

// ---------- brand search and barcodes ----------
// Finds the Kroger location id for each Kroger-family store a shopper picked (saved in Stores col F).
function krogerLocs_(stores, tok) {
  var sh = ss_().getSheetByName('Stores'), rows = rows_('Stores'), index = {}, out = [];
  rows.forEach(function (r, i) { index[String(r[0])] = { row: i + 2, loc: r[5] }; });
  stores.forEach(function (s) {
    if (!s || s.c !== 'kroger' || !s.k) return;
    var hit = index[String(s.k)], loc = hit && hit.loc ? ('00000000' + hit.loc).slice(-8) : '';
    if (!loc && s.lat && s.lon) {
      var lj = krogerGet_('locations?filter.latLong.near=' + (+s.lat) + ',' + (+s.lon) + '&filter.radiusInMiles=1&filter.limit=1', tok);
      loc = (lj && lj.data && lj.data[0] && lj.data[0].locationId) || '';
      if (loc && hit) sh.getRange(hit.row, 6).setValue("'" + loc);
    }
    if (loc) out.push({ k: String(s.k), loc: loc });
  });
  return out;
}

// Searches each picked Kroger store for a term (and/or exact product ids) and merges the results:
// [{id, b: brand, d: description, s: size, w: soldBy, img, at: {storeKey: price now}, reg: {storeKey: regular price}}]
// Each store+search is cached for 6 hours so repeat searches don't use up Kroger's daily limit.
function search_(p) {
  var term = String(p.q || '').replace(/[^\w %&'.\/-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  var ids = String(p.ids || '').split(',').filter(function (x) { return /^\d{8,14}$/.test(x); }).slice(0, 10);
  if (!term && !ids.length) return { ok: false, error: 'empty' };
  var stores = []; try { stores = JSON.parse(p.stores || '[]').slice(0, 5); } catch (e) {}
  var tok; try { tok = krogerToken_(); } catch (e) { return { ok: false, error: 'kroger' }; }
  var locs = krogerLocs_(stores, tok); if (!locs.length) locs = [{ k: '', loc: '' }];
  var cache = CacheService.getScriptCache(), jobs = [];
  locs.forEach(function (L) {
    var at = L.loc ? '&filter.locationId=' + L.loc : '';
    if (term) jobs.push({ L: L, path: 'products?filter.term=' + encodeURIComponent(term) + '&filter.limit=50' + at });
    if (ids.length) jobs.push({ L: L, path: 'products?filter.productId=' + ids.join(',') + at });
  });
  var need = jobs.filter(function (j) { j.key = 'kp_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, j.path)); j.data = cache.get(j.key); return !j.data; });
  if (need.length) {
    var res = UrlFetchApp.fetchAll(need.map(function (j) { return { url: 'https://api.kroger.com/v1/' + j.path, headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' }, muteHttpExceptions: true }; }));
    res.forEach(function (r, i) {
      if (r.getResponseCode() !== 200) { need[i].data = '[]'; return; }
      var slim = (JSON.parse(r.getContentText()).data || []).map(function (prod) {
        var it = (prod.items || [])[0] || {}, pr = it.price || {}, img = '';
        (prod.images || []).forEach(function (im) { if (!img || im.perspective === 'front') (im.sizes || []).forEach(function (z) { if (z.size === 'thumbnail') img = z.url; }); });
        return [prod.productId, prod.brand || '', prod.description || '', it.size || '', it.soldBy || '', img, +pr.promo || 0, +pr.regular || 0];
      });
      need[i].data = JSON.stringify(slim);
      try { cache.put(need[i].key, need[i].data, 6 * 3600); } catch (e) {}
    });
  }
  var byId = {}, list = [];
  jobs.forEach(function (j) {
    JSON.parse(j.data || '[]').forEach(function (x) {
      var o = byId[x[0]];
      if (!o) { o = byId[x[0]] = { id: x[0], b: x[1], d: x[2], s: x[3], w: x[4], img: x[5], at: {}, reg: {} }; list.push(o); }
      var now = x[6] > 0 ? x[6] : x[7];
      if (j.L.k && now > 0) { o.at[j.L.k] = now; o.reg[j.L.k] = x[7]; }
    });
  });
  return { ok: true, stores: locs.map(function (L) { return L.k; }).filter(String), products: list.slice(0, 80) };
}

// Kroger product ids are the barcode without its last (check) digit, padded to 13 digits.
function krogerIds_(code) {
  code = String(code || '').replace(/\D/g, '');
  if (code.length === 8 && /^[01]/.test(code)) code = upcE_(code);
  if (code.length < 8 || code.length > 14) return [];
  var pad = function (x) { return ('0000000000000' + x).slice(-13); };
  var a = pad(code.slice(0, -1)), b = pad(code);
  return a === b ? [a] : [a, b];
}
// Expands a short UPC-E barcode to the full 12-digit UPC-A.
function upcE_(e) {
  var n = e[0], d = e.slice(1, 7), c = e[7], last = d[5], mid;
  if (last <= '2') mid = d[0] + d[1] + last + '0000' + d[2] + d[3] + d[4];
  else if (last === '3') mid = d[0] + d[1] + d[2] + '00000' + d[3] + d[4];
  else if (last === '4') mid = d[0] + d[1] + d[2] + d[3] + '00000' + d[4];
  else mid = d.slice(0, 5) + '0000' + last;
  return n + mid + c;
}

// A scanned barcode: Kroger first (with prices at the shopper's stores), then Open Food Facts for the name.
function upc_(p) {
  var code = String(p.code || '').replace(/\D/g, '').slice(0, 14);
  var ids = krogerIds_(code); if (!ids.length) return { ok: false, error: 'code' };
  var r = search_({ ids: ids.join(','), stores: p.stores });
  if (r.ok && r.products.length) return { ok: true, found: 'kroger', products: r.products };
  try {
    var res = UrlFetchApp.fetch('https://world.openfoodfacts.org/api/v2/product/' + code + '.json?fields=product_name,brands,quantity', { muteHttpExceptions: true, headers: { 'User-Agent': 'GrocerySmart/1.0 (grocerysmart.help@gmail.com)' } });
    if (res.getResponseCode() === 200) {
      var j = JSON.parse(res.getContentText()), pr = j && j.product;
      if (pr && pr.product_name) return { ok: true, found: 'off', name: String(pr.product_name).slice(0, 80), brand: String(pr.brands || '').split(',')[0].trim().slice(0, 40), size: String(pr.quantity || '').slice(0, 30) };
    }
  } catch (e) {}
  return { ok: true, found: '' };
}

// Editor test: logs a sample search and a sample barcode (Kroger 2% milk) at the newest Kroger store.
function testSearch() {
  var st = rows_('Stores').filter(function (r) { return r[1] === 'kroger' && r[3]; })[0];
  var stores = JSON.stringify([{ k: String(st[0]), c: 'kroger', n: st[2], lat: st[3], lon: st[4] }]);
  var s = search_({ q: 'taco seasoning', stores: stores });
  Logger.log('search ok=' + s.ok + ' products=' + (s.products || []).length + ' first=' + JSON.stringify((s.products || []).slice(0, 3)));
  var u = upc_({ code: '011110417006', stores: stores });
  Logger.log('upc ' + JSON.stringify(u).slice(0, 600));
  var o = upc_({ code: '078742370804', stores: stores });
  Logger.log('upc2 ' + JSON.stringify(o).slice(0, 400));
}

// ---------- store list snapshots (editor only) ----------
// Builds a compact list of grocery stores in a box (south, west, north, east) from OpenStreetMap
// and writes it as JSON text to the "StoreCache" tab, column A (split into 40,000-character pieces).
// The website ships these lists as static files so the launch area loads instantly.
function buildStoreSnapshot_(s, w, n, e) {
  var b = '(' + s + ',' + w + ',' + n + ',' + e + ');';
  var q = '[out:json][timeout:180];(' +
    'nwr["shop"~"^(supermarket|wholesale|grocery)$"]' + b +
    'nwr["shop"="department_store"]["brand"~"Walmart|Target"]' + b +
    'nwr["brand"~"^(Kroger|Publix|Aldi|ALDI|Walmart|Costco|Harris Teeter|Food Lion|Sprouts Farmers Market|Lidl|Whole Foods Market|Trader Joe\'s|H Mart|Ingles|Sam\'s Club|BJ\'s Wholesale Club)$"]["amenity"!~"."]' + b +
    ');out center tags;';
  var urls = ['https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter'];
  var j = null;
  for (var attempt = 0; attempt < 9 && !j; attempt++) {
    try {
      var res = UrlFetchApp.fetch(urls[attempt % urls.length], { method: 'post', payload: { data: q }, muteHttpExceptions: true });
      var txt = res.getContentText();
      if (res.getResponseCode() === 200 && txt.charAt(0) === '{') j = JSON.parse(txt);
      else Logger.log(urls[attempt % urls.length] + ' ' + res.getResponseCode() + ' ' + txt.slice(0, 120));
    } catch (err) { Logger.log(urls[attempt % urls.length] + ' ' + err.message); j = null; }
    if (!j) Utilities.sleep(8000);
  }
  if (!j) throw new Error('Map servers busy, try again later');
  var out = [];
  (j.elements || []).forEach(function (el) {
    var t = el.tags || {}, lat = el.lat || (el.center && el.center.lat), lon = el.lon || (el.center && el.center.lon);
    var name = t.name || t.brand; if (!name || lat == null) return;
    var addr = [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ') || t['addr:city'] || '';
    out.push([el.type + '/' + el.id, name, t.brand || '', Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5, addr]);
  });
  var text = JSON.stringify({ t: new Date().toISOString(), box: [s, w, n, e], s: out });
  var ss = ss_(), sh = ss.getSheetByName('StoreCache') || ss.insertSheet('StoreCache');
  sh.clear();
  var parts = []; for (var i = 0; i < text.length; i += 40000) parts.push([text.slice(i, i + 40000)]);
  sh.getRange(1, 1, parts.length, 1).setValues(parts);
  Logger.log('stores: ' + out.length + ', pieces: ' + parts.length);
}
// Metro Atlanta (launch area: Gwinnett, North Fulton, Forsyth, Cobb, DeKalb, Fulton and nearby).
function buildAtlantaSnapshot() { buildStoreSnapshot_(33.45, -84.85, 34.45, -83.65); }
