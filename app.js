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
try { var s = JSON.parse(localStorage.getItem('gs-v2') || 'null'); if (s && Array.isArray(s.list)) { state = Object.assign(state, s); } } catch (e) {}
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
function setNote(t) { $('topNote').textContent = t; }
function findByZip(zip) {
  setNote('Looking up ' + zip + '…');
  fetch('https://api.zippopotam.us/us/' + encodeURIComponent(zip)).then(function (r) {
    if (!r.ok) throw new Error('zip');
    return r.json();
  }).then(function (j) {
    var p = j.places && j.places[0];
    if (!p) throw new Error('zip');
    state.zip = zip;
    state.here = { lat: +p.latitude, lon: +p.longitude, label: p['place name'] + ', ' + p['state abbreviation'] };
    findStores();
  }).catch(function () { setNote('We couldn’t find that ZIP code. Check it and try again.'); });
}
function findStores() {
  var h = state.here; if (!h) return;
  setNote('Finding grocery stores near ' + h.label + '…');
  $('stores').innerHTML = '<p class="status">Searching the map for stores…</p>';
  var r = 14000;
  var a = '(around:' + r + ',' + h.lat + ',' + h.lon + ');';
  var q = '[out:json][timeout:60];(' +
    'nwr["shop"~"^(supermarket|wholesale|grocery)$"]' + a +
    'nwr["shop"="department_store"]["brand"~"Walmart|Target"]' + a +
    'nwr["brand"="Kroger"]["amenity"!~"."]' + a +
    'nwr["brand"="Publix"]["amenity"!~"."]' + a +
    'nwr["brand"="Aldi"]["amenity"!~"."]' + a +
    'nwr["brand"="ALDI"]["amenity"!~"."]' + a +
    'nwr["brand"="Walmart"]["amenity"!~"."]' + a +
    'nwr["brand"="Costco"]["amenity"!~"."]' + a +
    'nwr["brand"="Harris Teeter"]["amenity"!~"."]' + a +
    'nwr["brand"="Food Lion"]["amenity"!~"."]' + a +
    ');out center tags 120;';
  var ck = 'gs-stores3-' + h.lat.toFixed(2) + ',' + h.lon.toFixed(2), cached = null;
  try { cached = JSON.parse(localStorage.getItem(ck) || 'null'); } catch (e) {}
  var ask = function (url) {
    return fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
      .then(function (res) { if (!res.ok) throw new Error('map'); return res.json(); });
  };
  var first = function (ps) { return new Promise(function (ok, no) { var n = ps.length; ps.forEach(function (p) { p.then(ok, function () { if (--n === 0) no(new Error('map')); }); }); }); };
  var slow = setTimeout(function () { $('stores').innerHTML = '<p class="status">Still searching. The first search in a new area can take up to a minute.</p>'; }, 8000);
  (cached && Date.now() - cached.t < 30 * 864e5 ? Promise.resolve(cached.j) : first([ask('https://overpass-api.de/api/interpreter'), ask('https://overpass.kumi.systems/api/interpreter')]).catch(function () { return new Promise(function (ok) { setTimeout(ok, 4000); }).then(function () { return first([ask('https://overpass-api.de/api/interpreter'), ask('https://overpass.kumi.systems/api/interpreter')]); }); }))
    .then(function (j) {
      clearTimeout(slow);
      try { localStorage.setItem(ck, JSON.stringify({ t: Date.now(), j: j })); } catch (e) {}
      var seen = {};
      state.nearby = (j.elements || []).map(function (e) {
        var t = e.tags || {}, lat = e.lat || (e.center && e.center.lat), lon = e.lon || (e.center && e.center.lon);
        var name = t.brand || t.name; if (!name || lat == null) return null;
        if (/pharmacy|fuel|gas station|liquor/i.test(t.name || '')) return null;
        var addr = [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ') || t['addr:city'] || '';
        return { k: e.type + '/' + e.id, name: t.name || name, chain: chainOf(name + ' ' + (t.name || '')), lat: lat, lon: lon, addr: addr, mi: miles(h.lat, h.lon, lat, lon) };
      }).filter(function (x) {
        if (!x) return false;
        var near = x.chain + '@' + x.lat.toFixed(3) + ',' + x.lon.toFixed(3);
        if (seen[x.k] || seen[near]) return false; seen[x.k] = seen[near] = 1; return true;
      })
        .sort(function (a, b) { return a.mi - b.mi; }).slice(0, 30);
      if (!state.stores.length) {
        var picked = [], chains = {};
        var pick = function (s) { if (picked.length < 3 && !chains[s.chain]) { chains[s.chain] = 1; picked.push(s); } };
        state.nearby.forEach(function (s) { if (s.chain === 'kroger') pick(s); }); // live prices first
        state.nearby.forEach(function (s) { if (s.chain !== 'other') pick(s); }); // then well-known chains
        state.nearby.forEach(pick);
        state.stores = picked;
      }
      setNote(state.nearby.length + ' grocery stores within 10 miles of ' + h.label + '.' + (DEMO ? ' Preview mode: prices are samples, not real.' : ''));
      save(); loadPrices();
    })
    .catch(function () {
      clearTimeout(slow);
      if (state.stores.length) { setNote('Showing your saved stores. The store map is busy, so the nearby list will refresh later.'); loadPrices(); return; }
      setNote('The store map is busy right now. Try again in a minute.');
      $('stores').innerHTML = '<p class="status">Couldn’t load stores. Tap “Find stores” to try again.</p>';
    });
}

// ---- prices ----
function samplePrices() {
  var base = { milk:3.39, milk2:3.39, eggs:3.19, bread:2.69, butter:4.39, cheese:2.49, yogurt:3.29, bananas:.59, apples:1.69, potatoes:.79, onions:1.09, chicken:3.89, beef:5.49, rice:.79, pasta:1.29, cereal:.27, oats:.11, pb:.14, coffee:.38, oj:7.38, beans:.07, tp:.62 };
  var mult = { kroger:1, publix:1.18, aldi:.84, walmart:.92, costco:.8, target:1.05, lidl:.86, other:1.08 };
  state.stores.forEach(function (s, si) {
    var m = mult[s.chain] || 1.04; prices[s.k] = {};
    CAT.forEach(function (c, ci) {
      if ((s.chain === 'aldi' || s.chain === 'lidl') && (c.id === 'cereal' || c.id === 'coffee')) return;
      if (s.chain === 'other' && ci % 4 === 1) return;
      var wobble = 1 + (((ci * 7 + si * 3) % 9) - 4) / 100;
      prices[s.k][c.id] = { p: base[c.id] * m * wobble * c.std, a: c.std, src: 'sample', t: new Date(Date.now() - ((ci + si) % 5) * 864e5).toISOString() };
    });
  });
}
function loadPrices() {
  if (DEMO) { samplePrices(); render(); return; }
  if (!CFG.api || !state.stores.length) { render(); return; }
  var payload = state.stores.map(function (s) { return { k: s.k, c: s.chain, n: s.name, lat: s.lat, lon: s.lon }; });
  fetch(CFG.api + '?action=prices&stores=' + encodeURIComponent(JSON.stringify(payload)))
    .then(function (r) { return r.json(); })
    .then(function (j) { if (j && j.prices) Object.keys(j.prices).forEach(function (k) { prices[k] = j.prices[k]; }); render(); })
    .catch(function () { render(); });
}
function offers(item) {
  var out = [];
  state.stores.forEach(function (s) {
    var e = prices[s.k] && prices[s.k][item.id];
    if (e && e.p > 0 && e.a > 0) out.push({ s: s, unit: e.p / e.a, src: e.src, t: e.t });
  });
  return out.sort(function (a, b) { return a.unit - b.unit; });
}

// ---- render ----
function render() {
  $('catalog').innerHTML = CAT.map(function (c) { return '<option value="' + esc(c.name) + '">'; }).join('');
  $('chips').innerHTML = CAT.filter(function (c) { return !state.list.some(function (l) { return l.id === c.id; }); }).slice(0, 6)
    .map(function (c) { return '<button class="chip" type="button" data-add="' + c.id + '">+ ' + esc(c.name) + '</button>'; }).join('');
  var hasStores = state.stores.length > 0;
  $('rows').innerHTML = state.list.map(function (l, i) {
    var it = byId[l.id] || { id: l.id, name: l.name || 'Item', amt: '', std: 1, unit: '' };
    var of = byId[l.id] ? offers(it) : [], best = of[0];
    var tag = best
      ? '<div class="tag"><span class="st">' + esc(best.s.name) + '</span><span class="pr">' + money(best.unit * it.std * l.q) + '</span><br><span class="un">' + unitTxt(best.unit, it.unit) + ' · ' + esc(ago(best.t)) + '</span></div>'
      : '<div class="tag none"><span class="un">' + (!hasStores ? 'Pick your stores to see prices.' : byId[l.id] ? 'No price at your stores yet. Snap a receipt or this week\u2019s flyer to add it and earn points.' : 'Not in GrocerySmart yet. We’ve noted the request.') + '</span></div>';
    var missing = best ? state.stores.filter(function (s) { return !of.some(function (o) { return o.s.k === s.k; }); }) : [];
    var oth = of.slice(1).map(function (o) { return '<span>' + esc(o.s.name) + ' <b>' + unitTxt(o.unit, it.unit) + '</b></span>'; })
      .concat(missing.map(function (s) { return '<span>' + esc(s.name) + ' no price yet</span>'; })).join('');
    return '<li class="row"><div><h3>' + esc(it.name) + '</h3><span class="amt">' + esc(it.amt) + (l.q > 1 ? ' × ' + l.q : '') + '</span>' +
      '<div class="qty"><button type="button" data-q="' + i + '" data-d="-1" aria-label="Fewer">−</button><span>' + l.q + '</span><button type="button" data-q="' + i + '" data-d="1" aria-label="More">+</button><button type="button" class="rm" data-rm="' + i + '">Remove</button></div></div>' +
      tag + (oth ? '<div class="others">' + oth + '</div>' : '') + '</li>';
  }).join('') || '<li class="sub">Your list is empty. Add an item above.</li>';

  var keys = state.stores.map(function (s) { return s.k; });
  var list = state.nearby.length ? state.nearby.slice() : [];
  state.stores.forEach(function (s) { if (!list.some(function (n) { return n.k === s.k; })) list.unshift(s); });
  $('stores').innerHTML = list.length ? list.map(function (s) {
    var on = keys.indexOf(s.k) > -1, any = prices[s.k] && Object.keys(prices[s.k]).length;
    var srcLine = on ? (any ? SRC[prices[s.k][Object.keys(prices[s.k])[0]].src] || 'Shopper receipts' : (s.chain === 'kroger' && CFG.api ? 'Kroger prices load within a day' : 'No prices yet: snap a flyer for bonus points')) : (s.addr || '');
    return '<button class="store" type="button" data-store="' + esc(s.k) + '" aria-pressed="' + on + '"><span class="dot"></span><span><b>' + esc(s.name) + '</b><small>' + esc(srcLine) + '</small></span><span class="mi">' + (s.mi != null ? s.mi.toFixed(1) + ' mi' : '') + '</span></button>';
  }).join('') : '<p class="status">Enter your ZIP code at the top, or tap “Use my location”.</p>';
  $('pickCount').textContent = state.stores.length + ' of 3 picked.';

  var split = 0, tot = {}, counted = 0;
  state.stores.forEach(function (s) { tot[s.k] = { sum: 0, miss: 0 }; });
  state.list.forEach(function (l) {
    var it = byId[l.id]; if (!it) return;
    var of = offers(it); if (!of.length) return;
    counted++; split += of[0].unit * it.std * l.q;
    state.stores.forEach(function (s) { var o = of.filter(function (x) { return x.s.k === s.k; })[0]; if (o) tot[s.k].sum += o.unit * it.std * l.q; else tot[s.k].miss++; });
  });
  var full = state.stores.filter(function (s) { return !tot[s.k].miss; });
  var bestStore = full.sort(function (a, b) { return tot[a.k].sum - tot[b.k].sum; })[0];
  var saving = bestStore ? tot[bestStore.k].sum - split : 0;
  if (!counted) {
    $('big').textContent = '$0.00';
    $('saveLine').textContent = hasStores ? 'Prices show here as soon as your stores have them.' : 'Pick your stores to compare prices.';
  } else if (bestStore && saving > 0.005) {
    $('big').innerHTML = 'Save <span>' + money(saving) + '</span>';
    $('saveLine').textContent = 'by buying each item where it costs least, compared with the cheapest single store (' + bestStore.name + ').';
  } else {
    $('big').textContent = money(split);
    $('saveLine').textContent = 'Your list at the best prices among your stores.';
  }
  var rowsB = state.stores.map(function (s) { return { n: s.name, v: tot[s.k].sum, m: tot[s.k].miss }; });
  if (counted) rowsB.push({ n: 'Split trip', v: split, m: 0, split: 1 });
  var max = Math.max.apply(null, rowsB.map(function (r) { return r.v; }).concat([1]));
  $('bars').innerHTML = rowsB.map(function (r) {
    return '<div class="bar' + (r.split ? ' split' : '') + '"><span>' + esc(r.n) + '</span><div class="tr"><div class="fl" style="width:' + (r.v / max * 100).toFixed(1) + '%"></div></div>' + (r.m ? '<em>' + r.m + ' missing</em>' : '<b>' + money(r.v) + '</b>') + '</div>';
  }).join('');
  $('rStore').innerHTML = state.stores.map(function (s) { return '<option value="' + esc(s.k) + '">' + esc(s.name) + '</option>'; }).join('') + '<option value="other">Another store</option>';
  save();
}

// ---- events ----
document.addEventListener('click', function (e) {
  var t = e.target.closest('button'); if (!t) return;
  if (t.dataset.add) { state.list.push({ id: t.dataset.add, q: 1 }); render(); }
  else if (t.dataset.q) { var l = state.list[+t.dataset.q]; l.q = Math.max(1, l.q + (+t.dataset.d)); render(); }
  else if (t.dataset.rm) { state.list.splice(+t.dataset.rm, 1); render(); }
  else if (t.dataset.store) {
    var k = t.dataset.store, on = state.stores.some(function (s) { return s.k === k; });
    if (on) state.stores = state.stores.filter(function (s) { return s.k !== k; });
    else {
      var st = state.nearby.filter(function (s) { return s.k === k; })[0]; if (!st) return;
      if (state.stores.length >= 3) state.stores.shift();
      state.stores.push(st);
    }
    save(); loadPrices();
  }
});
$('add').addEventListener('submit', function (e) {
  e.preventDefault();
  var v = $('item').value.trim(); if (!v) return;
  var m = CAT.filter(function (c) { return c.name.toLowerCase() === v.toLowerCase() || c.id === v.toLowerCase(); })[0];
  if (m) state.list.push({ id: m.id, q: 1 });
  else {
    state.list.push({ id: 'x' + Date.now(), name: v, q: 1 });
    if (CFG.api) fetch(CFG.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'request', name: v, zip: state.zip }) }).catch(function () {});
  }
  $('item').value = ''; render();
});
$('locForm').addEventListener('submit', function (e) {
  e.preventDefault();
  var z = $('zip').value.trim();
  if (!/^\d{5}$/.test(z)) { setNote('Enter a 5-digit ZIP code.'); return; }
  state.stores = []; findByZip(z);
});
$('gps').addEventListener('click', function () {
  if (!navigator.geolocation) { setNote('Your browser can’t share location. Enter a ZIP code instead.'); return; }
  setNote('Finding your location…');
  navigator.geolocation.getCurrentPosition(function (p) {
    state.here = { lat: p.coords.latitude, lon: p.coords.longitude, label: 'your location' }; state.zip = ''; state.stores = []; findStores();
  }, function () { setNote('Location is off. Enter a ZIP code instead.'); }, { timeout: 10000 });
});

