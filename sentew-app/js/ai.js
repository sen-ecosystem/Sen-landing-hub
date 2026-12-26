/* SEN TEW — Moteur IA géré côté serveur (js/ai.js)
   Aucune clé n'est stockée dans le navigateur : l'application appelle les RPC
   serveur sentew_ai_* qui gardent la clé côté serveur et appliquent un quota.
   Fonctions conservées pour les pages existantes : stAiHasKey, stAiChat,
   stAiSearch, stAiPhoto, stAiSupport, stLocalFallback, stAiLocalSearch. */
var ST_AI = {
  ready: false,
  configured: false,
  remaining: null,
  daily: null,
  statusLoaded: false,
  _statusPromise: null,
  CTX: '',
  PRICE_STATS: ''
};

/* Ancienne clé locale : supprimée à la première visite (plus jamais stockée ici). */
try { localStorage.removeItem('st_ai_key'); } catch (e) {}

function stAiToken() {
  try {
    if (typeof currentSessionToken === 'function') return currentSessionToken() || null;
    var raw = sessionStorage.getItem('sentew_user') || localStorage.getItem('sentew_user');
    if (raw) { var u = JSON.parse(raw); if (u && u.session_token) return u.session_token; }
  } catch (e) {}
  return null;
}

/* Compatibilité : plus aucune clé sur l'appareil. */
function stAiKey() { return ''; }
function stAiSetKey() { try { localStorage.removeItem('st_ai_key'); } catch (e) {} }

function stAiStatus(force) {
  if (!force && ST_AI.statusLoaded && ST_AI._statusPromise) return ST_AI._statusPromise;
  var p;
  if (typeof supaRpc === 'function') {
    p = supaRpc('sentew_ai_status', { p_token: stAiToken() });
  } else {
    p = Promise.resolve(null);
  }
  ST_AI._statusPromise = Promise.resolve(p).then(function (r) {
    ST_AI.statusLoaded = true;
    ST_AI.configured = !!(r && r.configured);
    ST_AI.remaining = (r && r.remaining_user != null) ? Number(r.remaining_user) : null;
    ST_AI.daily = (r && r.daily_user != null) ? Number(r.daily_user) : null;
    try { document.dispatchEvent(new CustomEvent('stai-status', { detail: r || {} })); } catch (e) {}
    return r || { configured: false, remaining_user: 0 };
  }).catch(function () {
    ST_AI.statusLoaded = true;
    ST_AI.configured = false;
    return { configured: false, remaining_user: 0 };
  });
  return ST_AI._statusPromise;
}
function stAiRefreshStatus() { ST_AI.statusLoaded = false; return stAiStatus(true); }
/* Nom conservé : signifie désormais « le moteur serveur est activé ». */
function stAiHasKey() { return !!ST_AI.configured; }

/* ── HISTORIQUE CONVERSATION (localStorage : seulement le texte du chat) ── */
function stChatLoad() { try { return JSON.parse(localStorage.getItem('st_niofar_history') || '[]'); } catch (e) { return []; } }
function stChatSave(list) {
  try {
    if (list.length > 50) list = list.slice(list.length - 50);
    localStorage.setItem('st_niofar_history', JSON.stringify(list));
  } catch (e) {}
}
function stChatAdd(who, text) { var h = stChatLoad(); h.push({ who: who, text: text, t: Date.now() }); stChatSave(h); }
function stChatClear() { try { localStorage.removeItem('st_niofar_history'); } catch (e) {} }

