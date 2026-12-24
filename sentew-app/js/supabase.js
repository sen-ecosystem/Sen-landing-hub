// ============================================
// SEN TEW — FONDATION COMPLÈTE
// connexion + données + panier + favoris + follows
// + SEN TEW Ads + calculateur de livraison
// ============================================

var SUPA_URL = 'https://tjqkruhwmjzgfvtouqza.supabase.co';
var SUPA_KEY = 'sb_publishable_XCdjFFvg7Wys68uFf4Bs5A_5XHpDz9j';

// --- Lecture base de données ---
function supa(table, query) {
  return fetch(SUPA_URL + '/rest/v1/' + table + '?' + (query || ''), {
    headers: { 'apikey': SUPA_KEY, 'Authorization': 'Bearer ' + SUPA_KEY }
  }).then(function (r) { return r.json(); })
    .catch(function () { return []; });
}

// --- Écriture base de données ---
function supaWrite(table, method, body, query) {
  return fetch(SUPA_URL + '/rest/v1/' + table + (query ? '?' + query : ''), {
    method: method,
    headers: {
      'apikey': SUPA_KEY, 'Authorization': 'Bearer ' + SUPA_KEY,
      'Content-Type': 'application/json', 'Prefer': 'return=representation'
    },
    body: body ? JSON.stringify(body) : undefined
  }).then(function (r) { return r.json().catch(function () { return {}; }); });
}

