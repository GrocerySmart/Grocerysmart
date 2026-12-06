(function () {
'use strict';
var CFG = window.GS_CONFIG || {};
var CAT = window.GS_CATALOG || [];
var byId = {}; CAT.forEach(function (c) { byId[c.id] = c; });
var DEMO = /[?&]demo=1/.test(location.search);
var $ = function (id) { return document.getElementById(id); };
var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
var money = function (n) { return '$' + n.toFixed(2); };
var unitTxt = function (v, u) { return v < 1 ? (v * 100).toFixed(1) + '¢/' + u : '$' + v.toFixed(2) + '/' + u; };

// ---- chains ----
var KROGER = /\b(kroger|ralphs|fred meyer|king soopers|harris teeter|smith'?s|fry'?s|qfc|mariano'?s|dillons|pick ?'?n ?save|metro market|city market|food 4 less|foods co|baker'?s|gerbes|jay c|pay ?less|ruler)\b/i;
var CHAINS = [
  ['walmart', /walmart/i], ['publix', /publix/i], ['aldi', /\baldi\b/i], ['costco', /costco/i],
  ['target', /\btarget\b/i], ['lidl', /\blidl\b/i], ['bjs', /\bbj'?s\b/i], ['wholefoods', /whole foods/i],
  ['sprouts', /sprouts/i], ['heb', /\bh-?e-?b\b/i], ['foodlion', /food lion/i], ['safeway', /safeway/i],
  ['albertsons', /albertsons/i], ['meijer', /meijer/i], ['wegmans', /wegmans/i], ['ingles', /ingles/i],
  ['traderjoes', /trader joe/i], ['samsclub', /sam'?s club/i], ['winndixie', /winn-?dixie/i], ['giant', /\bgiant\b/i],
  ['stopshop', /stop ?& ?shop/i], ['hyvee', /hy-?vee/i], ['shoprite', /shoprite/i], ['savealot', /save-?a-?lot/i]
];
function chainOf(name) {
  if (KROGER.test(name)) return 'kroger';
  for (var i = 0; i < CHAINS.length; i++) if (CHAINS[i][1].test(name)) return CHAINS[i][0];
  return 'other';
}
var SRC = { kroger: 'Kroger price feed', walmart: 'Walmart price feed', receipt: 'Shopper receipts', flyer: 'Store flyer', sample: 'Sample prices' };

// ---- state ----
var state = { zip: '', here: null, nearby: [], stores: [], list: [{id:'milk',q:1},{id:'eggs',q:1},{id:'bread',q:1},{id:'chicken',q:1},{id:'bananas',q:1},{id:'cereal',q:1}] };
var prices = {}; // storeKey -> itemId -> {p, a, src, t}

// ---- brands, kinds and live shelf search ----
// Store-brand labels (Kroger family first, then other chains for later price feeds).
var STORE_BRAND = /^(kroger|private selection|simple truth|heritage farm|comforts|home chef|smart way|psst|luvsome|abound|bakery fresh goodness|harris teeter|ht traders|ralphs|fred meyer|king soopers|dillons|smith'?s|fry'?s|qfc|mariano'?s|pick ?'?n ?save|great value|sam'?s choice|marketside|kirkland signature|simply nature|happy farms|clancy'?s|millville|friendly farms|publix|greenwise|365\b|good ?& ?gather|market pantry|favorite day|food lion|nature'?s promise|signature (select|farms)|o organics|lucerne|h-e-b|hill country fare|wegmans|member'?s mark)/i;
function V(l, t, m, c) { return { l: l, t: t, m: m, c: c || '' }; }
// "What kind?" choices. t = what we search for, m = words a product must contain, c = matching starter item.
var VARIANTS = {
  milk: [V('Whole', 'whole milk', ['whole', 'milk'], 'milk'), V('2%', '2% reduced fat milk', ['2%', 'milk'], 'milk2'), V('1%', '1% low fat milk', ['1%', 'milk']), V('Skim', 'fat free skim milk', ['milk']), V('Lactose-free', 'lactose free milk', ['lactose', 'milk']), V('Almond', 'almond milk', ['almond']), V('Oat', 'oat milk', ['oat']), V('Soy', 'soy milk', ['soy'])],
  egg: [V('Large', 'large eggs', ['egg'], 'eggs'), V('Extra large', 'extra large eggs', ['extra large', 'egg']), V('Cage-free', 'cage free eggs', ['cage free', 'egg']), V('Organic', 'organic eggs', ['organic', 'egg']), V('Egg whites', 'liquid egg whites', ['egg white'])],
  bread: [V('Whole wheat', 'whole wheat bread', ['wheat', 'bread'], 'bread'), V('White', 'white bread', ['white', 'bread']), V('Multigrain', 'multigrain bread', ['grain', 'bread']), V('Gluten-free', 'gluten free bread', ['gluten', 'bread'])],
  coffee: [V('Ground', 'ground coffee', ['coffee'], 'coffee'), V('Whole bean', 'whole bean coffee', ['bean', 'coffee']), V('K-Cup pods', 'coffee k-cup pods', ['coffee', 'pod']), V('Instant', 'instant coffee', ['instant', 'coffee'])],
  'peanut butter': [V('Creamy', 'creamy peanut butter', ['peanut', 'creamy'], 'pb'), V('Crunchy', 'crunchy peanut butter', ['peanut', 'crunch']), V('Natural', 'natural peanut butter', ['peanut', 'natural'])],
  yogurt: [V('Plain', 'plain yogurt', ['yogurt', 'plain'], 'yogurt'), V('Greek', 'greek yogurt', ['greek', 'yogurt']), V('Vanilla', 'vanilla yogurt', ['vanilla', 'yogurt'])],
  cheese: [V('Shredded cheddar', 'shredded cheddar cheese', ['cheddar'], 'cheese'), V('Sliced', 'sliced cheese', ['slice', 'cheese']), V('Mozzarella', 'shredded mozzarella cheese', ['mozzarella']), V('Block cheddar', 'cheddar cheese block', ['cheddar'])],
  rice: [V('Long grain white', 'long grain white rice', ['rice'], 'rice'), V('Brown', 'brown rice', ['brown', 'rice']), V('Jasmine', 'jasmine rice', ['jasmine']), V('Instant', 'instant rice', ['instant', 'rice'])]
};
var STOP = /^(the|and|with|for|of|an|my|brand|store|any|or|fresh|pack|oz|lb|lbs|ct|gal|gallon|count|bag|box|can|jar|bottle|size)$/;
function stem(w) { return w.length > 4 ? w.replace(/(es|s)$/, '') : w.replace(/s$/, ''); }
function mustWords(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9% ]/g, ' ').split(/\s+/)
    .filter(function (w) { return w && !STOP.test(w) && !/^\d+$/.test(w) && (w.length > 2 || /%/.test(w)); }).map(stem).slice(0, 3);
}
function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
function clean(s) { return String(s || '').replace(/[®™©]/g, '').replace(/\s+/g, ' ').trim(); }
function pname(p) { return clean(p.d).replace(/\s*-?\s*\b(\d+(\.\d+)?\s*(fl\.?\s*oz|oz|lb|lbs|ct|gal|qt|pk|count))\.?$/i, '').replace(/[\s,\-]+$/, '') + (p.s ? ', ' + p.s : ''); }
function variantsFor(text) {
  var t = ' ' + String(text || '').toLowerCase().replace(/[^a-z0-9% ]/g, ' ') + ' ';
  var key = Object.keys(VARIANTS).filter(function (k) { return t.indexOf(' ' + k) > -1; })[0];
  if (!key) return null;
  var vars = VARIANTS[key], v = -1;
  vars.forEach(function (x, i) { if (v < 0 && t.indexOf(' ' + x.l.toLowerCase()) > -1) v = i; });
  return { vars: vars, v: v };
}
function sameBrand(a, b) {
  a = String(a || '').toLowerCase().replace(/[^a-z0-9]/g, ''); b = String(b || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return !!(a && b && (a.indexOf(b) > -1 || b.indexOf(a) > -1));
}
// Package size -> {q, g}: g is 'wt' (ounces), 'vol' (fluid ounces) or 'ct' (count).
function norm(size, soldBy) {
  var s = String(size || '').toLowerCase().replace(/,/g, '').replace(/\bhalf\s+gal/, '0.5 gal'), pack = 1;
  var mp = /(\d+(?:\.\d+)?)\s*(?:ct|pk|pack|count)\s*\/\s*(.*)/.exec(s); if (mp) { pack = +mp[1]; s = mp[2]; }
  var m = /(\d+(?:\.\d+)?|\d+\/\d+)\s*(fl\.?\s*oz|gal(?:lon)?s?|oz|lbs?|ct|count|rolls?|rl|dozen|doz|qt|pt|liters?|l|ml|kg|g|each|ea|pk|pack)\b/.exec(s);
  if (!m) return soldBy === 'WEIGHT' ? { q: 16, g: 'wt' } : null;
  var q = m[1].indexOf('/') > -1 ? +m[1].split('/')[0] / +m[1].split('/')[1] : +m[1], u = m[2].replace(/[\s.]/g, ''), g = 'ct';
  if (u === 'oz') g = 'wt';
  else if (/^lbs?$/.test(u)) { g = 'wt'; q *= 16; }
  else if (u === 'floz') g = 'vol';
  else if (/^gal/.test(u)) { g = 'vol'; q *= 128; }
  else if (u === 'qt') { g = 'vol'; q *= 32; }
  else if (u === 'pt') { g = 'vol'; q *= 16; }
  else if (u === 'l' || /^liter/.test(u)) { g = 'vol'; q *= 33.814; }
  else if (u === 'ml') { g = 'vol'; q /= 29.5735; }
  else if (u === 'g') { g = 'wt'; q /= 28.3495; }
  else if (u === 'kg') { g = 'wt'; q *= 35.274; }
  else if (u === 'dozen' || u === 'doz') q *= 12;
  q *= pack;
  return q > 0 ? { q: q, g: g } : null;
}
function per(u, g, ref) {
  if (g === 'wt' && ref >= 16) return unitTxt(u * 16, 'lb');
  if (g === 'vol' && ref >= 64) return unitTxt(u * 128, 'gal');
  if (g === 'vol' && ref >= 24) return unitTxt(u * 32, 'qt');
  return unitTxt(u, g === 'wt' ? 'oz' : g === 'vol' ? 'fl oz' : 'each');
}

var TTL = 6 * 36e5, found = {}, busy = {};
try { found = JSON.parse(localStorage.getItem('gs-found') || '{}'); } catch (e) { found = {}; }
function saveFound() {
  var keys = Object.keys(found).sort(function (a, b) { return found[b].t - found[a].t; });
  keys.forEach(function (k, i) { if (i >= 40 || Date.now() - found[k].t > 2 * TTL) delete found[k]; });
  try { localStorage.setItem('gs-found', JSON.stringify(found)); } catch (e) {}
}
function storePayload() { return state.stores.map(function (s) { return { k: s.k, c: s.chain, n: s.name, lat: s.lat, lon: s.lon }; }); }
function fkey(term, ids) { return term + '|' + (ids || '') + '|' + state.stores.map(function (s) { return s.k; }).join(','); }
function demoProducts(term) {
  var T = term.replace(/\b\w/g, function (c) { return c.toUpperCase(); }), base = 2 + (term.length % 5);
  var rows = [['Kroger', 'Kroger ' + T, '16 oz', 1], ['Private Selection', 'Private Selection ' + T, '16 oz', 1.35], ['Brand Co', 'Brand Co ' + T, '12 oz', 1.25], ['Brand Co', 'Brand Co ' + T, '24 oz', 2.3]];
  return rows.map(function (r, i) {
    var at = {};
    state.stores.forEach(function (s, si) { if (s.chain === 'kroger' || si === 0) at[s.k] = +(base * r[3] * (1 + si * 0.04)).toFixed(2); });
    return { id: 'demo-' + term + '-' + i, b: r[0], d: r[1], s: r[2], w: '', img: '', at: at };
  });
}
// Live shelf search (Kroger family for now). Results are kept 6 hours on this phone.
function searchFor(term, ids, cb) {
  var k = fkey(term, ids), f = found[k];
  if (f && Date.now() - f.t < TTL) { if (cb) cb(f.p); return; }
  if (DEMO) { found[k] = { t: Date.now(), p: demoProducts(term) }; if (cb) setTimeout(function () { cb(found[k].p); }, 300); return; }
  if (!CFG.api) return;
  if (busy[k]) { busy[k].push(cb); return; }
  busy[k] = [cb];
  var done = function (p, ok) {
    found[k] = { t: ok ? Date.now() : Date.now() - TTL + 12e4, p: p }; saveFound();
    var cbs = busy[k] || []; delete busy[k]; cbs.forEach(function (fn) { if (fn) fn(p); });
  };
  fetch(CFG.api + '?action=search&q=' + encodeURIComponent(term) + (ids ? '&ids=' + encodeURIComponent(ids) : '') + '&stores=' + encodeURIComponent(JSON.stringify(storePayload())))
    .then(function (r) { return r.json(); })
    .then(function (j) { done((j && j.products) || [], !!(j && j.ok && j.products)); })
    .catch(function () { done((f && f.p) || [], false); });
}
function matches(l, prods) {
  var must = l.must || [], list = [];
  (prods || []).forEach(function (p) {
    var n = norm(p.s, p.w); if (!n) return;
    var d = (p.b + ' ' + p.d).toLowerCase(), mine = !!(l.mine && l.mine.id && p.id === l.mine.id);
    if (!mine && !must.every(function (w) { return d.indexOf(w) > -1; })) return;
    list.push({ p: p, n: n, mine: mine });
  });
  var mn = l.mine && norm(l.mine.s, l.mine.w), g = mn && mn.g;
  if (!g) { var cnt = {}; list.forEach(function (x) { cnt[x.n.g] = (cnt[x.n.g] || 0) + 1; }); g = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0]; }
  list = list.filter(function (x) { return x.n.g === g; });
  var qs = list.map(function (x) { return x.n.q; }).sort(function (a, b) { return a - b; });
  var ref = mn ? mn.q : (qs[Math.floor(qs.length / 2)] || 1);
  return { g: g, ref: ref, list: list };
}
function priceAt(x, s) { return (x.p.at && x.p.at[s.k]) || 0; }
function bestAt(pool, s, t) {
  var b = null;
  pool.forEach(function (x) { var pr = priceAt(x, s); if (pr > 0 && (!b || pr / x.n.q < b.unit)) b = { s: s, unit: pr / x.n.q, price: pr, x: x, src: 'kroger', t: t, regUnit: ((x.p.reg && x.p.reg[s.k]) || pr) / x.n.q }; });
  return b;
}
function closestAt(pool, s, ref, t) {
  var b = null, gap = 1e9;
  pool.forEach(function (x) { var pr = priceAt(x, s), d = Math.abs(Math.log(x.n.q / ref)); if (pr > 0 && d < gap) { gap = d; b = { s: s, unit: pr / x.n.q, price: pr, x: x, src: 'kroger', t: t, regUnit: ((x.p.reg && x.p.reg[s.k]) || pr) / x.n.q }; } });
  return b;
}
// ---- items read from shopper receipts and flyers ----
// The nightly photo run saves every item it can read on a receipt or flyer, not just the starter list.
// Its id carries what the site needs: "r:<name>|<unit>|<amount on the list>",
// e.g. "r:Rotel Original Diced Tomatoes & Green Chilies 10 oz|each|1" or "r:Roma tomatoes|lb|1".
var RX = [];
function rxItem(id) {
  id = String(id || '');
  if (byId[id]) return byId[id];
  if (id.indexOf('r:') !== 0) return null;
  var parts = id.slice(2).split('|'), name = clean(parts[0]), unit = clean(parts[1]) || 'each', std = +parts[2] || 1;
  if (!name) return null;
  var it = { id: id, name: name, unit: unit, std: std, amt: unit === 'each' ? (std === 1 ? '1 package' : std + ' packages') : std + ' ' + unit, rx: true };
  byId[id] = it; RX.push(it);
  return it;
}
function rxWhere(it) { // the picked stores that have a price for this item
  return state.stores.filter(function (s) { return prices[s.k] && prices[s.k][it.id]; }).map(function (s) { return s.name; });
}
// Everything the list row and the totals need for one item.
function view(l) {
  var it = byId[l.id];
  if (it && !l.term) {
    return { cat: true, rx: !!it.rx, name: it.name, amt: it.amt, ref: it.std, per: function (u) { return it.unit === 'each' ? money(u) + ' each' : unitTxt(u, it.unit); },
      of: offers(it).map(function (o) { return { s: o.s, unit: o.unit, price: o.unit * it.std, src: o.src, t: o.t, regUnit: o.regUnit || o.unit }; }) };
  }
  var amt = l.pref === 'mine' && l.mine ? 'Your brand: ' + clean(l.mine.b || l.mine.d) + (l.mine.s ? ', ' + l.mine.s : '') : l.pref === 'store' ? 'Store brand' : 'Any brand, cheapest';
  var ids = l.mine && l.mine.id ? l.mine.id : '', f = found[fkey(l.term, ids)];
  if (!f || Date.now() - f.t > TTL) searchFor(l.term, ids, function () { render(); });
  if (!f) return { name: l.name, amt: amt, ref: 1, per: function () { return ''; }, of: [], loading: !!(CFG.api || DEMO) };
  var m = matches(l, f.p), t = new Date(f.t).toISOString();
  var fits = m.list.filter(function (x) { return x.n.q >= m.ref / 3 && x.n.q <= m.ref * 3; });
  var pool = l.pref === 'store' ? fits.filter(function (x) { return STORE_BRAND.test(clean(x.p.b)); }) : fits;
  var exact = m.list.filter(function (x) { return x.mine; });
  var brand = l.mine ? m.list.filter(function (x) { return sameBrand(x.p.b, l.mine.b); }) : [];
  var of = [];
  state.stores.forEach(function (s) {
    var o = l.pref === 'mine' ? (bestAt(exact, s, t) || closestAt(brand, s, m.ref, t)) : bestAt(pool, s, t);
    if (o) of.push(o);
  });
  of.sort(function (a, b) { return a.unit - b.unit; });
  var sim = null;
  if (l.pref !== 'any') {
    state.stores.forEach(function (s) { var o = bestAt(fits, s, t); if (o && (!sim || o.unit < sim.unit)) sim = o; });
    if (sim && of[0] && (sim.x.p.id === of[0].x.p.id || sim.unit > of[0].unit * 0.95)) sim = null;
    if (sim) sim.save = of[0] ? (of[0].unit - sim.unit) * m.ref * (l.q || 1) : 0;
  }
  return { name: l.name, amt: amt, ref: m.ref, per: function (u) { return per(u, m.g, m.ref); }, of: of, sim: sim, any: m.list.length };
}
try { var s = JSON.parse(localStorage.getItem('gs-v2') || 'null'); if (s && Array.isArray(s.list)) { state = Object.assign(state, s); } } catch (e) {}
state.list.forEach(function (l) { rxItem(l.id); });
function save() { try { localStorage.setItem('gs-v2', JSON.stringify(state)); } catch (e) {} }
var myId = '';
try { myId = localStorage.getItem('gs-id') || ''; if (!myId) { myId = (crypto.randomUUID ? crypto.randomUUID() : 'id' + Date.now() + Math.random().toString(36).slice(2)).replace(/[^a-z0-9-]/gi, ''); localStorage.setItem('gs-id', myId); } } catch (e) { myId = 'id' + Date.now(); }
var photoKind = 'receipt';

function miles(a, b, c, d) {
  var R = 3958.8, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r;
  var h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) * Math.sin(y / 2);
  return 2 * R * Math.asin(Math.sqrt(h));
}
function ago(t) {
  if (!t) return '';
  var d = Math.floor((Date.now() - new Date(t).getTime()) / 864e5);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago';
}

// ---- store finder ----
function setNote(t) { var n = $('topNote'); n.textContent = t; n.classList.remove('flash'); }
function announce(html) { // a bright, noticeable result message under the search bar
  var n = $('topNote'); n.innerHTML = html; n.classList.remove('flash'); void n.offsetWidth; n.classList.add('flash');
}
function findByZip(zip) {
  searching(true); searchingCard('Looking up ' + zip + '\u2026');
  setNote('Looking up ' + zip + '\u2026');
  fetch('https://api.zippopotam.us/us/' + encodeURIComponent(zip)).then(function (r) {
    if (!r.ok) throw new Error('zip');
    return r.json();
  }).then(function (j) {
    var p = j.places && j.places[0];
    if (!p) throw new Error('zip');
    state.zip = zip;
    state.here = { lat: +p.latitude, lon: +p.longitude, label: p['place name'] + ', ' + p['state abbreviation'] };
    findStores();
  }).catch(function () { searching(false); render(); setNote('We couldn\u2019t find that ZIP code. Check it and try again.'); });
}
var NOT_GROCERY = /pharmacy|fuel|gas station|liquor|wine|home improvement|outlet|tire|auto|lumber|supply|furniture|hardware|vape|tobacco|smoke shop|car wash/i;
var SNAPSHOTS = [{ file: 'stores-atl.json', box: [33.45, -84.85, 34.45, -83.65] }]; // instant store lists (launch area)
var busyFind = false, noteExtra = '', userAsked = false, storeMsg = '', showAllStores = false, loadingStores = {}, stickyStores = {}, anchor = null;
// After a search the shopper started, bring their stores into view and highlight them.
function revealStores() {
  var c = $('storesCard'); if (!c) return;
  var names = state.stores.map(function (x) { return x.name; });
  if (names.length) {
    var t = $('topNote');
    t.insertAdjacentHTML('beforeend', '<br>Comparing <b>' + esc(names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0]) + '</b>. <a href="#storesCard" class="seestores">Change stores</a>');
  }
  setTimeout(function () {
    c.scrollIntoView({ behavior: 'smooth', block: 'start' });
    c.classList.remove('lookhere'); void c.offsetWidth; c.classList.add('lookhere');
  }, 250);
}
var viaGps = false;
function searching(on) {
  busyFind = on;
  var b = $('locForm').querySelector('button[type=submit]'), g = $('gps');
  b.disabled = g.disabled = on;
  b.innerHTML = on && !viaGps ? '<span class="spin" aria-hidden="true"></span>Searching\u2026' : 'Find stores';
  g.innerHTML = on && viaGps ? '<span class="spin" aria-hidden="true"></span>Locating\u2026' : 'Use my location';
  if (!on) viaGps = false;
  $('locForm').setAttribute('aria-busy', on ? 'true' : 'false');
}
function searchingCard(msg) {
  $('stores').innerHTML = '<div class="looking"><span class="spin big" aria-hidden="true"></span><div><b>Searching for stores near you\u2026</b><small>' + esc(msg) + '</small></div></div>';
}
function toStore(h) {
  return function (x) {
    var name = x.name; if (!name || x.lat == null || NOT_GROCERY.test(name)) return null;
    return { k: x.k, name: name, chain: chainOf(x.brand + ' ' + name), lat: x.lat, lon: x.lon, addr: x.addr || '', mi: miles(h.lat, h.lon, x.lat, x.lon) };
  };
}
function overpassStores(h) {
  var a = '(around:14000,' + h.lat + ',' + h.lon + ');';
  var q = '[out:json][timeout:60];(' +
    'nwr["shop"~"^(supermarket|wholesale|grocery)$"]' + a +
    'nwr["shop"="department_store"]["brand"~"Walmart|Target"]' + a +
    'nwr["brand"~"^(Kroger|Publix|Aldi|ALDI|Walmart|Costco|Harris Teeter|Food Lion)$"]["amenity"!~"."]' + a +
    ');out center tags 120;';
  var servers = ['https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter'];
  var ask = function (url) {
    return fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
      .then(function (res) { return res.text(); })
      .then(function (t) { if (t.charAt(0) !== '{') throw new Error('busy'); return JSON.parse(t); });
  };
  var first = function () { return new Promise(function (ok, no) { var n = servers.length; servers.forEach(function (u) { ask(u).then(ok, function () { if (--n === 0) no(new Error('busy')); }); }); }); };
  var started = Date.now(), tries = 0;
  var attempt = function () {
    tries++;
    return first().catch(function () {
      if (Date.now() - started > 75000) throw new Error('busy');
      searchingCard(tries === 1 ? 'The store map is busy right now. Trying again\u2026' : 'Still trying\u2026 the map is very busy. Thanks for waiting.');
      return new Promise(function (ok) { setTimeout(ok, 5000); }).then(attempt);
    });
  };
  return attempt().then(function (j) {
    return (j.elements || []).map(function (e) {
      var t = e.tags || {};
      return { k: e.type + '/' + e.id, name: t.name || t.brand, brand: t.brand || '', lat: e.lat || (e.center && e.center.lat), lon: e.lon || (e.center && e.center.lon), addr: [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ') || t['addr:city'] || '' };
    });
  });
}
function snapshotStores(h) {
  var snap = SNAPSHOTS.filter(function (x) { var b = x.box; return h.lat >= b[0] && h.lat <= b[2] && h.lon >= b[1] && h.lon <= b[3]; })[0];
  if (!snap) return null;
  return fetch(snap.file).then(function (r) { if (!r.ok) throw new Error('snap'); return r.json(); }).then(function (j) {
    return j.s.map(function (x) { return { k: x[0], name: x[1], brand: x[2], lat: x[3], lon: x[4], addr: x[5] }; })
      .filter(function (x) { return miles(h.lat, h.lon, x.lat, x.lon) <= 8.7; });
  });
}
function findStores() {
  var h = state.here; if (!h) return;
  showAllStores = false; storeMsg = ''; stickyStores = {};
  searching(true);
  setNote('Searching for grocery stores near ' + h.label + '\u2026');
  searchingCard('This usually takes a few seconds.');
  var ck = 'gs-stores4-' + h.lat.toFixed(2) + ',' + h.lon.toFixed(2), cached = null;
  try { cached = JSON.parse(localStorage.getItem(ck) || 'null'); } catch (e) {}
  var slow = setTimeout(function () { searchingCard('Still looking\u2026 the first search in a new area can take up to a minute.'); }, 9000);
  var get = cached && Date.now() - cached.t < 30 * 864e5 ? Promise.resolve(cached.list)
    : (snapshotStores(h) || Promise.reject(new Error('none'))).catch(function () { return overpassStores(h); })
      .then(function (list) { try { localStorage.setItem(ck, JSON.stringify({ t: Date.now(), list: list })); } catch (e) {} return list; });
  get.then(function (list) {
      clearTimeout(slow); searching(false);
      var seen = {};
      state.nearby = list.map(toStore(h)).filter(function (x) {
        if (!x) return false;
        var near = x.chain + '@' + x.lat.toFixed(3) + ',' + x.lon.toFixed(3);
        if (seen[x.k] || seen[near]) return false; seen[x.k] = seen[near] = 1; return true;
      }).sort(function (a, b) { return a.mi - b.mi; }).slice(0, 30);
      if (!state.stores.length) {
        var picked = [], chains = {};
        var pick = function (s) { if (picked.length < 3 && !chains[s.chain]) { chains[s.chain] = 1; picked.push(s); } };
        state.nearby.forEach(function (s) { if (s.chain === 'kroger') pick(s); }); // live prices first
        state.nearby.forEach(function (s) { if (s.chain !== 'other') pick(s); }); // then well-known chains
        state.nearby.forEach(pick);
        state.stores = picked;
      }
      var found = state.nearby.length ? state.nearby.length + ' grocery stores within about 9 miles.' + (DEMO ? ' Preview mode: prices are samples, not real.' : '') : 'We didn\u2019t find grocery stores here. Try a nearby ZIP code.';
      if (h.fromGps) { announce('<b>\u2713 Showing stores near ' + esc(h.label) + '.</b> ' + esc(found) + (noteExtra ? '<br>' + esc(noteExtra.trim()) : '')); $('zip').value = ''; $('zip').placeholder = h.label === 'your location' ? 'Near you' : 'Near ' + h.label; }
      else if (userAsked) announce('<b>\u2713 ' + esc(found.replace('about 9 miles.', 'about 9 miles of ' + h.label + '.')) + '</b>');
      else setNote(found.replace('about 9 miles.', 'about 9 miles of ' + h.label + '.') + noteExtra);
      noteExtra = '';
      save(); loadPrices(); if (userAsked) { userAsked = false; render(); revealStores(); }
    })
    .catch(function () {
      clearTimeout(slow); searching(false); userAsked = false;
      if (state.stores.length) { setNote('Showing your saved stores. The store map is busy, so the nearby list will refresh later.'); loadPrices(); return; }
      setNote('The store map is very busy right now. Please try again in a few minutes.');
      $('stores').innerHTML = '<p class="status">Couldn\u2019t load stores yet. Tap “Find stores” to try again.</p>';
    });
}

// ---- prices ----
function samplePrices() {
  var base = { milk:3.39, milk2:3.39, eggs:3.19, bread:.135, butter:4.39, cheese:.31, yogurt:.103, bananas:.59, apples:1.69, potatoes:.79, onions:1.09, chicken:3.89, beef:5.49, rice:.79, pasta:1.29, cereal:.27, oats:.11, pb:.14, coffee:.38, oj:7.38, beans:.07, tp:.62 };
  var mult = { kroger:1, publix:1.18, aldi:.84, walmart:.92, costco:.8, target:1.05, lidl:.86, other:1.08 };
  state.stores.forEach(function (s, si) {
    var m = mult[s.chain] || 1.04; prices[s.k] = {};
    CAT.forEach(function (c, ci) {
      if ((s.chain === 'aldi' || s.chain === 'lidl') && (c.id === 'cereal' || c.id === 'coffee')) return;
      if (s.chain === 'other' && ci % 4 === 1) return;
      var wobble = 1 + (((ci * 7 + si * 3) % 9) - 4) / 100;
      prices[s.k][c.id] = { p: base[c.id] * m * wobble * c.std, a: c.std, src: 'sample', t: new Date(Date.now() - ((ci + si) % 5) * 864e5).toISOString() };
      if ((ci + si) % 4 === 0) prices[s.k][c.id].r = prices[s.k][c.id].p * 1.25; // a few sample sales
    });
  });
}
function loadPrices() {
  if (DEMO) { samplePrices(); render(); return; }
  if (!CFG.api || !state.stores.length) { render(); return; }
  var payload = state.stores.map(function (s) { return { k: s.k, c: s.chain, n: s.name, lat: s.lat, lon: s.lon }; });
  fetch(CFG.api + '?action=prices&stores=' + encodeURIComponent(JSON.stringify(payload)))
    .then(function (r) { return r.json(); })
    .then(function (j) { if (j && j.prices) Object.keys(j.prices).forEach(function (k) { prices[k] = j.prices[k]; Object.keys(prices[k]).forEach(rxItem); }); loadingStores = {}; render(); })
    .catch(function () { loadingStores = {}; render(); });
}
function offers(item) {
  var out = [];
  state.stores.forEach(function (s) {
    var e = prices[s.k] && prices[s.k][item.id];
    if (e && e.p > 0 && e.a > 0) out.push({ s: s, unit: e.p / e.a, src: e.src, t: e.t, regUnit: (e.r > e.p ? e.r : e.p) / e.a });
  });
  return out.sort(function (a, b) { return a.unit - b.unit; });
}

// ---- render ----
function render() {
  var keep = anchor && Date.now() < anchor.until ? anchor : null;
  $('chips').innerHTML = CAT.filter(function (c) { return !state.list.some(function (l) { return l.id === c.id; }); }).slice(0, 6)
    .map(function (c) { return '<button class="chip" type="button" data-add="' + c.id + '">+ ' + esc(c.name) + '</button>'; }).join('');
  var hasStores = state.stores.length > 0;
  var hasKroger = state.stores.some(function (s) { return s.chain === 'kroger'; });
  var views = state.list.map(view);
  $('rows').innerHTML = state.list.map(function (l, i) {
    var v = views[i], of = v.of, best = of[0];
    var none = !hasStores ? 'Pick your stores to see prices.'
      : v.loading ? 'Checking the shelves\u2026'
      : v.cat ? 'No price at your stores yet. Snap a receipt or this week\u2019s flyer to add it and earn points.'
      : !hasKroger ? 'Brand prices come live from Kroger-family stores for now. Snap a receipt to add your other stores.'
      : l.pref === 'mine' ? 'Your brand isn\u2019t on the shelf at your stores right now.'
      : v.any ? 'Not in stock at your stores right now.' : 'No match on the shelves. Tap “Change” to try a simpler name.';
    var tag = best
      ? '<div class="tag"><span class="st">' + esc(best.s.name) + '</span><span class="pr">' + money(v.cat ? best.unit * v.ref * l.q : best.price * l.q) + '</span><br><span class="un">' + v.per(best.unit) + ' · ' + esc(ago(best.t)) + '</span>' + (best.regUnit > best.unit * 1.01 ? '<span class="sale">On sale · usually ' + money(best.regUnit * (v.cat ? v.ref : best.x.n.q) * l.q) + '</span>' : '') + (best.x ? '<span class="pd">' + esc(pname(best.x.p)) + '</span>' : '') + '</div>'
      : '<div class="tag none"><span class="un">' + none + '</span></div>';
    var missing = best ? state.stores.filter(function (s) { return !of.some(function (o) { return o.s.k === s.k; }); }) : [];
    var oth = of.slice(1).map(function (o) { return '<span>' + esc(o.s.name) + ' <b>' + v.per(o.unit) + '</b></span>'; })
      .concat(missing.map(function (s) { return '<span>' + esc(s.name) + ' no price yet</span>'; })).join('');
    var sim = v.sim ? '<div class="sim"><b>Similar for less:</b> ' + esc(pname(v.sim.x.p)) + ' at ' + esc(v.sim.s.name) + ', ' + money(v.sim.price) + ' (' + v.per(v.sim.unit) + ')' + (v.sim.save > 0.005 ? '. You\u2019d save about ' + money(v.sim.save) + '.' : '.') + ' <button type="button" class="swap" data-swap="' + i + '">Switch to this</button></div>' : '';
    return '<li class="row"><div><h3>' + esc(v.name) + '</h3><span class="amt">' + esc(v.amt) + (l.q > 1 ? ' × ' + l.q : '') + '</span>' +
      '<div class="qty"><button type="button" data-q="' + i + '" data-d="-1" aria-label="Fewer">−</button><span>' + l.q + '</span><button type="button" data-q="' + i + '" data-d="1" aria-label="More">+</button>' + (v.rx ? '' : '<button type="button" class="rm brandb" data-pick="' + i + '">' + (v.cat || l.pref === 'any' ? 'Choose brand' : 'Change') + '</button>') + '<button type="button" class="rm" data-rm="' + i + '">Remove</button></div></div>' +
      tag + (oth ? '<div class="others">' + oth + '</div>' : '') + sim + '</li>';
  }).join('') || '<li class="sub">Your list is empty. Add an item above.</li>';

  renderTrip(views);
  var keys = state.stores.map(function (s) { return s.k; });
  var list = state.nearby.length ? state.nearby.slice() : [];
  state.stores.forEach(function (s) { if (!list.some(function (n) { return n.k === s.k; })) list.unshift(s); });
  var hidden = 0;
  if (!showAllStores && list.length > 10) { var shown = list.filter(function (s, i) { return i < 10 || keys.indexOf(s.k) > -1 || stickyStores[s.k]; }); hidden = list.length - shown.length; list = shown; }
  list.forEach(function (s) { stickyStores[s.k] = 1; });
  $('stores').innerHTML = list.length ? list.map(function (s) {
    var on = keys.indexOf(s.k) > -1, any = prices[s.k] && Object.keys(prices[s.k]).length;
    var srcLine = on && loadingStores[s.k] && !any ? 'Loading prices\u2026' : on ? (any ? SRC[prices[s.k][Object.keys(prices[s.k])[0]].src] || 'Shopper receipts' : (s.chain === 'kroger' && CFG.api ? 'Kroger prices load within a day' : 'No prices yet: snap a flyer for bonus points')) : (s.addr || '');
    return '<button class="store" type="button" data-store="' + esc(s.k) + '" aria-pressed="' + on + '"><span class="dot"></span><span><b>' + esc(s.name) + '</b><small>' + esc(srcLine) + '</small></span><span class="mi">' + (s.mi != null ? s.mi.toFixed(1) + ' mi' : '') + '</span></button>';
  }).join('') + (hidden ? '<button type="button" class="btn alt morestores" data-morestores="1">Show ' + hidden + ' more stores</button>' : '') : '<p class="status">Enter your ZIP code at the top, or tap “Use my location”.</p>';
  $('pickCount').textContent = (state.stores.length ? state.stores.length + ' of 3 picked. ' : '') + 'Tap a store to add or remove it.';
  $('storeMsg').textContent = storeMsg; $('storeMsg').hidden = !storeMsg;

  var split = 0, tot = {}, counted = 0;
  state.stores.forEach(function (s) { tot[s.k] = { sum: 0, miss: 0 }; });
  state.list.forEach(function (l, i) {
    var v = views[i], of = v.of; if (!of.length) return;
    counted++; split += of[0].unit * v.ref * l.q;
    state.stores.forEach(function (s) { var o = of.filter(function (x) { return x.s.k === s.k; })[0]; if (o) tot[s.k].sum += o.unit * v.ref * l.q; else tot[s.k].miss++; });
  });
  var full = state.stores.filter(function (s) { return !tot[s.k].miss; });
  var bestStore = full.sort(function (a, b) { return tot[a.k].sum - tot[b.k].sum; })[0];
  var saving = bestStore ? tot[bestStore.k].sum - split : 0;
  if (!counted) {
    $('big').textContent = '$0.00';
    $('saveLine').textContent = hasStores ? 'Prices show here as soon as your stores have them.' : 'Pick your stores to compare prices.';
  } else if (bestStore && saving > 0.005) {
    $('big').innerHTML = 'Save <span>' + money(saving) + '</span>';
    $('saveLine').textContent = 'by buying each item at the store where it costs least, instead of doing all your shopping at ' + bestStore.name + '.';
  } else {
    $('big').textContent = money(split);
    $('saveLine').textContent = 'Your list at the best prices among your stores.';
  }
  var rowsB = state.stores.map(function (s) { return { n: s.name, v: tot[s.k].sum, m: tot[s.k].miss }; });
  if (counted) rowsB.push({ n: 'Cheapest mix', v: split, m: 0, split: 1 });
  var max = Math.max.apply(null, rowsB.map(function (r) { return r.v; }).concat([1]));
  $('bars').innerHTML = rowsB.map(function (r) {
    return '<div class="bar' + (r.split ? ' split' : '') + '"><span>' + esc(r.n) + '</span><div class="tr"><div class="fl" style="width:' + (r.v / max * 100).toFixed(1) + '%"></div></div>' + (r.m ? '<em>' + r.m + ' missing</em>' : '<b>' + money(r.v) + '</b>') + '</div>';
  }).join('');
  $('rStore').innerHTML = state.stores.map(function (s) { return '<option value="' + esc(s.k) + '">' + esc(s.name) + '</option>'; }).join('') + '<option value="other">Another store</option>';
  save();
  if (keep) { var nb = document.querySelector('.store[data-store="' + (window.CSS && CSS.escape ? CSS.escape(keep.k) : keep.k) + '"]'); if (nb) { var d = nb.getBoundingClientRect().top - keep.top; if (Math.abs(d) > 1) window.scrollBy({ top: d, left: 0, behavior: 'instant' }); } }
}

// ---- events ----
document.addEventListener('click', function (e) {
  var t = e.target.closest('button'); if (!t) return;
  if (t.dataset.add) { state.list.push({ id: t.dataset.add, q: 1 }); render(); }
  else if (t.dataset.q) { var l = state.list[+t.dataset.q]; l.q = Math.max(1, l.q + (+t.dataset.d)); render(); }
  else if (t.dataset.rm) { state.list.splice(+t.dataset.rm, 1); render(); }
  else if (t.dataset.pick) { pickerForRow(+t.dataset.pick); }
  else if (t.dataset.skip) { var sk = t.dataset.skip, tp = buildTrip(state.list.map(view)), gg = tp.groups[sk]; if (gg && gg.skip) gg.skip.moves.forEach(function (m) { state.list[m.i].at = m.to; }); render(); }
  else if (t.dataset.keep) { state.keepStops = state.keepStops || {}; state.keepStops[t.dataset.keep] = true; render(); }
  else if (t.dataset.swap) {
    var sl = state.list[+t.dataset.swap], sv = sl && view(sl);
    if (!sv || !sv.sim) return;
    var sp = sv.sim.x.p, before = found[fkey(sl.term, sl.mine && sl.mine.id || '')];
    sl.pref = 'mine'; sl.mine = { id: sp.id, b: sp.b, d: sp.d, s: sp.s, w: sp.w, img: sp.img }; sl.name = cap(clean(sp.d));
    if (before && !found[fkey(sl.term, sp.id)]) found[fkey(sl.term, sp.id)] = before; // already have its prices
    render();
  }
  else if (t.dataset.morestores) { showAllStores = true; render(); }
  else if (t.dataset.store) {
    var k = t.dataset.store, on = state.stores.some(function (s) { return s.k === k; });
    anchor = { k: k, top: t.getBoundingClientRect().top, until: Date.now() + 8000 };
    storeMsg = '';
    if (on) state.stores = state.stores.filter(function (s) { return s.k !== k; });
    else {
      var st = state.nearby.filter(function (s) { return s.k === k; })[0]; if (!st) return;
      if (state.stores.length >= 3) { storeMsg = 'You can compare up to 3 stores. Tap a checked store to remove it, then pick this one.'; render(); return; }
      state.stores.push(st); loadingStores[k] = 1;
    }
    save(); render(); // show the change right away; prices fill in when they arrive
    loadPrices();
  }
});
$('add').addEventListener('submit', function (e) {
  e.preventDefault();
  var v = $('item').value.trim(); if (!v) return;
  $('item').value = ''; hideSugg(); pickerForText(v);
});
$('locForm').addEventListener('submit', function (e) {
  e.preventDefault();
  if (busyFind) return;
  var z = $('zip').value.trim();
  if (!/^\d{5}$/.test(z)) { setNote('Enter a 5-digit ZIP code.'); return; }
  state.stores = []; userAsked = true; findByZip(z);
});
// Approximate area from the internet connection, used when exact location isn't available.
function approxArea(why) {
  searchingCard('Finding your area\u2026');
  return fetch('https://get.geojs.io/v1/ip/geo.json').then(function (r) { return r.json(); }).then(function (j) {
    var lat = +j.latitude, lon = +j.longitude;
    if (!isFinite(lat) || !isFinite(lon) || j.country_code !== 'US') throw new Error('area');
    state.here = { lat: lat, lon: lon, label: (j.city ? j.city + ', ' : '') + (STATE_ABBR[j.region] || j.region || 'your area'), fromGps: true }; state.zip = ''; state.stores = [];
    noteExtra = ' ' + why;
    findStores();
  }).catch(function () {
    searching(false); render();
    announce('<b>We couldn\u2019t find your location.</b> Type your ZIP code above and tap Find stores.');
    try { $('zip').focus(); } catch (e) {}
  });
}
var STATE_ABBR = { Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA', Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE', 'District of Columbia': 'DC', Florida: 'FL', Georgia: 'GA', Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA', Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME', Maryland: 'MD', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN', Mississippi: 'MS', Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR', Pennsylvania: 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD', Tennessee: 'TN', Texas: 'TX', Utah: 'UT', Vermont: 'VT', Virginia: 'VA', Washington: 'WA', 'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY' };
$('gps').addEventListener('click', function () {
  if (busyFind) return;
  viaGps = true; userAsked = true; searching(true); announce('<b>Finding your location\u2026</b> If your phone asks, tap <b>Allow</b>.'); searchingCard('Finding your location\u2026');
  if (!navigator.geolocation) { approxArea('We used your approximate area.'); return; }
  var done = false;
  var fallback = setTimeout(function () { if (!done) { done = true; approxArea('Location took too long, so we used your approximate area.'); } }, 12000);
  navigator.geolocation.getCurrentPosition(function (p) {
    if (done) return; done = true; clearTimeout(fallback);
    state.here = { lat: p.coords.latitude, lon: p.coords.longitude, label: 'your location', fromGps: true }; state.zip = ''; state.stores = []; findStores();
  }, function (err) {
    if (done) return; done = true; clearTimeout(fallback);
    approxArea(err && err.code === 1 ? 'Your browser isn\u2019t sharing your location, so this is your approximate area. For exact results, type your ZIP code.' : 'We couldn\u2019t get an exact location, so this is your approximate area. For exact results, type your ZIP code.');
  }, { enableHighAccuracy: false, timeout: 11000, maximumAge: 600000 });
});

// ---- receipt photos ----
var dlg = $('dlg'), photo = null, sentCount = 0;
function photoForm() { // back to an empty photo form (keeps the store and the receipt/flyer choice)
  photo = null; $('photo').value = ''; $('dlgMsg').textContent = ''; $('thumb').hidden = true; $('dropText').hidden = false; $('send').disabled = true;
  $('dlgForm').hidden = false; $('dlgDone').hidden = true;
}
function photoDone(title, text, canAgain) {
  $('dlgForm').hidden = true; $('dlgDone').hidden = false;
  $('doneH').textContent = title; $('doneP').textContent = text;
  $('again').hidden = !canAgain; $('again').textContent = photoKind === 'flyer' ? 'Snap the next flyer page' : 'Snap another receipt';
  try { $(canAgain ? 'again' : 'doneBtn').focus(); } catch (e) {}
}
$('again').addEventListener('click', function () { photoForm(); $('photo').click(); }); // opens the camera right away
$('doneBtn').addEventListener('click', function () {
  dlg.close(); window.scrollTo(0, 0);
  if (sentCount) announce('<b>\u2713 Thank you! ' + sentCount + (sentCount === 1 ? ' photo' : ' photos') + ' sent.</b> Your points arrive once the prices are added, usually within a day.');
});
$('snap').addEventListener('click', function () {
  sentCount = 0; setKind('receipt'); photoForm();
  if (!CFG.api && !DEMO) $('dlgMsg').textContent = 'Photo sharing opens soon.';
  try { dlg.showModal(); } catch (err) { dlg.setAttribute('open', ''); }
});
$('close').addEventListener('click', function () { dlg.close(); });
$('photo').addEventListener('change', function (e) {
  var f = e.target.files && e.target.files[0]; if (!f) return;
  var img = new Image(), url = URL.createObjectURL(f);
  img.onload = function () {
    var sc = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    photo = c.toDataURL('image/jpeg', 0.82); URL.revokeObjectURL(url);
    $('thumb').src = photo; $('thumb').hidden = false; $('dropText').hidden = true; $('send').disabled = !CFG.api;
  };
  img.src = url;
});
function setKind(k) {
  photoKind = k;
  $('kReceipt').setAttribute('aria-pressed', k === 'receipt'); $('kFlyer').setAttribute('aria-pressed', k === 'flyer');
  $('kindHint').textContent = k === 'flyer' ? 'Weekly flyer: 25 points + 1 per price added. One photo per page.' : 'Receipt: 10 points + 1 per price added.';
}
$('kReceipt').addEventListener('click', function () { setKind('receipt'); });
$('kFlyer').addEventListener('click', function () { setKind('flyer'); });
function sha(text) {
  if (!(window.crypto && crypto.subtle)) return Promise.resolve('');
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }).catch(function () { return ''; });
}
$('send').addEventListener('click', function () {
  if (!photo || !CFG.api) return;
  var k = $('rStore').value, st = state.stores.filter(function (s) { return s.k === k; })[0] || { k: 'other', name: 'Another store', chain: 'other' };
  $('send').disabled = true; $('dlgMsg').textContent = 'Sending\u2026';
  sha(photo).then(function (hash) {
    return fetch(CFG.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'receipt', type: photoKind, id: myId, hash: hash, store: { k: st.k, n: st.name, c: st.chain, lat: st.lat, lon: st.lon }, zip: state.zip, image: photo }) });
  })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (j && j.ok) {
        sentCount++; loadMe();
        photoDone('Got it, thank you!', (photoKind === 'flyer' ? 'Flyer page received. ' : 'Receipt received. ') + 'Your points (' + (photoKind === 'flyer' ? '25' : '10') + ' + 1 for each price added) arrive once its prices are added, usually within a day.' + (sentCount > 1 ? ' That\u2019s ' + sentCount + ' photos so far.' : ''), true);
        return;
      }
      var err = j && j.error;
      if (err === 'duplicate') { photoDone('Already received', 'This photo was sent before, so it only counts once. Thank you!', true); return; }
      if (err === 'limit') { photoDone('That\u2019s 10 for today', 'You\u2019ve sent 10 photos today. Thank you! Come back tomorrow for more points.', false); return; }
      $('dlgMsg').textContent = 'That didn\u2019t go through. Please try again.'; $('send').disabled = false;
    })
    .catch(function () { $('dlgMsg').textContent = 'That didn\u2019t go through. Check your connection and try again.'; $('send').disabled = false; });
});