// ---- receipt photos ----
var dlg = $('dlg'), photo = null;
$('snap').addEventListener('click', function () {
  photo = null; setKind('receipt'); $('dlgMsg').textContent = ''; $('thumb').hidden = true; $('dropText').hidden = false; $('send').disabled = true;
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
      if (j && j.ok) { $('dlgMsg').textContent = 'Thank you! Your points arrive once its prices are added, usually within a day.'; loadMe(); return; }
      var err = j && j.error;
      $('dlgMsg').textContent = err === 'duplicate' ? 'This photo was already sent. Thank you!' : err === 'limit' ? 'You\u2019ve sent 10 photos today. Thank you! Come back tomorrow for more points.' : 'That didn\u2019t go through. Please try again.';
      if (err !== 'duplicate' && err !== 'limit') $('send').disabled = false;
    })
    .catch(function () { $('dlgMsg').textContent = 'That didn\u2019t go through. Check your connection and try again.'; $('send').disabled = false; });
});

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
if (state.zip) $('zip').value = state.zip;
if (DEMO && !state.here) { state.zip = '30024'; $('zip').value = '30024'; }
render();
loadMe();
if (state.stores.length) loadPrices(); // show saved stores' prices right away
if (state.here) findStores(); else if (state.zip) findByZip(state.zip);
else setNote('Enter your ZIP code to find grocery stores near you.' + (DEMO ? ' Preview mode: prices are samples, not real.' : ''));
})();