// --- Jeton de session (cree par les RPC de connexion) ---
function currentSessionToken() {
  var u = getCurrentUser();
  return (u && u.session_token) ? u.session_token : '';
}
// RPC publiques qui ne prennent pas de p_token
var PUBLIC_RPCS = {
  user_login: 1, user_login_phone: 1, sentew_staff_login: 1, sentew_register_client: 1,
  sentew_register_vendor: 1, sentew_register_driver: 1, sentew_google_auth: 1,
  sentew_add_kyc_document: 1, sentew_reviews_public: 1, sentew_driver_public: 1,
  sentew_admin_login_session: 1, sentew_banners_public: 1, sentew_ad_track: 1,
  sentew_banner_impression: 1, sentew_banner_click: 1,
  sentew_boost_impression: 1, sentew_boost_click: 1,
  sentew_server_time: 1, sentew_campaigns_public: 1, sentew_flash_public: 1,
  sentew_flash_slots_public: 1, sentew_events_public: 1, sentew_categories_public: 1,
  sentew_pay_config_public: 1, sentew_pay_ipn: 1, sentew_live_config_public: 1,
  sentew_live_list: 1, sentew_live_join: 1, sentew_ai_status: 1, sentew_ai_ask: 1,
  sentew_ai_vision: 1, sentew_ai_image: 1
};
// --- Appel RPC (ajoute automatiquement le jeton de session) ---
function supaRpc(fn, args) {
  var payload = {};
  if (args) Object.keys(args).forEach(function (k) { payload[k] = args[k]; });
  if (!PUBLIC_RPCS[fn] && payload.p_token === undefined) {
    var t = currentSessionToken();
    if (t) payload.p_token = t;
  }
  return fetch(SUPA_URL + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: { 'apikey': SUPA_KEY, 'Authorization': 'Bearer ' + SUPA_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).then(function (r) { return r.json().catch(function () { return null; }); })
    .catch(function () { return null; });
}
function sentewLogout() {
  var t = currentSessionToken();
  if (t) supaRpc('sentew_logout', { p_token: t });
  try { sessionStorage.removeItem('sentew_user'); localStorage.removeItem('sentew_user'); } catch (e) {}
}
function loadNotifBadge(id) {
  var t = currentSessionToken();
  if (!t) return;
  supaRpc('sentew_unread_count', { p_token: t }).then(function (n) {
    n = (typeof n === 'number') ? n : 0;
    var d = document.getElementById(id || 'notifDot');
    if (d && n > 0) { d.textContent = n > 9 ? '9+' : String(n); d.style.display = 'block'; }
  });
}

// --- Utilisateur connecté ---
function getCurrentUser() {
  try {
    var raw = sessionStorage.getItem('sentew_user') || localStorage.getItem('sentew_user');
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
function currentUserId() {
  var u = getCurrentUser();
  return (u && u.id) ? u.id : null;
}

// --- Vendeurs ---
// Colonnes publiques d'une boutique (les autres restent privées : email, téléphone, solde, statut)
var VENDOR_COLS = 'id,slug,shop_name,logo_url,category,city,country,rating,followers,is_verified,plan,created_at';
function getVendors() {
  return supa('vendors', 'select=' + VENDOR_COLS + '&is_verified=eq.true&order=rating.desc');
}
function getVendorBySlug(slug) {
  return supa('vendors', 'select=' + VENDOR_COLS + '&slug=eq.' + encodeURIComponent(slug))
    .then(function (rows) { return rows && rows[0] ? rows[0] : null; });
}
function getVendorById(id) {
  return supa('vendors', 'select=' + VENDOR_COLS + '&id=eq.' + encodeURIComponent(id))
    .then(function (rows) { return rows && rows[0] ? rows[0] : null; });
}
// Complète les produits avec les colonnes publiques du vendeur (slug, nom, logo) si la jointure a échoué
function attachVendors(rows) {
  if (!Array.isArray(rows) || !rows.length) return Promise.resolve(Array.isArray(rows) ? rows : []);
  var need = rows.some(function (p) { return p && p.vendor_id && !p.vendors; });
  if (!need) return Promise.resolve(rows);
  return supa('vendors', 'select=' + VENDOR_COLS + '&limit=500').then(function (vendors) {
    if (!Array.isArray(vendors)) return rows;
    var byId = {};
    vendors.forEach(function (v) { byId[v.id] = v; });
    rows.forEach(function (p) {
      if (p && p.vendor_id && !p.vendors && byId[p.vendor_id]) {
        var v = byId[p.vendor_id];
        p.vendors = { id: v.id, shop_name: v.shop_name, slug: v.slug, logo_url: v.logo_url, plan: v.plan, rating: v.rating, followers: v.followers };
      }
    });
    return rows;
  });
}

// --- Produits ---
function getProducts(vendorId) {
  var filtre = 'is_active=eq.true&order=is_sponsored.desc,created_at.desc';
  if (vendorId) filtre += '&vendor_id=eq.' + vendorId;
  var avecBoutique = 'select=*,vendors(shop_name,slug,logo_url,plan)&' + filtre;
  var sansBoutique = 'select=*&' + filtre;
  // Si la jointure vendeur est refusee par la base, la liste s'affiche quand meme.
  return supa('products', avecBoutique).then(function (rows) {
    if (Array.isArray(rows) && rows.length) return rows;
    return supa('products', sansBoutique).then(function (r2) {
      return attachVendors(Array.isArray(r2) ? r2 : []);
    });
  });
}
function getProductsSorted(vendorId) { return getProducts(vendorId); }
function getProduct(pidOrLegacy) {
  var col = /-/.test(pidOrLegacy) ? 'id' : 'legacy_id';
  var filt = col + '=eq.' + encodeURIComponent(pidOrLegacy);
  var avecBoutique = 'select=*,vendors(shop_name,slug,logo_url,rating,followers)&' + filt;
  var sansBoutique = 'select=*&' + filt;
  // Si la jointure vendeur est refusee par la base, la fiche produit s'ouvre quand meme.
  return supa('products', avecBoutique).then(function (rows) {
    if (rows && rows[0]) return rows[0];
    return supa('products', sansBoutique).then(function (r2) {
      if (!(r2 && r2[0])) return null;
      return attachVendors([r2[0]]).then(function (rows3) { return rows3[0] || null; });
    });
  });
}

// --- Liens standardisés ---
function lienProduit(p) { return 'produit.html?pid=' + p.id; }
function lienBoutique(v) { return 'boutique.html?slug=' + (v.slug || v); }
function fmtPrix(n) { return Number(n || 0).toLocaleString('fr-FR'); }

// ============================================
// VENTES FLASH (prix flash reel, date de fin, stock flash)
// ============================================
// Heure serveur (RPC sentew_server_time) : decalage applique aux comptes a rebours.
var SERVER_TIME_OFFSET = null;
function fetchServerTime() {
  if (typeof supaRpc !== 'function') return Promise.resolve(null);
  return supaRpc('sentew_server_time', {}).then(function (r) {
    if (r && r.epoch_ms !== undefined && r.epoch_ms !== null) {
      SERVER_TIME_OFFSET = Number(r.epoch_ms) - Date.now();
    }
    return r || null;
  }).catch(function () { return null; });
}
function serverNow() {
  return Date.now() + (SERVER_TIME_OFFSET === null ? 0 : SERVER_TIME_OFFSET);
}
function flashActive(p, nowMs) {
  if (!p) return false;
  var fp = Number(p.flash_price || 0), pp = Number(p.price || 0);
  if (!(fp > 0) || !(pp > 0) || fp >= pp) return false;
  var s = p.flash_start ? new Date(p.flash_start).getTime() : 0;
  var e = p.flash_end ? new Date(p.flash_end).getTime() : 0;
  var t = (typeof nowMs === 'number') ? nowMs : serverNow();
  if (!e || t >= e) return false;
  if (s && t < s) return false;
  if (p.flash_stock !== null && p.flash_stock !== undefined && Number(p.flash_stock) <= 0) return false;
  return true;
}
function unitPrice(p) {
  return flashActive(p) ? Number(p.flash_price) : Number(p.price || 0);
}
function flashRemainingMs(p) {
  if (!p || !p.flash_end) return 0;
  var e = new Date(p.flash_end).getTime();
  return isNaN(e) ? 0 : Math.max(0, e - serverNow());
}
function fmtCountdown(ms) {
  if (!(ms > 0)) return '00:00:00';
  var s = Math.floor(ms / 1000);
  var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (sec < 10 ? '0' : '') + sec;
}
// Met a jour tous les compteurs [data-flash-end] presents sur la page
function tickFlashTimers() {
  var now = serverNow();
  var anyActive = false;
  document.querySelectorAll('[data-flash-end]').forEach(function(el) {
    var end = new Date(el.getAttribute('data-flash-end')).getTime();
    var left = isNaN(end) ? 0 : Math.max(0, end - now);
    if (left > 0) anyActive = true;
    var txt = fmtCountdown(left);
    if (el.hasAttribute('data-flash-short')) {
      var s = Math.floor(left / 1000);
      var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
      txt = (h > 0 ? h + 'h ' : '') + (m < 10 ? '0' : '') + m + 'm ' + (sec < 10 ? '0' : '') + sec + 's';
    }
    if (el.textContent !== txt) el.textContent = txt;
    el.classList.toggle('expired', left <= 0);
  });
  return anyActive;
}

// ============================================
// CAMPAGNES D'ACCUEIL ET CATALOGUE CATEGORIES
// ============================================
function getActiveCampaigns() {
  if (typeof supaRpc !== 'function') return Promise.resolve([]);
  return supaRpc('sentew_campaigns_public', {}).then(function (r) {
    return Array.isArray(r) ? r : [];
  }).catch(function () { return []; });
}
function getActiveCampaignFlash() {
  if (typeof supaRpc !== 'function') return Promise.resolve([]);
  return supaRpc('sentew_flash_public', {}).then(function (r) {
    return Array.isArray(r) ? r : [];
  }).catch(function () { return []; });
}
function getFlashSlots() {
  if (typeof supaRpc !== 'function') return Promise.resolve([]);
  return supaRpc('sentew_flash_slots_public', {}).then(function (r) {
    return Array.isArray(r) ? r : [];
  }).catch(function () { return []; });
}
function getPublicEvents() {
  if (typeof supaRpc !== 'function') return Promise.resolve([]);
  return supaRpc('sentew_events_public', {}).then(function (r) {
    return Array.isArray(r) ? r : [];
  }).catch(function () { return []; });
}
function vendorEvents(token) {
  if (typeof supaRpc !== 'function') return Promise.resolve({ ok: false });
  return supaRpc('sentew_vendor_events', { p_token: token }).catch(function () { return { ok: false }; });
}
function vendorEventJoin(token, eventId, message) {
  return supaRpc('sentew_vendor_event_join', { p_token: token, p_event_id: eventId, p_message: message || null });
}
function vendorEventLeave(token, eventId) {
  return supaRpc('sentew_vendor_event_leave', { p_token: token, p_event_id: eventId });
}
function vendorCampaignSave(token, args) {
  var payload = { p_token: token };
  Object.keys(args || {}).forEach(function (k) { payload[k] = args[k]; });
  return supaRpc('sentew_vendor_campaign_save', payload);
}
function vendorCampaignDelete(token, id) {
  return supaRpc('sentew_vendor_campaign_delete', { p_token: token, p_id: id });
}
function getCategoriesTaxonomy() {
  if (typeof supaRpc !== 'function') return Promise.resolve([]);
  return supaRpc('sentew_categories_public', {}).then(function (r) {
    return Array.isArray(r) ? r : [];
  }).catch(function () { return []; });
}
// Export .ics local (aucun service externe) pour les evenements du calendrier SEN TEW
function sentewIcsDate(d) {
  var x = new Date(d);
  if (isNaN(x.getTime())) return '';
  return x.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}
function sentewIcsEscape(t) {
  return String(t == null ? '' : t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}
function sentewAddToCalendar(ev) {
  if (!ev || !ev.name) return;
  var start = sentewIcsDate(ev.starts_at);
  var endMs = new Date(ev.ends_at).getTime();
  var end = sentewIcsDate(new Date((isNaN(endMs) ? Date.now() : endMs) + 1000));
  var slug = ev.slug || ('evenement-' + (ev.id || Date.now()));
  var lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SEN TEW//Evenements//FR',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:' + slug + '@sentew.local',
    'DTSTAMP:' + sentewIcsDate(new Date()),
    'DTSTART:' + start,
    'DTEND:' + end,
    'SUMMARY:' + sentewIcsEscape(ev.name),
    'DESCRIPTION:' + sentewIcsEscape(ev.description || 'Événement SEN TEW'),
    'END:VEVENT',
    'END:VCALENDAR'
  ];
  var blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = slug + '.ics';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { try { a.remove(); URL.revokeObjectURL(url); } catch (e) {} }, 1500);
}
function catSlugAlias(k) {
  var x = String(k || '').toLowerCase();
  if (x === 'tech') return 'electronique';
  if (x === 'alimentaire') return 'alimentation';
  if (x === 'auto') return 'auto-moto';
  if (x === 'bebe-et-maman') return 'bebe';
  return x;
}

// ============================================
// SEN TEW ADS — bannières publiques et compteurs
// ============================================
function getActiveBanners(limit) {
  if (typeof supaRpc !== 'function') return Promise.resolve([]);
  return supaRpc('sentew_banners_public', { p_limit: limit || 6 }).then(function(res) {
    return Array.isArray(res) ? res : [];
  }).catch(function() { return []; });
}
// Suivi d'impression / clic (envoye meme si la page navigue juste apres)
var AD_TRACKED = {};
function trackAd(kind, id, event) {
  if (!kind || !id || !event) return;
  var key = kind + ':' + id + ':' + event;
  if (event === 'view') {
    if (AD_TRACKED[key]) return;
    AD_TRACKED[key] = 1;
  }
  try {
    fetch(SUPA_URL + '/rest/v1/rpc/sentew_ad_track', {
      method: 'POST', keepalive: true,
      headers: { 'apikey': SUPA_KEY, 'Authorization': 'Bearer ' + SUPA_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_kind: kind, p_id: id, p_event: event })
    }).catch(function() {});
  } catch (e) {}
}

// ============================================
// PANIER PARTAGÉ
// ============================================
function cartGet() {
  try { return JSON.parse(localStorage.getItem('sentew_cart') || '[]'); }
  catch (e) { return []; }
}
function cartSave(items) {
  localStorage.setItem('sentew_cart', JSON.stringify(items));
  cartBadge();
}
function cartAdd(p, qty) {
  var items = cartGet();
  var found = items.find(function (i) { return i.id === p.id; });
  if (found) found.qty += (qty || 1);
  else {
    var isFlash = flashActive(p);
    items.push({
      id: p.id, name: p.name, price: isFlash ? Number(p.flash_price) : Number(p.price), list_price: Number(p.price),
      flash: isFlash, flash_end: isFlash ? p.flash_end : null,
      img: (p.images && p.images[0]) || '',
      vendor: p.vendors ? p.vendors.shop_name : (p.vendor || ''),
      slug: p.vendors ? p.vendors.slug : (p.slug || ''),
      vendor_id: p.vendor_id || (p.vendors && p.vendors.id) || null,
      free_shipping: p.free_shipping || false,
      qty: qty || 1
    });
  }
  cartSave(items);
  toast('✅ ' + p.name + ' ajouté au panier');
}
function cartRemove(id) {
  cartSave(cartGet().filter(function (i) { return i.id !== id; }));
}
function cartQty(id, delta) {
  var items = cartGet();
  var it = items.find(function (i) { return i.id === id; });
  if (it) { it.qty = Math.max(1, it.qty + delta); cartSave(items); }
}
function cartCount() {
  return cartGet().reduce(function (s, i) { return s + i.qty; }, 0);
}
function cartTotal() {
  return cartGet().reduce(function (s, i) { return s + i.price * i.qty; }, 0);
}
function cartBadge() {
  var n = cartCount();
  document.querySelectorAll('a[href="panier.html"]').forEach(function (a) {
    var b = a.querySelector('.cart-badge');
    if (!b) {
      b = document.createElement('span');
      b.className = 'cart-badge';
      b.style.cssText = 'position:absolute;top:0;right:8px;background:#e63946;color:#fff;font-size:9px;font-weight:800;min-width:16px;height:16px;border-radius:8px;display:flex;align-items:center;justify-content:center;padding:0 4px';
      a.style.position = 'relative';
      a.appendChild(b);
    }
    b.textContent = n;
    b.style.display = n > 0 ? 'flex' : 'none';
  });
}

// ============================================
// FAVORIS PARTAGÉS
// ============================================
function favGet() {
  try { return JSON.parse(localStorage.getItem('sentew_favs') || '[]'); }
  catch (e) { return []; }
}
function favHas(id) { return favGet().some(function (f) { return f.id === id; }); }
function favToggle(p) {
  var favs = favGet();
  var i = favs.findIndex(function (f) { return f.id === p.id; });
  if (i >= 0) { favs.splice(i, 1); toast('💔 Retiré des favoris'); }
  else {
    favs.push({
      id: p.id, name: p.name, price: p.price, old_price: p.old_price || null,
      img: (p.images && p.images[0]) || '', rating: p.rating || 0,
      review_count: p.review_count || 0, sold_count: p.sold_count || 0,
      vendor: p.vendors ? p.vendors.shop_name : (p.vendor || ''),
      slug: p.vendors ? p.vendors.slug : ''
    });
    toast('❤️ Ajouté aux favoris');
  }
  localStorage.setItem('sentew_favs', JSON.stringify(favs));
  return i < 0;
}

// ============================================
// BOUTIQUES SUIVIES
// ============================================
function followGet() {
  try { return JSON.parse(localStorage.getItem('sentew_follows') || '[]'); }
  catch (e) { return []; }
}
function followHas(slug) { return followGet().indexOf(slug) >= 0; }
function followToggle(vendor) {
  var f = followGet();
  var i = f.indexOf(vendor.slug);
  if (i >= 0) { f.splice(i, 1); toast('Boutique non suivie'); }
  else { f.push(vendor.slug); toast('✓ Tu suis ' + (vendor.shop_name || 'cette boutique')); }
  localStorage.setItem('sentew_follows', JSON.stringify(f));
  return i < 0;
}

// ============================================
// TOAST
// ============================================
function toast(msg) {
  var t = document.createElement('div');
  t.textContent = msg;
  t.style.cssText = 'position:fixed;top:70px;left:50%;transform:translateX(-50%);background:#0a1f17;color:#fff;padding:11px 20px;border-radius:24px;font-size:13px;font-weight:700;z-index:9999;box-shadow:0 4px 14px rgba(0,0,0,.3);max-width:90%;text-align:center';
  document.body.appendChild(t);
  setTimeout(function () { t.remove(); }, 2200);
}

// ============================================
// LIVRAISON SEN TEW
// ============================================
var SHIP = {
  free_threshold: 20000,
  dakar_fee: 1500, suburb_fee: 2000,
  regions_fee_min: 2500, regions_fee_max: 5000,
  cash_fee: 1500,
  free_zones: ['Dakar','Plateau','Almadies','Ouakam','Mermoz','Sacré-Cœur','Yoff','Ngor','HLM','Médina','Grand Dakar','Parcelles Assainies'],
  suburbs: ['Pikine','Guédiawaye','Rufisque','Thiaroye','Keur Massar']
};
function loadShippingRules() {
  return supa('shipping_rules', 'id=eq.1').then(function (r) {
    if (r && r[0] && !r[0].code) {
      SHIP.free_threshold  = r[0].free_threshold;
      SHIP.dakar_fee       = r[0].dakar_fee;
      SHIP.suburb_fee      = r[0].suburb_fee;
      SHIP.regions_fee_min = r[0].regions_fee_min;
      SHIP.regions_fee_max = r[0].regions_fee_max;
      SHIP.cash_fee        = r[0].cash_fee;
      if (r[0].free_zones) SHIP.free_zones = r[0].free_zones;
    }
    return SHIP;
  }).catch(function () { return SHIP; });
}
function calcShipping(cartItems, zone, payMethod) {
  var subtotal = cartItems.reduce(function (s, i) { return s + i.price * i.qty; }, 0);
  var allVendorFree = cartItems.length > 0 && cartItems.every(function (i) { return i.free_shipping; });
  var inDakar  = SHIP.free_zones.indexOf(zone) >= 0;
  var inSuburb = SHIP.suburbs.indexOf(zone) >= 0;
  var baseFee  = inDakar ? SHIP.dakar_fee : inSuburb ? SHIP.suburb_fee : SHIP.regions_fee_min;
  var res = { fee: baseFee, free: false, reason: '', cashFee: 0, progress: null };

  if (allVendorFree) {
    res.free = true; res.fee = 0;
    res.reason = '🚚 Livraison gratuite offerte par le vendeur';
  } else if (inDakar && subtotal >= SHIP.free_threshold) {
    res.free = true; res.fee = 0;
    res.reason = '🎉 Livraison gratuite : commande ≥ ' + fmtPrix(SHIP.free_threshold) + ' F';
  } else if (inDakar && payMethod === 'online') {
    res.free = true; res.fee = 0;
    res.reason = '💳 Livraison gratuite : paiement en ligne';
  } else {
    if (inDakar && subtotal < SHIP.free_threshold) {
      var rest = SHIP.free_threshold - subtotal;
      res.progress = { rest: rest, pct: Math.round(subtotal / SHIP.free_threshold * 100) };
      res.reason = 'Plus que ' + fmtPrix(rest) + ' F pour la livraison gratuite !';
    } else if (!inDakar) {
      res.reason = inSuburb ? 'Livraison banlieue' : 'Livraison régions (2-5 jours)';
    }
  }
  if (payMethod === 'cash') res.cashFee = SHIP.cash_fee;
  return res;
}

// ============================================
// SEN TEW ADS — Boosts produits
// ============================================
function boosterProduit(vendor, product) {
  var t = currentSessionToken();
  if (!t) return Promise.resolve({ ok: false, msg: 'Connecte-toi en tant que vendeur.' });
  return supaRpc('sentew_boost_product', { p_token: t, p_product_id: product.id }).then(function (res) {
    if (!res || typeof res !== 'object') return { ok: false, msg: 'Erreur reseau, reessaie.' };
    return { ok: !!res.ok, msg: res.msg || (res.ok ? 'Boost active !' : 'Boost impossible.') };
  });
}

// ============================================
// SEN TEW PULSE — Intelligence client
// ============================================

// 1. MÉMOIRE DE NAVIGATION : chaque produit/catégorie vu est mémorisé
function pulseView(p) {
  try {
    var h = JSON.parse(localStorage.getItem('sentew_history') || '[]');
    h = h.filter(function (x) { return x.id !== p.id; });
    h.unshift({
      id: p.id, name: p.name, price: p.price,
      img: (p.images && p.images[0]) || '', category: p.category || '',
      vendor: p.vendors ? p.vendors.shop_name : (p.vendor || ''),
      slug: p.vendors ? p.vendors.slug : (p.slug || ''),
      at: Date.now()
    });
    localStorage.setItem('sentew_history', JSON.stringify(h.slice(0, 20)));
  } catch (e) {}
}
function pulseHistory() {
  try { return JSON.parse(localStorage.getItem('sentew_history') || '[]'); }
  catch (e) { return []; }
}
// "Vu récemment" (pour l'accueil / le panier)
function getRecentlyViewed(excludeId) {
  return pulseHistory().filter(function (h) { return h.id !== excludeId; }).slice(0, 8);
}
// Produits similaires intelligents : même catégorie que ce que le client regarde
function getSmartSuggestions(excludeIds) {
  var hist = pulseHistory();
  var cat = hist.length ? (hist[0].category || '') : '';
  return getProducts().then(function (rows) {
    rows = rows || [];
    if (cat) {
      var same = rows.filter(function (r) { return r.category === cat; });
      if (same.length) rows = same;
    }
    if (excludeIds) rows = rows.filter(function (r) { return excludeIds.indexOf(r.id) === -1; });
    return rows.slice(0, 8);
  });
}

// 2. RELANCE PANIER ABANDONNÉ : rappel intelligent
function pulseCartReminder() {
  var items = cartGet();
  if (!items.length) return;
  var lastToast = parseInt(localStorage.getItem('sentew_cart_toast') || '0');
  var now = Date.now();
  // Rappel max 1 fois toutes les 2 minutes de navigation
  if (now - lastToast < 120000) return;
  setTimeout(function () {
    if (!cartGet().length) return;
    var t = document.createElement('div');
    t.style.cssText = 'position:fixed;bottom:90px;left:14px;right:14px;background:#0a1f17;color:#fff;padding:13px 16px;border-radius:16px;z-index:9990;box-shadow:0 8px 24px rgba(0,0,0,.35);display:flex;align-items:center;gap:10px;font-size:12.5px;cursor:pointer;animation:fadeIn .3s';
    t.innerHTML = '<span style="font-size:20px">🛒</span><span style="flex:1"><b>Tu as ' + cartCount() + ' article(s) qui t\'attendent !</b><br><span style="opacity:.8;font-size:11px">Finalise avant que le stock ne parte — livraison gratuite dès 20 000 F</span></span><b style="color:#4ade80;flex-shrink:0">Voir ›</b>';
    t.onclick = function () { location.href = 'panier.html'; };
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 8000);
    localStorage.setItem('sentew_cart_toast', String(now));
  }, 15000); // 15 s après l'ouverture de la page
}
document.addEventListener('DOMContentLoaded', pulseCartReminder);