// ---- brand picker ----
var pkFilterTimer = null;
var pk = null, pkDlg = $('pick');
function showDlg(d) { try { d.showModal(); } catch (err) { d.setAttribute('open', ''); } }
function openPicker(o) {
  pk = o; pk.q = pk.q || 1; pk.filter = ''; pk.results = pk.results || null;
  $('pkMsg').textContent = '';
  pkRender(); showDlg(pkDlg);
  if (pk.pref === 'mine') pkLoad();
}
function pkVar() { return pk.vars && pk.v >= 0 ? pk.vars[pk.v] : null; }
function pkTerm() { var v = pkVar(); return v ? v.t : (pk.term || pk.name.toLowerCase()); }
function pkMust() { var v = pkVar(); return v ? v.m : (pk.must || mustWords(pk.name)); }
function pkLoad() {
  pk.loading = true; pkRender();
  var me = pk;
  searchFor(pkTerm(), pk.mine && pk.mine.id || '', function (p) { if (pk !== me) return; pk.results = p || []; pk.loading = false; pkRender(); });
}
function cheapest(p) {
  var b = 0; state.stores.forEach(function (s) { var v = p.at && p.at[s.k]; if (v > 0 && (!b || v < b)) b = v; }); return b;
}
function pkRender() {
  $('pick-h').textContent = pk.title || cap(pk.name);
  var h = '';
  if (pk.vars) h += '<p class="pkl">What kind?</p><div class="chips">' + pk.vars.map(function (v, i) { return '<button type="button" class="chip" data-pv="' + i + '" aria-pressed="' + (i === pk.v) + '">' + esc(v.l) + '</button>'; }).join('') + '</div>';
  h += '<p class="pkl">Which brand?</p><div class="opts">' + [['any', 'Any brand', 'The cheapest one at your stores'], ['store', 'Store brand', 'The store\u2019s own label, usually the best deal'], ['mine', 'My brand', 'The exact one you always buy']].map(function (o) {
    return '<button type="button" class="opt" data-pp="' + o[0] + '" aria-pressed="' + (pk.pref === o[0]) + '"><b>' + o[1] + '</b><small>' + o[2] + '</small></button>';
  }).join('') + '</div>';
  if (pk.pref === 'mine') {
    if (pk.mine) h += '<p class="pkl">Your pick</p><div class="prod" aria-pressed="true">' + (pk.mine.img ? '<img src="' + esc(pk.mine.img) + '" alt="">' : '<span class="ph"></span>') + '<span><b>' + esc(clean(pk.mine.b) || 'Your item') + '</b><small>' + esc(clean(pk.mine.d) + (pk.mine.s ? ', ' + pk.mine.s : '')) + '</small></span><em></em></div>';
    h += '<p class="pkl">' + (pk.mine ? 'Or choose another' : 'Find yours') + '</p><input id="pkFilter" class="pfilter" placeholder="Type a brand, like Fairlife" value="' + esc(pk.filter) + '" autocomplete="off" aria-label="Filter by brand"><div id="pkList" class="plist">' + pkList() + '</div>';
    h += '<button type="button" class="linkbtn" data-scanpk="1">Scan its barcode instead</button>';
  }
  $('pkBody').innerHTML = h;
}
function pkList() {
  if (!CFG.api && !DEMO) return '<p class="status">Brand search opens soon.</p>';
  if (pk.loading || !pk.results) return '<p class="status">Looking at the shelves\u2026</p>';
  var m = matches({ must: pkMust(), mine: null }, pk.results).list, f = pk.filter.toLowerCase();
  if (f) m = m.filter(function (x) { return (x.p.b + ' ' + x.p.d).toLowerCase().indexOf(f) > -1; });
  m.sort(function (a, b) { return clean(a.p.b).localeCompare(clean(b.p.b)) || a.n.q - b.n.q; });
  if (!m.length && pk.filterBusy) return '<p class="status"><span class="spin" aria-hidden="true"></span>Looking for \u201c' + esc(pk.filter) + '\u201d on the shelves\u2026</p>';
  if (!m.length) return '<p class="status">' + (f ? 'No match for “' + esc(pk.filter) + '”. Try fewer letters, or scan its barcode.' : 'Nothing found on the shelves for this. Try a simpler name, or scan its barcode.') + '</p>';
  return m.slice(0, 40).map(function (x) {
    var p = x.p, c = cheapest(p), on = pk.mine && pk.mine.id === p.id;
    return '<button type="button" class="prod" data-prod="' + esc(p.id) + '" aria-pressed="' + !!on + '">' + (p.img ? '<img src="' + esc(p.img) + '" alt="" loading="lazy">' : '<span class="ph"></span>') + '<span><b>' + esc(clean(p.b) || 'Brand') + '</b><small>' + esc(pname(p)) + '</small></span><em>' + (c ? money(c) : '') + '</em></button>';
  }).join('');
}
pkDlg.addEventListener('click', function (e) {
  var t = e.target.closest('button'); if (!t || !pk) return;
  if (t.dataset.pv) { var i = +t.dataset.pv; pk.v = pk.v === i ? -1 : i; pk.mine = null; pk.results = null; if (pk.pref === 'mine') pkLoad(); else pkRender(); }
  else if (t.dataset.pp) { pk.pref = t.dataset.pp; $('pkMsg').textContent = ''; if (pk.pref === 'mine' && !pk.results) pkLoad(); else pkRender(); }
  else if (t.dataset.prod) {
    var p = (pk.results || []).filter(function (x) { return x.id === t.dataset.prod; })[0];
    if (p) { pk.mine = { id: p.id, b: p.b, d: p.d, s: p.s, w: p.w, img: p.img }; $('pkMsg').textContent = ''; pkRender(); }
  }
  else if (t.dataset.scanpk) { scanFor = pk.idx; pkDlg.close(); openScan(); }
});
pkDlg.addEventListener('input', function (e) {
  if (e.target.id !== 'pkFilter') return;
  pk.filter = e.target.value; $('pkList').innerHTML = pkList();
  clearTimeout(pkFilterTimer);
  var f = pk.filter.trim(), me = pk;
  if (f.length < 3) return;
  pkFilterTimer = setTimeout(function () {
    var base = mustWords(pkTerm()).slice(-1)[0] || '', q = (f + ' ' + base).trim().toLowerCase();
    pk.filterBusy = true; $('pkList').innerHTML = pkList();
    searchFor(q, '', function (prods) {
      if (pk !== me) return;
      var have = {}; (pk.results || []).forEach(function (p) { have[p.id] = 1; });
      (prods || []).forEach(function (p) { if (!have[p.id]) { pk.results.push(p); have[p.id] = 1; } });
      pk.filterBusy = false; $('pkList').innerHTML = pkList();
    });
  }, 250);
});
$('pkClose').addEventListener('click', function () { pkDlg.close(); });
pkDlg.addEventListener('close', function () { pk = null; });
$('pkAdd').addEventListener('click', function () {
  if (!pk) return;
  if (pk.pref === 'mine' && !pk.mine) { $('pkMsg').textContent = 'Tap your brand in the list first, or scan its barcode.'; return; }
  var v = pkVar(), c = v ? v.c : (pk.vars ? '' : pk.c), item;
  if (pk.pref === 'any' && c && byId[c]) item = { id: c, q: pk.q };
  else item = { id: 's' + Date.now().toString(36), name: pk.pref === 'mine' && pk.mine ? cap(clean(pk.mine.d)) : v ? cap(v.t) : cap(pk.name), term: pkTerm(), must: pkMust(), pref: pk.pref, mine: pk.pref === 'mine' ? pk.mine : null, q: pk.q, c: c };
  if (pk.idx >= 0 && state.list[pk.idx]) state.list[pk.idx] = item; else state.list.push(item);
  if (pk.idx < 0 && pk.typed && !c && CFG.api) fetch(CFG.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'request', name: pk.typed, zip: state.zip }) }).catch(function () {});
  pkDlg.close(); render();
});
function pickerForRow(i) {
  var l = state.list[i], it = byId[l.id];
  if (it && !l.term) {
    var grp = null, vi = -1;
    Object.keys(VARIANTS).forEach(function (k) { VARIANTS[k].forEach(function (v, j) { if (v.c === it.id) { grp = VARIANTS[k]; vi = j; } }); });
    openPicker({ idx: i, name: it.name, vars: grp, v: vi, pref: 'any', term: it.term, must: [it.key], c: it.id, q: l.q });
  } else {
    openPicker({ idx: i, name: l.name, title: l.name, vars: null, v: -1, pref: l.pref || 'any', term: l.term || String(l.name || '').toLowerCase(), must: l.must || mustWords(l.name), mine: l.mine, c: l.c, q: l.q });
  }
}
function pickerForText(text) {
  var exact = CAT.filter(function (c) { return c.name.toLowerCase() === text.toLowerCase(); })[0];
  if (exact) {
    var grp = null, vi = -1;
    Object.keys(VARIANTS).forEach(function (k) { VARIANTS[k].forEach(function (v, j) { if (v.c === exact.id) { grp = VARIANTS[k]; vi = j; } }); });
    return openPicker({ idx: -1, name: exact.name, vars: grp, v: vi, pref: 'any', term: exact.term, must: [exact.key], c: exact.id, typed: text });
  }
  var vv = variantsFor(text);
  openPicker({ idx: -1, name: text, vars: vv && vv.vars, v: vv ? vv.v : -1, pref: 'any', typed: text });
}

