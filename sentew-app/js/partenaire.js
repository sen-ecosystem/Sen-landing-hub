/* SEN TEW — Portail partenaire livraison : helpers communs.
   Connexion : jeton de session cree par sentew_partner_login (role partenaire).
   Toutes les lectures et ecritures passent par les RPC SECURITY DEFINER :
   le navigateur ne lit jamais directement les tables partenaire. */
(function () {
  'use strict';
  var SUPA_URL = 'https://tjqkruhwmjzgfvtouqza.supabase.co';
  var SUPA_KEY = 'sb_publishable_XCdjFFvg7Wys68uFf4Bs5A_5XHpDz9j';
  window.PARTNER_SUPA_URL = SUPA_URL;
  window.PARTNER_SUPA_KEY = SUPA_KEY;

  window.partReadUser = function () {
    try {
      var raw = sessionStorage.getItem('sentew_user') || localStorage.getItem('sentew_user');
      if (!raw) return null;
      var u = JSON.parse(raw);
      if (!u || !u.id || !u.role || u.role !== 'partenaire' || !u.session_token) return null;
      return u;
    } catch (e) { return null; }
  };
  window.partToken = function () {
    var u = window.partReadUser();
    return u ? u.session_token : '';
  };
  window.partClearUser = function () {
    try { sessionStorage.removeItem('sentew_user'); localStorage.removeItem('sentew_user'); } catch (e) {}
  };
  window.partLogout = function () {
    var t = window.partToken();
    if (t) {
      fetch(SUPA_URL + '/rest/v1/rpc/sentew_logout', {
        method: 'POST',
        headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + SUPA_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_token: t })
      }).catch(function () {});
    }
    window.partClearUser();
    location.replace('partenaire.html');
  };

  window.partRpcPublic = function (fn, args) {
    return fetch(SUPA_URL + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + SUPA_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {})
    }).then(function (r) {
      return r.json().catch(function () { return null; });
    }).then(function (j) {
      if (j && j.code && j.message) return { ok: false, error: 'serveur', message: 'Service indisponible. Réessayez dans un instant.' };
      return j;
    }).catch(function () {
      return { ok: false, error: 'reseau', message: 'Connexion impossible. Vérifiez votre réseau puis réessayez.' };
    });
  };
  window.partRpc = function (fn, args) {
    var payload = {};
    if (args) Object.keys(args).forEach(function (k) { payload[k] = args[k]; });
    if (payload.p_token === undefined) payload.p_token = window.partToken();
    return window.partRpcPublic(fn, payload);
  };

  /* Fin de session ou compte non valide : on renvoie vers la bonne page. */
  window.partHandleAuthError = function (j) {
    if (!j || j.ok !== false) return false;
    if (j.error === 'session') { window.partClearUser(); location.replace('partenaire.html'); return true; }
    if (j.error === 'suspendu') { window.partClearUser(); location.replace('partenaire-attente.html?etat=suspendu'); return true; }
    if (j.error === 'en_attente') { window.partClearUser(); location.replace('partenaire-attente.html?etat=en_attente'); return true; }
    return false;
  };

  window.partEsc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  window.partDate = function (d) {
    if (!d) return '';
    try {
      var x = new Date(d);
      return x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) + ' · ' +
        x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  };
  window.partDateShort = function (d) {
    if (!d) return '';
    try {
      var x = new Date(d);
      return x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) + ' ' +
        x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  };

  /* Statuts de mission : libelles, tons, actions proposees au partenaire. */
  window.PARTNER_STATUS = {
    a_collecter: { label: 'À collecter', tone: 'wait' },
    collecte: { label: 'Collecté', tone: 'progress' },
    en_livraison: { label: 'En livraison', tone: 'progress' },
    livre: { label: 'Livré', tone: 'done' },
    client_absent: { label: 'Client absent', tone: 'warn' },
    retourne: { label: 'Retourné', tone: 'cancel' },
    incident: { label: 'Incident signalé', tone: 'danger' }
  };
  window.partnerStatusLabel = function (s) {
    var m = window.PARTNER_STATUS[s];
    return m ? m.label : (s || '');
  };
  window.PARTNER_ACTIONS = {
    a_collecter: [{ status: 'collecte', label: 'Confirmer la collecte', kind: 'primary' }],
    collecte: [{ status: 'en_livraison', label: 'Départ en livraison', kind: 'primary' }],
    en_livraison: [
      { status: 'livre', label: 'Marquer livré', kind: 'primary' },
      { status: 'client_absent', label: 'Client absent', kind: 'warn', needsNote: true }
    ],
    client_absent: [
      { status: 'en_livraison', label: 'Nouvelle tentative', kind: 'primary' },
      { status: 'retourne', label: 'Retourné au vendeur', kind: 'warn', needsNote: true }
    ],
    incident: [
      { status: 'en_livraison', label: 'Reprendre en livraison', kind: 'primary' },
      { status: 'retourne', label: 'Retourné au vendeur', kind: 'warn', needsNote: true }
    ],
    livre: [],
    retourne: []
  };
  window.PARTNER_ACTORS = { partenaire: 'Partenaire', admin: 'Équipe SEN TEW', systeme: 'Système' };
  window.PARTNER_SOURCES = { portail: 'Portail', api: 'API', admin: 'Admin' };


  /* Icones : lucide si disponible, sinon SVG local (aucune dependance obligatoire). */
  var ICON_PATHS = {
    'arrow-left': '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
    'refresh-cw': '<path d="M21 12a9 9 0 0 1-9 9 9 9 0 0 1-6.4-2.6"/><path d="M3 12a9 9 0 0 1 9-9 9 9 0 0 1 6.4 2.6"/><path d="M21 3v6h-6"/><path d="M3 21v-6h6"/>',
    'user': '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c0-3.9 3.4-6.8 7.5-6.8s7.5 2.9 7.5 6.8"/>',
    'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
    'log-in': '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/>',
    'user-plus': '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-3.9 3.1-6.8 7-6.8s7 2.9 7 6.8"/><path d="M19 8v6"/><path d="M16 11h6"/>',
    'hourglass': '<path d="M5 3h14"/><path d="M5 21h14"/><path d="M7 3v4a5 5 0 0 0 10 0V3"/><path d="M7 21v-4a5 5 0 0 1 10 0v4"/>',
    'handshake': '<circle cx="9" cy="8" r="3"/><path d="M2 20c0-3 3-5 7-5s7 2 7 5"/><circle cx="17" cy="9" r="2.5"/><path d="M15 15c2.5 0 7 1.5 7 5"/>',
    'send': '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
    'camera': '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="14" r="3.5"/>',
    'alert-triangle': '<path d="M12 3l10 18H2z"/><path d="M12 10v5"/><circle cx="12" cy="18" r="1"/>',
    'paperclip': '<path d="M21 11l-9 9a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8"/>',
    'file-text': '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h6"/>',
    'external-link': '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14L21 3"/>',
    'info': '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="8" r="1"/>',
    'save': '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M7 3v6h9"/><path d="M7 21v-7h10v7"/>',
    'plus': '<path d="M12 5v14"/><path d="M5 12h14"/>',
    'map-pin': '<path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    'check': '<path d="M20 6L9 17l-5-5"/>',
    'x': '<path d="M18 6L6 18"/><path d="M6 6l12 12"/>',
    'truck': '<path d="M1 3h15v13H1z"/><path d="M16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
    'bell': '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>'
  };
  window.partIcons = function () {
    /* Rendu local des icones du portail (pas de dependance reseau obligatoire). */
    var nodes = document.querySelectorAll('i[data-lucide]');
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var name = n.getAttribute('data-lucide');
      var body = ICON_PATHS[name] || ICON_PATHS['info'];
      n.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>';
      n.removeAttribute('data-lucide');
      n.classList.add('part-ico');
      if (!n.style.width) n.style.width = '18px';
      if (!n.style.height) n.style.height = '18px';
    }
  };

  /* Empreinte SHA-256 hexadecimale du mot de passe (jamais envoye en clair). */
  window.partSha256 = async function (msg) {
    var b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(msg));
    return Array.from(new Uint8Array(b)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
  };
})();