// 3. ALERTES PRIX / STOCK : le client s'abonne à un produit
function alertSubscribe(p, type) { // type: 'prix' | 'stock'
  try {
    var a = JSON.parse(localStorage.getItem('sentew_alerts') || '[]');
    if (a.some(function (x) { return x.id === p.id && x.type === type; })) {
      toast('🔔 Alerte déjà active pour cet article');
      return false;
    }
    a.push({ id: p.id, name: p.name, price: p.price, type: type, at: Date.now() });
    localStorage.setItem('sentew_alerts', JSON.stringify(a));
    toast(type === 'prix' ? '🔔 Alerte prix activée ! On te prévient si ça baisse' : '🔔 On te prévient dès le retour en stock');
    return true;
  } catch (e) { return false; }
}
function alertCheck(p) {
  // Compare avec l'alerte enregistrée : baisse de prix ou retour stock
  try {
    var a = JSON.parse(localStorage.getItem('sentew_alerts') || '[]');
    a.forEach(function (al) {
      if (al.id === p.id) {
        if (al.type === 'prix' && p.price < al.price) {
          toast('📉 PRIX EN BAISSE : ' + p.name + ' — ' + fmtPrix(al.price) + ' F → ' + fmtPrix(p.price) + ' F !');
        }
        if (al.type === 'stock' && p.stock > 0) {
          toast('🎉 DE RETOUR EN STOCK : ' + p.name + ' !');
        }
      }
    });
  } catch (e) {}
}