// ---- type-ahead suggestions for the add box ----
// Popular grocery brands, so brand names are suggested instantly while the shopper types.
var BRANDS = ['Fairlife', 'Horizon Organic', 'Organic Valley', 'Lactaid', 'Silk', 'Oatly', 'Califia Farms', 'Almond Breeze', 'Planet Oat', 'Chobani', 'Oikos', 'Fage', 'Siggi’s', 'Yoplait', 'Dannon', 'Activia', 'Stonyfield', 'Tillamook', 'Kerrygold', 'Land O Lakes', 'Daisy', 'Philadelphia', 'Kraft', 'Velveeta', 'Sargento', 'Babybel', 'Eggland’s Best', 'Vital Farms', 'Pete and Gerry’s', 'Kroger', 'Private Selection', 'Simple Truth', 'Great Value', 'Publix', 'Kirkland Signature', 'Member’s Mark', 'Good & Gather', '365 Whole Foods Market', 'Nature’s Own', 'Dave’s Killer Bread', 'Sara Lee', 'Pepperidge Farm', 'Wonder', 'Thomas’', 'Arnold', 'Cheerios', 'General Mills', 'Kellogg’s', 'Post', 'Quaker', 'Nature Valley', 'Kind', 'Clif', 'RXBAR', 'Annie’s', 'Goldfish', 'Ritz', 'Triscuit', 'Wheat Thins', 'Cheez-It', 'Lay’s', 'Doritos', 'Tostitos', 'Pringles', 'Kettle Brand', 'SkinnyPop', 'Oreo', 'Chips Ahoy!', 'Nabisco', 'Keebler', 'Little Debbie', 'Barilla', 'Ronzoni', 'Rao’s', 'Prego', 'Ragu', 'Classico', 'Bertolli', 'Ben’s Original', 'Minute Rice', 'Mahatma', 'Zatarain’s', 'Old El Paso', 'McCormick', 'Lawry’s', 'Goya', 'Mission', 'Ortega', 'Hormel', 'Oscar Mayer', 'Boar’s Head', 'Hillshire Farm', 'Johnsonville', 'Jimmy Dean', 'Bob Evans', 'Tyson', 'Perdue', 'Butterball', 'Jennie-O', 'Smithfield', 'Applegate', 'Bush’s', 'Campbell’s', 'Progresso', 'Swanson', 'Hunt’s', 'Heinz', 'French’s', 'Hellmann’s', 'Duke’s', 'Hidden Valley', 'Ken’s', 'Skippy', 'Jif', 'Smucker’s', 'Nutella', 'Welch’s', 'Folgers', 'Maxwell House', 'Starbucks', 'Dunkin’', 'Café Bustelo', 'Community Coffee', 'Peet’s', 'Green Mountain', 'Lipton', 'Luzianne', 'Celestial Seasonings', 'Coca-Cola', 'Pepsi', 'Sprite', 'Dr Pepper', 'Gatorade', 'Powerade', 'BodyArmor', 'Tropicana', 'Simply', 'Minute Maid', 'Florida’s Natural', 'Capri Sun', 'Mott’s', 'LaCroix', 'Bubly', 'Dasani', 'Aquafina', 'Smartwater', 'Ben & Jerry’s', 'Häagen-Dazs', 'Breyers', 'Blue Bell', 'Talenti', 'Halo Top', 'Eggo', 'DiGiorno', 'Totino’s', 'Stouffer’s', 'Lean Cuisine', 'Healthy Choice', 'Marie Callender’s', 'Birds Eye', 'Green Giant', 'Ore-Ida', 'Pillsbury', 'Betty Crocker', 'Duncan Hines', 'Bisquick', 'King Arthur', 'Gold Medal', 'Domino', 'Crisco', 'Pam', 'Pompeian', 'Charmin', 'Cottonelle', 'Scott', 'Angel Soft', 'Quilted Northern', 'Bounty', 'Brawny', 'Viva', 'Kleenex', 'Puffs', 'Tide', 'Gain', 'Arm & Hammer', 'Downy', 'Dawn', 'Cascade', 'Finish', 'Clorox', 'Lysol', 'Ziploc', 'Glad', 'Hefty', 'Reynolds', 'Huggies', 'Pampers', 'Luvs', 'Gerber', 'Similac', 'Enfamil', 'Purina', 'Blue Buffalo', 'Pedigree', 'Meow Mix', 'Fancy Feast', 'Impossible', 'Beyond Meat', 'MorningStar Farms', 'Kraft Mac & Cheese', 'Hamburger Helper', 'Rice-A-Roni', 'Knorr', 'Idahoan', 'Stove Top', 'Sabra', 'Wholly Guacamole', 'Pace', 'Tostitos Salsa', 'Daisy Sour Cream', 'Cool Whip', 'Jell-O', 'Hershey’s', 'M&M’s', 'Reese’s', 'Snickers', 'Kit Kat', 'Nestlé', 'Ghirardelli', 'Toll House', 'Kodiak', 'Aunt Jemima', 'Pearl Milling Company', 'Mrs. Butterworth’s', 'Log Cabin', 'Bob’s Red Mill', 'Blue Diamond', 'Planters', 'Wonderful Pistachios', 'Sun-Maid', 'Dole', 'Del Monte', 'Chiquita', 'Driscoll’s', 'Earthbound Farm', 'Taylor Farms', 'Fresh Express', 'Bolthouse Farms', 'Cuties', 'Halos'];
var sugItems = [], sugLive = [], sugTimer = null, sugSeq = 0, sugBusy = false, sugPick = -1;
function squash(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
function localSuggestions(q) {
  var nq = squash(q); if (!nq) return [];
  var starts = [], inside = [];
  var add = function (o, label) { var n = squash(label); if (n.indexOf(nq) === 0) starts.push(o); else if (nq.length >= 3 && n.indexOf(nq) > -1) inside.push(o); };
  var words = mustWords(q), have = {}; state.list.forEach(function (l) { have[l.id] = 1; });
  var rx = RX.filter(function (c) {
    if (have[c.id]) return false;
    var n = c.name.toLowerCase(), sq = squash(c.name);
    return (words.length && words.every(function (w) { return n.indexOf(w) > -1; })) || (nq.length >= 3 && sq.indexOf(nq) > -1);
  }).slice(0, 4).map(function (c) { var w = rxWhere(c); return { kind: 'rx', label: c.name, sub: 'From shopper receipts' + (w.length ? ' · ' + w.join(', ') : ''), c: c }; });
  CAT.forEach(function (c) { add({ kind: 'item', label: c.name, sub: 'Common item', c: c }, c.name); });
  Object.keys(VARIANTS).forEach(function (k) { if (!CAT.some(function (c) { return squash(c.name) === squash(k); })) add({ kind: 'text', label: cap(k), sub: 'Pick the kind and brand' }, k); });
  BRANDS.forEach(function (b) { add({ kind: 'brand', label: b, sub: 'Brand · see its products' }, b); });
  return rx.concat(starts.concat(inside).slice(0, 6 - Math.min(rx.length, 3)));
}
function renderSugg() {
  var q = $('item').value.trim(), box = $('sugg');
  if (!q) { box.hidden = true; box.innerHTML = ''; sugItems = []; return; }
  sugItems = localSuggestions(q).concat(sugLive);
  var h = sugItems.map(function (o, i) {
    var pic = o.kind === 'product' ? (o.p.img ? '<img src="' + esc(o.p.img) + '" alt="" loading="lazy">' : '<span class="ph"></span>') : '<span class="ic" aria-hidden="true">' + (o.kind === 'brand' ? '★' : '+') + '</span>';
    return '<li><button type="button" role="option" data-sug="' + i + '" class="sug' + (i === sugPick ? ' on' : '') + '">' + pic + '<span><b>' + esc(o.label) + '</b><small>' + esc(o.sub) + '</small></span>' + (o.price ? '<em>' + money(o.price) + '</em>' : '') + '</button></li>';
  }).join('');
  if (sugBusy) h += '<li class="sugnote"><span class="spin" aria-hidden="true"></span>Looking on the shelves…</li>';
  h += '<li><button type="button" class="sug" data-sug="typed"><span class="ic" aria-hidden="true">+</span><span><b>Add “' + esc(q) + '”</b><small>Choose the kind and brand next</small></span></button></li>';
  box.innerHTML = h; box.hidden = false;
}
function liveSuggest(q) {
  clearTimeout(sugTimer); sugLive = []; sugBusy = false;
  if (q.length < 3 || (!CFG.api && !DEMO)) { renderSugg(); return; }
  var seq = ++sugSeq; sugBusy = true; renderSugg();
  sugTimer = setTimeout(function () {
    searchFor(q.toLowerCase(), '', function (prods) {
      if (seq !== sugSeq) return;
      var words = mustWords(q);
      var hits = (prods || []).filter(function (p) { var d = (p.b + ' ' + p.d).toLowerCase(); return words.every(function (w) { return d.indexOf(w) > -1; }); });
      hits.sort(function (a, b) { return (cheapest(a) || 1e9) - (cheapest(b) || 1e9); });
      sugLive = hits.slice(0, 6).map(function (p) { return { kind: 'product', label: clean(p.b) || 'Product', sub: pname(p), p: p, price: cheapest(p) }; });
      sugBusy = false; renderSugg();
    });
  }, 250);
}
function hideSugg() { $('sugg').hidden = true; sugPick = -1; }
function useSuggestion(o) {
  hideSugg(); $('item').value = ''; sugLive = [];
  if (o === 'typed') return;
  if (o.kind === 'rx') { state.list.push({ id: o.c.id, q: 1 }); render(); return; }
  if (o.kind === 'item') return pickerForText(o.c.name);
  if (o.kind === 'text') return pickerForText(o.label);
  if (o.kind === 'brand') return openPicker({ idx: -1, name: o.label, title: o.label, vars: null, v: -1, pref: 'mine', term: o.label.toLowerCase().replace(/[’']/g, ''), must: [], typed: o.label });
  var p = o.p, term = termFrom(p.d, p.b);
  openPicker({ idx: -1, name: term, title: cap(clean(p.d)), vars: null, v: -1, pref: 'mine', term: term, must: mustWords(term).slice(-1), mine: { id: p.id, b: p.b, d: p.d, s: p.s, w: p.w, img: p.img }, fromScan: true });
}
$('item').addEventListener('input', function () { sugPick = -1; liveSuggest(this.value.trim()); });
$('item').addEventListener('focus', function () { if (this.value.trim()) renderSugg(); });
$('item').addEventListener('keydown', function (e) {
  if ($('sugg').hidden || !sugItems.length) return;
  if (e.key === 'ArrowDown') { sugPick = Math.min(sugItems.length - 1, sugPick + 1); renderSugg(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { sugPick = Math.max(-1, sugPick - 1); renderSugg(); e.preventDefault(); }
  else if (e.key === 'Escape') hideSugg();
  else if (e.key === 'Enter' && sugPick > -1) { e.preventDefault(); useSuggestion(sugItems[sugPick]); }
});
$('sugg').addEventListener('mousedown', function (e) { e.preventDefault(); }); // keep focus while tapping
$('sugg').addEventListener('click', function (e) {
  var b = e.target.closest('[data-sug]'); if (!b) return;
  if (b.dataset.sug === 'typed') { var v = $('item').value.trim(); hideSugg(); $('item').value = ''; if (v) pickerForText(v); return; }
  useSuggestion(sugItems[+b.dataset.sug]);
});
document.addEventListener('click', function (e) {
  if (!e.target.closest('#add')) hideSugg();
  var a = e.target.closest('a[href="#listCard"], a[href="#storesCard"]');
  if (a) { e.preventDefault(); var to = document.querySelector(a.getAttribute('href')); if (to) to.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
});

// ---- barcode scanner ----
var scanDlg = $('scan'), qr = null, scanFor = -1, scanBusy = false;
function loadQr() {
  if (window.Html5Qrcode) return Promise.resolve();
  return new Promise(function (ok, no) {
    var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js';
    s.onload = function () { if (!window.Html5Qrcode && window.__Html5QrcodeLibrary__) { window.Html5Qrcode = __Html5QrcodeLibrary__.Html5Qrcode; window.Html5QrcodeSupportedFormats = __Html5QrcodeLibrary__.Html5QrcodeSupportedFormats; } ok(); };
    s.onerror = no; document.head.appendChild(s);
  });
}
function qrOpts() {
  var F = window.Html5QrcodeSupportedFormats, o = { verbose: false, experimentalFeatures: { useBarCodeDetectorIfSupported: true } };
  if (F) o.formatsToSupport = [F.UPC_A, F.UPC_E, F.EAN_13, F.EAN_8];
  return o;
}
function scanMsg(t) { $('scanMsg').textContent = t; }
function openScan() {
  scanBusy = false; scanMsg('Starting the camera\u2026'); showDlg(scanDlg);
  loadQr().then(function () {
    if (!scanDlg.open) return;
    qr = new Html5Qrcode('reader', qrOpts());
    return qr.start({ facingMode: 'environment' }, { fps: 10, qrbox: function (w, h) { return { width: Math.floor(Math.min(300, w * 0.85)), height: Math.floor(Math.min(150, h * 0.6)) }; } }, onCode, function () {})
      .then(function () { scanMsg('Line the barcode up inside the box and hold still.'); })
      .catch(function () { qr = null; scanMsg('The camera is off or blocked. Tap “Take a photo instead”.'); });
  }).catch(function () { scanMsg('The scanner didn\u2019t load. Check your connection and try again.'); });
}
function stopCam() {
  var q = qr; qr = null;
  if (q) { try { q.stop().then(function () { q.clear(); }).catch(function () {}); } catch (e) {} }
}
function onCode(text) { if (scanBusy) return; scanBusy = true; stopCam(); lookupCode(String(text || '').replace(/\D/g, '')); }
$('scanPhoto').addEventListener('change', function (e) {
  var f = e.target.files && e.target.files[0]; if (!f) return;
  stopCam(); scanMsg('Reading the photo\u2026');
  loadQr().then(function () { return new Html5Qrcode('reader', qrOpts()).scanFile(f, false); })
    .then(function (code) { e.target.value = ''; onCode(code); })
    .catch(function () { e.target.value = ''; scanMsg('Couldn\u2019t find a barcode in that photo. Try again closer, in good light.'); });
});
function termFrom(name, brand) {
  var s = clean(name).replace(new RegExp('^' + String(brand || '').replace(/[^\w ]/g, '').trim() + '\\s*', 'i'), '');
  return s.replace(/\b\d+(\.\d+)?\s*(fl oz|oz|lb|ct|gal|qt|ml|l|pk)\b/gi, '').replace(/\s+/g, ' ').trim().toLowerCase() || clean(name).toLowerCase();
}
function lookupCode(code) {
  if (code.length < 8) { scanBusy = false; scanMsg('That didn\u2019t read clearly. Try again.'); return; }
  scanMsg('Got it (' + code + '). Looking it up\u2026');
  var idx = scanFor; scanFor = -1;
  var go = function (j) {
    if (j && j.found === 'kroger' && j.products && j.products.length) {
      var p = j.products[0], term = termFrom(p.d, p.b);
      scanDlg.close();
      openPicker({ idx: idx, name: term, title: cap(clean(p.d)), vars: null, v: -1, pref: 'mine', term: term, must: mustWords(term).slice(-1), mine: { id: p.id, b: p.b, d: p.d, s: p.s, w: p.w, img: p.img }, fromScan: true });
    } else if (j && j.found === 'off') {
      var term2 = termFrom(j.name, j.brand);
      scanDlg.close();
      openPicker({ idx: idx, name: term2, title: cap(clean(j.name)), vars: null, v: -1, pref: 'mine', term: term2, must: mustWords(term2).slice(-1), mine: { id: '', b: j.brand || '', d: j.name, s: j.size || '' }, fromScan: true });
    } else {
      scanBusy = false;
      scanMsg(j && j.ok ? 'We don\u2019t know that barcode yet. Close this and type the item\u2019s name instead.' : 'That didn\u2019t go through. Check your connection and try again.');
    }
  };
  if (DEMO) { var dp = demoProducts('sample item')[0]; return go({ ok: true, found: 'kroger', products: [dp] }); }
  if (!CFG.api) { scanMsg('Barcode lookup opens soon.'); return; }
  fetch(CFG.api + '?action=upc&code=' + code + '&stores=' + encodeURIComponent(JSON.stringify(storePayload())))
    .then(function (r) { return r.json(); }).then(go).catch(function () { go(null); });
}
$('scanBtn').addEventListener('click', function () { scanFor = -1; openScan(); });
$('scanClose').addEventListener('click', function () { scanDlg.close(); });
scanDlg.addEventListener('close', stopCam);

// ---- in-store trip plan ----
// Each item goes to its cheapest store unless the shopper moved it (l.at).
// A "small stop" (about a fifth of the list or less) gets an offer to skip it.
function costAt(v, l, o) { return v.cat ? o.unit * v.ref * l.q : o.price * l.q; }
// Savings = the usual shelf price (average regular price at your stores that carry it) minus what you pay.
function savedAt(v, l, o) {
  var qty = v.cat ? v.ref : o.x.n.q, regs = v.of.map(function (x) { return x.regUnit || x.unit; });
  var base = regs.reduce(function (a, b) { return a + b; }, 0) / regs.length * qty * l.q;
  return Math.max(0, base - costAt(v, l, o));
}
function buildTrip(views) {
  var groups = {}, order = [], loose = [], priced = 0;
  views.forEach(function (v, i) {
    var l = state.list[i];
    if (!v.of.length) { loose.push(i); return; }
    priced++;
    var o = (l.at && v.of.filter(function (x) { return x.s.k === l.at; })[0]) || v.of[0];
    if (!groups[o.s.k]) { groups[o.s.k] = { s: o.s, items: [], sum: 0, saved: 0 }; order.push(o.s.k); }
    var sv = savedAt(v, l, o);
    groups[o.s.k].items.push({ i: i, o: o, cost: costAt(v, l, o), saved: sv });
    groups[o.s.k].sum += costAt(v, l, o); groups[o.s.k].saved += sv;
  });
  order.sort(function (a, b) { return groups[b].items.length - groups[a].items.length || groups[b].sum - groups[a].sum; });
  var keep = state.keepStops || {};
  order.forEach(function (k, gi) {
    var g = groups[k];
    if (gi === 0 || order.length < 2 || priced < 3 || keep[k]) return;
    if (g.items.length > Math.max(1, Math.round(priced * 0.2))) return;
    var moves = [], extra = 0;
    g.items.forEach(function (it) {
      var v = views[it.i], l = state.list[it.i], alt = null;
      order.forEach(function (k2) { if (alt || k2 === k) return; var o2 = v.of.filter(function (x) { return x.s.k === k2; })[0]; if (o2) alt = o2; });
      if (alt) { moves.push({ i: it.i, to: alt.s.k }); extra += costAt(v, l, alt) - it.cost; }
    });
    if (moves.length === g.items.length) g.skip = { moves: moves, extra: extra, to: groups[moves[0].to].s.name };
  });
  return { groups: groups, order: order, loose: loose };
}
function renderTrip(views) {
  var t = buildTrip(views), h = '', total = 0, saved = 0;
  if (!t.order.length) { $('trip').innerHTML = '<p class="status">' + (state.stores.length ? 'Your trip shows here once your list has prices.' : 'Pick your stores to plan your trip.') + '</p>'; $('tripSum').textContent = ''; return; }
  t.order.forEach(function (k) {
    var g = t.groups[k]; total += g.sum; saved += g.saved;
    h += '<div class="stop"><div class="stop-h"><b>' + esc(g.s.name) + '</b><span>' + g.items.length + (g.items.length === 1 ? ' item' : ' items') + ' · ' + money(g.sum) + '</span></div>' + (g.saved > 0.005 ? '<p class="saveshere">You save ' + money(g.saved) + ' here</p>' : '');
    if (g.skip) h += '<div class="skip"><p>Only ' + g.items.length + (g.items.length === 1 ? ' item' : ' items') + ' here. Get ' + (g.items.length === 1 ? 'it' : 'them') + ' at ' + esc(g.skip.to) + ' instead ' + (g.skip.extra > 0.005 ? 'for ' + money(g.skip.extra) + ' more' : g.skip.extra < -0.005 ? 'and save ' + money(-g.skip.extra) : 'for the same price') + ', and skip this stop.</p><button type="button" class="btn" data-skip="' + esc(k) + '">Skip this stop</button><button type="button" class="btn alt" data-keep="' + esc(k) + '">Keep it</button></div>';
    h += '<ul class="tl">' + g.items.map(function (it) {
      var l = state.list[it.i], v = views[it.i];
      var opts = '<option value="" selected>Buy at another store\u2026</option>' + v.of.filter(function (o) { return o.s.k !== k; }).map(function (o) { var d = costAt(v, l, o) - it.cost; return '<option value="' + esc(o.s.k) + '">' + esc(o.s.name) + ' ' + money(costAt(v, l, o)) + (d > 0.005 ? ' (' + money(d) + ' more)' : d < -0.005 ? ' (' + money(-d) + ' less)' : ' (same price)') + '</option>'; }).join('');
      return '<li class="' + (l.got ? 'got' : '') + '"><label><input type="checkbox" data-got="' + it.i + '"' + (l.got ? ' checked' : '') + '><span>' + esc(v.name) + (l.q > 1 ? ' × ' + l.q : '') + (it.o.x ? '<small>' + esc(pname(it.o.x.p)) + '</small>' : '<small>' + esc(v.amt) + '</small>') + '</span></label><em>' + money(it.cost) + '</em>' +
        (v.of.length > 1 ? '<select data-at="' + it.i + '" aria-label="Buy ' + esc(v.name) + ' at">' + opts + '</select>' : '') + '</li>';
    }).join('') + '</ul></div>';
  });
  if (t.loose.length) h += '<div class="stop"><div class="stop-h"><b>Anywhere</b><span>no price yet</span></div><ul class="tl">' + t.loose.map(function (i) {
    var l = state.list[i], v = views[i];
    return '<li class="' + (l.got ? 'got' : '') + '"><label><input type="checkbox" data-got="' + i + '"' + (l.got ? ' checked' : '') + '><span>' + esc(v.name) + (l.q > 1 ? ' × ' + l.q : '') + '</span></label></li>';
  }).join('') + '</ul></div>';
  $('trip').innerHTML = h;
  var tips = t.order.filter(function (k) { return t.groups[k].skip; }).map(function (k) {
    var g = t.groups[k], names = g.items.map(function (it) { return views[it.i].name; }).join(', ');
    return '<div class="skip"><p><b>' + esc(g.s.name) + '</b> only has ' + (g.items.length === 1 ? '1 of your items' : g.items.length + ' of your items') + ' (' + esc(names) + '). Get ' + (g.items.length === 1 ? 'it' : 'them') + ' at <b>' + esc(g.skip.to) + '</b> ' +
      (g.skip.extra > 0.005 ? 'for just ' + money(g.skip.extra) + ' more' : g.skip.extra < -0.005 ? 'for ' + money(-g.skip.extra) + ' less' : 'for the same price') + ', and skip a trip.</p><button type="button" class="btn" data-skip="' + esc(k) + '">Skip this stop</button><button type="button" class="btn alt" data-keep="' + esc(k) + '">Keep it</button></div>';
  }).join('');
  $('skipTips').innerHTML = tips;
  $('planLine').innerHTML = t.order.length ? '<b>Your trip:</b> ' + t.order.length + (t.order.length === 1 ? ' stop' : ' stops') + ' (' + t.order.map(function (k) { return esc(t.groups[k].s.name); }).join(', ') + ') · ' + money(total) : '';
  $('tripSum').textContent = t.order.length + (t.order.length === 1 ? ' stop' : ' stops') + ' · about ' + money(total) + (saved > 0.005 ? ' · you save about ' + money(saved) + '.' : '.');
}
function tripText() {
  var views = state.list.map(view), t = buildTrip(views), lines = ['My GrocerySmart list'];
  t.order.forEach(function (k) {
    var g = t.groups[k]; lines.push('', g.s.name + ' (' + money(g.sum) + ')');
    g.items.forEach(function (it) { var l = state.list[it.i]; lines.push((l.got ? '[x] ' : '[ ] ') + views[it.i].name + (l.q > 1 ? ' x' + l.q : '') + ' - ' + money(it.cost)); });
  });
  if (t.loose.length) { lines.push('', 'Anywhere'); t.loose.forEach(function (i) { lines.push('[ ] ' + views[i].name); }); }
  lines.push('', 'Prices from grocerysmartapp.com. Check the shelf price before you buy.');
  return lines.join('\n');
}
document.addEventListener('change', function (e) {
  var t = e.target;
  if (t.dataset && t.dataset.at) { if (t.value) { state.list[+t.dataset.at].at = t.value; render(); } }
  else if (t.dataset && t.dataset.got) { state.list[+t.dataset.got].got = t.checked; save(); t.closest('li').classList.toggle('got', t.checked); }
});
$('tripShare').addEventListener('click', function () {
  var text = tripText();
  if (navigator.share) { navigator.share({ title: 'My GrocerySmart list', text: text }).catch(function () {}); return; }
  (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { $('tripMsg').textContent = 'List copied. Paste it into a text or your notes.'; }).catch(function () { $('tripMsg').textContent = 'Couldn\u2019t copy. Try Print instead.'; });
});
$('tripPrint').addEventListener('click', function () { window.print(); });
$('tripClear').addEventListener('click', function () { state.list.forEach(function (l) { l.got = false; }); render(); });

// ---- savings tracker (kept on this phone) ----
var savedLog = [];
try { savedLog = JSON.parse(localStorage.getItem('gs-saved') || '[]'); } catch (e) { savedLog = []; }
function saveHistory() { try { localStorage.setItem('gs-saved', JSON.stringify(savedLog.slice(-500))); } catch (e) {} }
function startOfWeek() { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - d.getDay()); return d; }
function renderSavings() {
  var now = new Date(), wk = startOfWeek(), mo = new Date(now.getFullYear(), now.getMonth(), 1), yr = new Date(now.getFullYear(), 0, 1);
  var w = 0, m = 0, y = 0, trips = 0, byStore = {};
  savedLog.forEach(function (h) {
    var d = new Date(h.t); if (d < yr) return;
    y += h.saved; trips++; if (d >= mo) m += h.saved; if (d >= wk) w += h.saved;
    Object.keys(h.stores || {}).forEach(function (n) { byStore[n] = (byStore[n] || 0) + h.stores[n]; });
  });
  $('svWeek').textContent = money(w); $('svMonth').textContent = money(m); $('svYear').textContent = money(y);
  var names = Object.keys(byStore).sort(function (a, b) { return byStore[b] - byStore[a]; });
  $('svByH').hidden = !names.length;
  $('svStores').innerHTML = names.length ? names.map(function (n) { return '<li>' + esc(n) + ' <b>' + money(byStore[n]) + '</b></li>'; }).join('') : '';
  $('svNote').textContent = trips ? trips + (trips === 1 ? ' trip' : ' trips') + ' logged this year.' : 'Tap “Done shopping” after a trip to start counting.';
}
$('tripDone').addEventListener('click', function () {
  var views = state.list.map(view), t = buildTrip(views), anyGot = state.list.some(function (l) { return l.got; });
  var entry = { t: new Date().toISOString(), saved: 0, spent: 0, stores: {} };
  t.order.forEach(function (k) {
    var g = t.groups[k];
    g.items.forEach(function (it) {
      if (anyGot && !state.list[it.i].got) return;
      entry.saved += it.saved; entry.spent += it.cost;
      entry.stores[g.s.name] = (entry.stores[g.s.name] || 0) + it.saved;
    });
  });
  if (!entry.spent) { $('tripMsg').textContent = 'Nothing with a price to log yet.'; return; }
  entry.saved = Math.round(entry.saved * 100) / 100; entry.spent = Math.round(entry.spent * 100) / 100;
  Object.keys(entry.stores).forEach(function (n) { entry.stores[n] = Math.round(entry.stores[n] * 100) / 100; });
  savedLog.push(entry); saveHistory();
  state.list.forEach(function (l) { l.got = false; });
  render(); renderSavings();
  $('tripMsg').innerHTML = 'Logged. You saved about ' + money(entry.saved) + ' on this trip. <button type="button" class="linkbtn" id="undoLog">Undo</button>';
  $('undoLog').addEventListener('click', function () { savedLog.pop(); saveHistory(); renderSavings(); $('tripMsg').textContent = 'Removed that trip.'; });
});
renderSavings();

// ---- saver points ----
var BADGES = [['First photo', function (m) { return m.photos >= 1; }], ['Flyer finder', function (m) { return m.flyers >= 1; }], ['Store pioneer', function (m) { return m.pioneer >= 1; }], ['Regular', function (m) { return m.photos >= 5; }], ['Super saver', function (m) { return m.photos >= 25; }], ['Price champ', function (m) { return m.prices >= 200; }]];
function showMe(m) {
  m = m || { points: 0, pending: 0, photos: 0, flyers: 0, pioneer: 0, prices: 0 };
  $('myPts').textContent = String(m.points || 0);
  $('myPending').textContent = m.pending ? m.pending + (m.pending === 1 ? ' photo' : ' photos') + ' waiting to be added' : (m.prices ? m.prices + ' prices added by you' : 'points');
  $('badges').innerHTML = BADGES.map(function (b) { return '<span class="badge' + (b[1](m) ? ' on' : '') + '">' + esc(b[0]) + '</span>'; }).join('');
  if (m.nickname && !$('nick').value) $('nick').value = m.nickname;
}
function loadMe() {
  showMe(null);
  if (!CFG.api) { $('leaders').innerHTML = '<li class="sub">Opens soon.</li>'; return; }
  fetch(CFG.api + '?action=me&id=' + encodeURIComponent(myId)).then(function (r) { return r.json(); }).then(function (j) { if (j && j.ok) showMe(j); }).catch(function () {});
  fetch(CFG.api + '?action=leaders').then(function (r) { return r.json(); }).then(function (j) {
    var l = (j && j.leaders) || [];
    $('leaders').innerHTML = l.length ? l.map(function (x) { return '<li>' + esc(x.n) + ' <b>' + (+x.p || 0) + '</b></li>'; }).join('') : '<li class="sub" style="list-style:none;margin-left:-22px">Be the first on the board: snap a flyer.</li>';
  }).catch(function () {});
}
$('nickForm').addEventListener('submit', function (e) {
  e.preventDefault(); if (!CFG.api) return;
  var btn = e.target.querySelector('button'); btn.textContent = 'Saving\u2026';
  fetch(CFG.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'profile', id: myId, nickname: $('nick').value.trim(), email: $('email').value.trim() }) })
    .then(function () { btn.textContent = 'Saved'; setTimeout(function () { btn.textContent = 'Save'; }, 2000); loadMe(); })
    .catch(function () { btn.textContent = 'Save'; });
});

// ---- start ----
state.list.forEach(function (l) { // older lists: typed items become live shelf searches
  if (!byId[l.id] && !l.term && l.name) { l.term = l.name.toLowerCase(); l.must = mustWords(l.name); l.pref = 'any'; }
});
if (state.zip) $('zip').value = state.zip;
if (DEMO && !state.here) { state.zip = '30024'; $('zip').value = '30024'; }
render();
loadMe();
if (state.stores.length) loadPrices(); // show saved stores' prices right away
if (state.here) findStores(); else if (state.zip) findByZip(state.zip);
else setNote('Enter your ZIP code to find grocery stores near you.' + (DEMO ? ' Preview mode: prices are samples, not real.' : ''));
})();