/* ── Réponses locales officielles (sans moteur IA) ── */
function stLocalFallback(q) {
  q = String(q || '').toLowerCase();
  if (/livraison|livrer|délai|delai/.test(q))
    return '🚚 Livraison : 24-48h à Dakar, 2-5 jours en régions. Livraison gratuite dès 20 000 FCFA ! Tu peux suivre ta commande en temps réel dans « Mes commandes ».';
  if (/paiement|payer|wave|orange|free money|carte/.test(q))
    return '💳 Tu peux payer en ligne (mobile money ou carte) quand l\'option est proposée au panier, ou payer à la livraison (espèces à la réception du colis, +1 500 F de garantie remboursable).';
  if (/retour|rembourse|remboursement|échanger|echanger/.test(q))
    return '🔄 Rétractation : sept (7) jours ouvrables à compter de la réception du Produit, sans motif et sans pénalité (CGV, art. 19.1). Incident apparent : à signaler dans les 7 jours suivant la réception ou la confirmation de livraison (CGV, art. 21). Le vendeur contrôle le Produit retourné sous 48 heures et choisit entre l\'échange et le remboursement (art. 19.7). SEN TEW s\'efforce d\'émettre le remboursement sous 48 heures ouvrées après la décision (objectif opérationnel ; délai légal 15 jours), sans frais et dans les mêmes conditions de paiement que la Commande (art. 19.6).';
  if (/promo|code|réduction|reduction|coupon/.test(q))
    return '🏷️ Regarde la bannière promos en haut de l\'accueil et la page « Bons promo » — les codes actifs y sont affichés !';
  if (/vendeur|vendre|boutique/.test(q))
    return '🏪 Pour vendre sur SEN TEW : va dans « Devenir vendeur », crée ta boutique en 5 minutes, c\'est gratuit !';
  if (/éco|eco|environnement|bio|planète|planete/.test(q))
    return '🌿 Nos produits marqués 🌿 ÉCO sont locaux, artisanaux ou recyclés. Conseil : privilégie le retrait sur place et réutilise les emballages — bon pour ta poche et pour la planète.';
  return null;
}

/* Recherche texte locale dans le catalogue réel (fonctionne toujours) */
async function stAiLocalSearch(q) {
  q = (q || '').toLowerCase().trim(); if (!q) return [];
  var ps = [];
  try {
    if (typeof supa === 'function') { ps = await supa('products', 'select=id,name,price,category,images,vendor_id&is_active=eq.true&limit=80'); }
    if (Array.isArray(ps) && ps.length && typeof attachVendors === 'function') { ps = await attachVendors(ps); }
    if (!Array.isArray(ps)) ps = [];
    var words = q.split(/\s+/).filter(function (w) { return w.length > 1; });
    return ps.map(function (p) {
      var hay = ((p.name || '') + ' ' + (p.category || '') + ' ' + ((p.vendors && p.vendors.shop_name) || '')).toLowerCase();
      var score = 0; words.forEach(function (w) { if (hay.indexOf(w) > -1) score += 2; });
      if (hay.indexOf(q) > -1) score += 5;
      return { p: p, score: score };
    }).filter(function (x) { return x.score > 0; }).sort(function (a, b) { return b.score - a.score; }).map(function (x) { return x.p; });
  } catch (e) {}
  return ps || [];
}

function stAiHonestMessage(r) {
  var code = r && r.code;
  if (code === 'quota') return 'Le quota journalier du moteur IA est atteint. Reviens demain pour continuer.';
  if (code === 'saturation') return 'Le moteur IA est très sollicité en ce moment. Réessaie dans un instant.';
  if (code === 'reseau' || code === 'delai') return 'Le moteur IA ne répond pas pour le moment. Réessaie dans un instant.';
  if (code === 'non_configure') return 'Le moteur IA n\'est pas activé pour le moment.';
  if (r && r.message) return r.message;
  return 'Le moteur IA n\'a pas pu répondre. Réessaie dans un instant.';
}

/* Lecture d'une réponse JSON renvoyée par le moteur (recherche / vision) */
function stAiParseJson(txt) {
  if (!txt) return null;
  try { var m = String(txt).match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : null; } catch (e) { return null; }
}

