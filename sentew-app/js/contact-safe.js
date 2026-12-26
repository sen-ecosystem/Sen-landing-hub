/* SEN TEW — communication sécurisée.
   Masque les numéros et e-mails personnels dans les textes et remplace les
   appels vers un tiers par le numéro SEN TEW défini dans Admin → Contacts.
   Aucune donnée personnelle n'est jamais affichée : le serveur filtre aussi
   (journal et alerte admin). */
(function () {
  'use strict';

  var SUPA_URL = 'https://tjqkruhwmjzgfvtouqza.supabase.co';
  var SUPA_KEY = 'sb_publishable_XCdjFFvg7Wys68uFf4Bs5A_5XHpDz9j';
  var TOKEN = '[coordonnées personnelles masquées — contact sécurisé SEN TEW]';
  var SAFE = {
    loaded: false,
    relay: null,
    label: 'Contact sécurisé SEN TEW',
    maskPhones: true,
    filterMessages: true
  };
  window.SENTEW_SAFE = SAFE;

  function digits(s) { return String(s || '').replace(/[^0-9]/g, ''); }

  function maskPhone(p) {
    var d = digits(p);
    if (!d) return '';
    if (d.length <= 2) return '••••';
    return '•••••• ' + d.slice(-2);
  }

  function findPhones(text) {
    var out = [], m;
    var s = String(text || '').toLowerCase();
    var re = /(\+?[0-9][0-9 \t.\-()]{5,}[0-9])(?![0-9])(?!\s*(?:fcfa|\bf\b|xof|cfa|%))/g;
    while ((m = re.exec(s))) {
      var cand = m[1], d = digits(cand);
      var min = cand.charAt(0) === '+' ? 8 : 9;
      if (d.length >= min && d.length <= 15
          && !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(cand)
          && !/^[0-9]{2}[-\/][0-9]{2}[-\/][0-9]{4}$/.test(cand)) {
        out.push(cand);
      }
    }
    return out;
  }

  function findEmails(text) {
    return String(text || '').match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [];
  }

  function hasContact(text) {
    return findEmails(text).length > 0 || findPhones(text).length > 0;
  }

  function filterText(text) {
    var out = String(text == null ? '' : text);
    if (!out) return out;
    findEmails(out).forEach(function (e) { out = out.split(e).join(TOKEN); });
    findPhones(out).forEach(function (p) { out = out.split(p).join(TOKEN); });
    return out;
  }

  function notice() {
    return '⛔ Numéros et e-mails personnels masqués — la communication passe par ' + SAFE.label + ' (messagerie SEN TEW ou numéro SEN TEW).';
  }

  /* Lien d'appel : toujours le numéro SEN TEW, jamais celui du vendeur, du
     client ou du livreur. Sans numéro configuré, ouvre la messagerie support. */
  function paintCall(el) {
    if (!el) return;
    el.classList.add('safe-call');
    var iconOnly = el.hasAttribute('data-safe-icon');
    var title = SAFE.relay
      ? 'Appeler le ' + SAFE.label + ' (' + SAFE.relay + ') — appel masqué via SEN TEW'
      : SAFE.label + ' — appel masqué via SEN TEW (numéro à configurer dans Admin → Contacts)';
    if (SAFE.relay) {
      el.setAttribute('href', 'tel:' + String(SAFE.relay).replace(/[^+\d]/g, ''));
    } else {
      el.setAttribute('href', 'chat.html?to=support');
    }
    el.setAttribute('title', title);
    el.setAttribute('aria-label', title);
    if (iconOnly) {
      if (!el.getAttribute('data-safe-keep')) el.innerHTML = '📞';
    } else {
      el.textContent = SAFE.relay
        ? '📞 ' + SAFE.label + ' (' + SAFE.relay + ')'
        : '📞 ' + SAFE.label;
    }
  }

  function refresh() {
    var list = document.querySelectorAll('[data-safe-call]');
    for (var i = 0; i < list.length; i++) paintCall(list[i]);
    return list.length;
  }

  function load() {
    if (typeof fetch !== 'function') return Promise.resolve(SAFE);
    return fetch(SUPA_URL + '/rest/v1/rpc/sentew_comm_config_public', {
      method: 'POST',
      headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + SUPA_KEY, 'Content-Type': 'application/json' },
      body: '{}'
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && typeof j === 'object' && j.ok !== false) {
        SAFE.relay = j.relay_phone || null;
        SAFE.label = j.relay_label || SAFE.label;
        SAFE.maskPhones = j.mask_phones !== false;
        SAFE.filterMessages = j.filter_messages !== false;
      }
      SAFE.loaded = true;
      refresh();
      return SAFE;
    }).catch(function () { SAFE.loaded = true; refresh(); return SAFE; });
  }

  function sessionToken() {
    try {
      if (typeof currentSessionToken === 'function') {
        var t = currentSessionToken();
        if (t) return t;
      }
    } catch (e) {}
    try {
      if (typeof window.partToken === 'function') {
        var p = window.partToken();
        if (p) return p;
      }
    } catch (e2) {}
    try {
      var u = JSON.parse(sessionStorage.getItem('sentew_user') || localStorage.getItem('sentew_user') || 'null');
      return (u && u.session_token) ? u.session_token : '';
    } catch (e3) { return ''; }
  }

  function rpc(fn, args) {
    return fetch(SUPA_URL + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + SUPA_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {})
    }).then(function (r) { return r.json().catch(function () { return null; }); })
      .catch(function () { return null; });
  }

  /* Filtre immédiat + journal serveur (sentew_contact_check). */
  function guardText(text, context, orderId) {
    var raw = String(text == null ? '' : text);
    var filtered = filterText(raw);
    var changed = filtered !== raw;
    if (changed) {
      var t = sessionToken();
      if (t) {
        rpc('sentew_contact_check', { p_token: t, p_context: context || 'message', p_text: raw, p_order_id: orderId || null }).catch(function () {});
      }
    }
    return { filtered: changed, text: filtered, notice: changed ? notice() : null };
  }

  window.SENTEW_SAFE.maskPhone = maskPhone;
  window.SENTEW_SAFE.filterText = filterText;
  window.SENTEW_SAFE.hasContact = hasContact;
  window.SENTEW_SAFE.guardText = guardText;
  window.SENTEW_SAFE.paintCall = paintCall;
  window.SENTEW_SAFE.refresh = refresh;
  window.SENTEW_SAFE.notice = notice;
  window.SENTEW_SAFE.load = load;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { load(); });
  } else {
    load();
  }
})();