// ============================================
// SEN TEW POINTS — Fidélité client
// ============================================
var LEVELS = {
  teranga: { name: 'Teranga', icon: '🥉', mult: 1.0, next: 500,  perks: 'Points sur chaque achat' },
  jaay:    { name: 'Jaay',    icon: '🥈', mult: 1.5, next: 1500, perks: 'Points ×1,5 + ventes flash 1h avant' },
  xeweul:  { name: 'Xeweul',  icon: '🥇', mult: 2.0, next: null, perks: 'Points ×2 + livraison gratuite Dakar + support prioritaire' }
};
var SPEND_TIERS = [
  { pts: 100,  label: '−500 F',        value: 500 },
  { pts: 250,  label: '−1 500 F',      value: 1500 },
  { pts: 500,  label: '−3 500 F ou livraison gratuite', value: 3500 },
  { pts: 1000, label: '−8 000 F',      value: 8000 }
];

// Solde local + synchronisé en base pour le client connecté si possible
function pointsGet() {
  return parseInt(localStorage.getItem('sentew_points') || '0');
}
function pointsLevel(pts) {
  if (pts >= 1500) return LEVELS.xeweul;
  if (pts >= 500)  return LEVELS.jaay;
  return LEVELS.teranga;
}

// Gagner des points (avec multiplicateur de niveau)
function pointsEarn(basePoints, reason, orderId) {
  var pts = pointsGet();
  var lvl = pointsLevel(pts);
  var gained = Math.round(basePoints * lvl.mult);
  var newTotal = pts + gained;
  localStorage.setItem('sentew_points', String(newTotal));

  // Journal local (pour la page fidélité)
  try {
    var log = JSON.parse(localStorage.getItem('sentew_points_log') || '[]');
    log.unshift({ type: 'gain', points: gained, reason: reason, at: Date.now() });
    localStorage.setItem('sentew_points_log', JSON.stringify(log.slice(0, 50)));
  } catch (e) {}

  // Enregistrement en base pour le client connecté (RPC sécurisé, optionnel)
  var uid = currentUserId();
  if (uid) {
    supaRpc('sentew_add_points', {
      p_user: uid, p_delta: gained, p_type: 'gain', p_reason: reason,
      p_order: (orderId && /^[0-9a-f-]{36}$/i.test(orderId)) ? orderId : null
    });
  }

  // Toast spécial avec montée de niveau
  var newLvl = pointsLevel(newTotal);
  if (newLvl.name !== lvl.name) {
    toast('🏆 NIVEAU SUPÉRIEUR : ' + newLvl.name + ' ! Tes points comptent désormais ×' + newLvl.mult);
  } else {
    toast('+' + gained + ' points SEN TEW ⭐');
  }
  return gained;
}

// Dépenser des points (au panier)
function pointsSpend(pts, label, value) {
  var current = pointsGet();
  if (current < pts) { toast('❌ Pas assez de points (' + fmtPrix(current) + ' disponibles)'); return null; }
  var newTotal = current - pts;
  localStorage.setItem('sentew_points', String(newTotal));
  try {
    var log = JSON.parse(localStorage.getItem('sentew_points_log') || '[]');
    log.unshift({ type: 'spend', points: pts, reason: label, at: Date.now() });
    localStorage.setItem('sentew_points_log', JSON.stringify(log.slice(0, 50)));
  } catch (e) {}
  var uid2 = currentUserId();
  if (uid2) {
    supaRpc('sentew_add_points', { p_user: uid2, p_delta: -pts, p_type: 'spend', p_reason: label, p_order: null });
  }
  return { discount: value, label: label };
}

// Points gagnés par une commande (1 000 F = 10 pts)
function pointsForOrder(total) {
  return Math.floor(total / 1000) * 10;
}

// Historique
function pointsLog() {
  try { return JSON.parse(localStorage.getItem('sentew_points_log') || '[]'); }
  catch (e) { return []; }
}

// Badge panier au chargement
document.addEventListener('DOMContentLoaded', cartBadge);