/* ═══ 1. RECHERCHE INTELLIGENTE ═══ */
async function stAiSearch(userQuery) {
  var words = String(userQuery || '').toLowerCase().split(/\s+/).filter(function (w) { return w.length > 1; });
  var fallback = { keywords: words.length ? words : [String(userQuery || '')].filter(Boolean), category: '', maxPrice: null };
  var st = await stAiStatus();
  if (!st.configured || typeof supaRpc !== 'function') return fallback;
  var r = await supaRpc('sentew_ai_ask', { p_token: stAiToken(), p_kind: 'recherche', p_prompt: String(userQuery || '') });
  if (r && r.ok && r.data && Array.isArray(r.data.keywords) && r.data.keywords.length) {
    return { keywords: r.data.keywords, category: r.data.category || '', maxPrice: r.data.maxPrice || null };
  }
  if (r && r.remaining != null) ST_AI.remaining = r.remaining;
  return fallback;
}

/* ═══ 2. ASSISTANT « Nio Far » (avec mémoire) ═══ */
async function stAiChat(question) {
  stChatAdd('client', question);
  var st = await stAiStatus();
  if (!st.configured) {
    var local = stLocalFallback(question);
    if (!local) {
      var found = await stAiLocalSearch(question);
      if (found && found.length) {
        local = '🛍️ J\'ai trouvé ' + found.length + ' produit(s) dans le catalogue : ' + found.slice(0, 5).map(function (p) { return p.name + ' (' + Number(p.price || 0).toLocaleString('fr-FR') + ' F' + ((p.vendors && p.vendors.shop_name) ? ' — ' + p.vendors.shop_name : '') + ')'; }).join(' · ');
      }
    }
    var rep0 = local ? local : 'Le moteur IA n\'est pas activé pour le moment. Utilise la recherche du catalogue (recherche-ia.html) ou consulte l\'aide (aide.html).';
    stChatAdd('niofar', rep0);
    return rep0;
  }
  var r = await supaRpc('sentew_ai_ask', { p_token: stAiToken(), p_kind: 'assistant', p_prompt: question });
  if (r && r.ok && r.text) {
    if (r.remaining != null) ST_AI.remaining = r.remaining;
    stChatAdd('niofar', r.text);
    return r.text;
  }
  if (r && r.remaining != null) ST_AI.remaining = r.remaining;
  var msg = stAiHonestMessage(r);
  var fb = stLocalFallback(question);
  if (fb && r && r.code === 'non_configure') msg = fb;
  stChatAdd('niofar', msg);
  return msg;
}

/* ═══ 3. SUPPORT CLIENT ═══ */
async function stAiSupport(probleme) {
  var st = await stAiStatus();
  if (!st.configured || typeof supaRpc !== 'function') return 'Le moteur IA n\'est pas activé pour le moment. Consulte l\'aide (aide.html) ou contacte le support.';
  var r = await supaRpc('sentew_ai_ask', { p_token: stAiToken(), p_kind: 'support', p_prompt: probleme });
  if (r && r.ok && r.text) { if (r.remaining != null) ST_AI.remaining = r.remaining; return r.text; }
  return stAiHonestMessage(r);
}

/* ═══ 4. STUDIO VENDEUR (fiche produit + image) ═══ */
async function stAiStudio(prompt) {
  var st = await stAiStatus();
  if (!st.configured || typeof supaRpc !== 'function') return { ok: false, code: 'non_configure', message: stAiHonestMessage({ code: 'non_configure' }) };
  var r = await supaRpc('sentew_ai_ask', { p_token: stAiToken(), p_kind: 'studio', p_prompt: prompt });
  if (r && r.ok && r.text) { if (r.remaining != null) ST_AI.remaining = r.remaining; return { ok: true, text: r.text, remaining: r.remaining }; }
  return { ok: false, code: r && r.code, message: stAiHonestMessage(r), remaining: r && r.remaining };
}
async function stAiImage(prompt) {
  var st = await stAiStatus();
  if (!st.configured || typeof supaRpc !== 'function') return { ok: false, code: 'non_configure', message: stAiHonestMessage({ code: 'non_configure' }) };
  var r = await supaRpc('sentew_ai_image', { p_token: stAiToken(), p_prompt: prompt });
  if (r && r.ok && r.image) { if (r.remaining != null) ST_AI.remaining = r.remaining; return { ok: true, image: r.image, text: r.text || '' }; }
  return { ok: false, code: r && r.code, message: stAiHonestMessage(r) };
}

/* Réduction d'une photo avant envoi (max 640 px, JPEG) */
function stAiDownscale(file, maxSide, quality) {
  return new Promise(function (resolve, reject) {
    try {
      var rd = new FileReader();
      rd.onload = function () {
        var im = new Image();
        im.onload = function () {
          var w = im.width, h = im.height;
          var s = Math.min(1, (maxSide || 640) / Math.max(w, h));
          var cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(w * s));
          cv.height = Math.max(1, Math.round(h * s));
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          resolve(cv.toDataURL('image/jpeg', quality || 0.72).split(',')[1] || '');
        };
        im.onerror = function () { reject(new Error('image')); };
        im.src = rd.result;
      };
      rd.onerror = function () { reject(new Error('lecture')); };
      rd.readAsDataURL(file);
    } catch (e) { reject(e); }
  });
}

/* Analyse photo (recherche par photo) : renvoie un objet détaillé */
async function stAiPhotoInfo(file) {
  var st = await stAiStatus();
  if (!st.configured || typeof supaRpc !== 'function') {
    return { ok: false, code: 'non_configure', message: 'Le moteur IA n\'est pas activé pour le moment.' };
  }
  var b64 = '';
  try { b64 = await stAiDownscale(file, 640, 0.72); } catch (e) { return { ok: false, code: 'image', message: 'Photo illisible. Réessaie avec une autre image.' }; }
  if (!b64) return { ok: false, code: 'image', message: 'Photo illisible. Réessaie avec une autre image.' };
  var r = await supaRpc('sentew_ai_vision', { p_token: stAiToken(), p_image_b64: b64, p_mime: 'image/jpeg' });
  if (r && r.ok && r.data && r.data.name) {
    if (r.remaining != null) ST_AI.remaining = r.remaining;
    return { ok: true, data: { name: r.data.name, category: r.data.category || '', description: r.data.description || '', price: r.data.price != null ? r.data.price : null } };
  }
  return { ok: false, code: r && r.code, message: stAiHonestMessage(r) };
}

/* Compatibilité : ancienne signature (retourne data ou null) */
async function stAiPhoto(file) {
  var res = await stAiPhotoInfo(file);
  return res.ok ? res.data : null;
}

/* ═══ 5. TRADUCTION (service gratuit, sans clé) ═══ */
async function stTranslate(text, targetLang) {
  targetLang = targetLang || 'fr';
  try {
    var r = await fetch('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) + '&langpair=autodetect|' + targetLang);
    var j = await r.json();
    var t = j && j.responseData && j.responseData.translatedText;
    return (t && t.toUpperCase().indexOf('MYMEMORY') < 0) ? t : text;
  } catch (e) { return text; }
}

/* Contexte catalogue local (pour la recherche locale quand le moteur est inactif) */
async function stAiInit() {
  if (ST_AI.ready) return;
  try {
    var rows = (typeof supa === 'function') ? await supa('products', 'is_active=eq.true&limit=80&select=name,price,category,description') : [];
    rows = rows || [];
    ST_AI.CTX = rows.map(function (p) {
      return '- ' + (p.name || '') + ' | ' + (p.price || 0) + ' FCFA | ' + (p.category || '') + ' | ' + String(p.description || '').slice(0, 80);
    }).join('\n');
    ST_AI.ready = true;
  } catch (e) { ST_AI.ready = true; }
}

stAiStatus();
stAiInit();
