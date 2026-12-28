/* SEN TEW — Admin : écran Intégrations (paiement en ligne, vidéo en direct,
   moteur IA). Les clés sont saisies ici, envoyées au serveur et stockées
   côté serveur uniquement : l'écran ne les relit jamais (seule la fin de
   chaque clé est affichée). */
(function () {
  'use strict';

  var INTG = { data: null, loading: false, busy: '' };
  window.__integrationsState = INTG;

  var SERVICE_META = [
    { key: 'payment', title: 'Paiement en ligne', icon: '💳', sub: 'Mobile money et carte via une page de paiement sécurisée. La commande reste en attente tant que le serveur n\'a pas vérifié le paiement.' },
    { key: 'live', title: 'Vidéo en direct', icon: '🔴', sub: 'Salles et jetons créés côté serveur. Le vendeur diffuse depuis Studio Live, les clients regardent sur la page Live.' },
    { key: 'ai', title: 'Moteur IA', icon: '🤖', sub: 'Assistant Nio Far, recherche intelligente, studio vendeur. Quota journalier par personne et global.' }
  ];

  function q(id) { return document.getElementById(id); }
  function esc2(s) { return (typeof esc === 'function') ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast2(m) { if (typeof toast === 'function') toast(m); }
  function n2(x) { return Number(x || 0); }

  function apiCall(fn, args) {
    if (typeof rpc !== 'function') return Promise.reject(new Error('RPC indisponible'));
    return Promise.resolve(rpc(fn, args || {})).then(function (r) {
      if (r && r.__err) {
        var msg = String(r.__err).replace(/^[^:]+: /, '');
        if (/Could not find the function|schema cache/i.test(msg)) throw new Error('SQL non exécuté : lance le script « Correctif Supabase - integrations paiement live et IA.sql » puis réessaie.');
        throw new Error(msg || 'Erreur serveur');
      }
      if (r && typeof r === 'object' && r.ok === false && (r.error === 'session' || r.error === 'service')) {
        throw new Error(r.message || 'Session administrateur requise.');
      }
      return r;
    });
  }

  function injectCss() {
    if (q('intgCss')) return;
    var s = document.createElement('style');
    s.id = 'intgCss';
    s.textContent =
      '.intg-head{margin:6px 0 12px}.intg-title{font-size:18px;font-weight:900;color:#0a1f17}' +
      '.intg-sub{font-size:12px;color:#5b7a70;line-height:1.55;max-width:780px;margin-top:4px}' +
      '.intg-safe{display:flex;gap:9px;align-items:flex-start;background:#f0f7f3;border:1px solid #cfe5da;color:#255847;border-radius:12px;padding:10px 12px;font-size:11.5px;line-height:1.5;margin:10px 0 14px}' +
      '.intg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px}' +
      '.intg-card{background:#fff;border-radius:16px;padding:15px 16px;box-shadow:0 2px 10px rgba(10,31,23,.06);border:1px solid #e6ede9;min-width:0}' +
      '.intg-card-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px}' +
      '.intg-card-top h3{font-size:15px;font-weight:900;color:#0a1f17;margin:0}' +
      '.intg-badge{margin-left:auto;font-size:10px;font-weight:900;padding:3px 9px;border-radius:99px;text-transform:uppercase;letter-spacing:.3px}' +
      '.intg-badge.ok{background:#eafaf1;color:#0f6b4e}.intg-badge.ko{background:#f0f3f2;color:#5b7a70}.intg-badge.warn{background:#fff4e0;color:#b07a1f}' +
      '.intg-desc{font-size:11.5px;color:#5b7a70;line-height:1.5;margin:0 0 10px}' +
      '.intg-field{margin-bottom:9px}' +
      '.intg-field label{display:block;font-size:10px;font-weight:800;color:#5b7a70;text-transform:uppercase;letter-spacing:.4px;margin-bottom:4px}' +
      '.intg-field input[type=text],.intg-field input[type=password],.intg-field input[type=number],.intg-field select{width:100%;box-sizing:border-box;padding:9px 10px;border:1.5px solid #d4ddd8;border-radius:10px;font-size:12.5px;font-family:inherit;background:#fff;color:#0a1f17}' +
      '.intg-field .hint{font-size:10.5px;color:#8aa39a;margin-top:3px}' +
      '.intg-inline{display:flex;align-items:center;gap:7px;font-size:12px;color:#12312a;margin:6px 0 8px}' +
      '.intg-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:6px}' +
      '.intg-btn{border:1.5px solid #d4ddd8;background:#fff;color:#12312a;border-radius:10px;padding:8px 12px;font-size:11.5px;font-weight:800;cursor:pointer;font-family:inherit}' +
      '.intg-btn.ok{background:#0f6b4e;border-color:#0f6b4e;color:#fff}' +
      '.intg-btn.gold{background:#b07a1f;border-color:#b07a1f;color:#fff}' +
      '.intg-btn.danger{border-color:#e3b4ae;color:#c0392b}' +
      '.intg-btn[disabled]{opacity:.55;cursor:default}' +
      '.intg-test{margin-top:8px;font-size:11.5px;line-height:1.45;border-radius:10px;padding:8px 10px}' +
      '.intg-test.ok{background:#eafaf1;color:#0f6b4e;border:1px solid #bfe8cf}' +
      '.intg-test.ko{background:#fdecec;color:#a02a1c;border:1px solid #f1c1bb}' +
      '.intg-msg{margin:10px 0;border-radius:12px;padding:10px 12px;font-size:12px;line-height:1.45}' +
      '.intg-msg.ok{background:#eafaf1;color:#0f6b4e;border:1px solid #bfe8cf}.intg-msg.err{background:#fdecec;color:#a02a1c;border:1px solid #f1c1bb}' +
      '.intg-sec{font-size:13px;font-weight:900;color:#0a1f17;margin:20px 0 8px}' +
      '.intg-table{width:100%;border-collapse:collapse;font-size:11.5px}' +
      '.intg-table th{font-size:10px;text-transform:uppercase;letter-spacing:.3px;color:#5b7a70;text-align:left;padding:6px;border-bottom:1px solid #e6ede9}' +
      '.intg-table td{padding:7px 6px;border-bottom:1px solid #f4f7f5;vertical-align:middle}' +
      '.intg-table td.r{text-align:right;white-space:nowrap}' +
      '.intg-pill{display:inline-block;font-size:9.5px;font-weight:900;padding:2px 7px;border-radius:99px;text-transform:uppercase;letter-spacing:.3px}' +
      '.intg-pill.paye,.intg-pill.paid{background:#eafaf1;color:#0f6b4e}.intg-pill.en_attente,.intg-pill.pending{background:#fff4e0;color:#b07a1f}' +
      '.intg-pill.echoue,.intg-pill.annule{background:#fdecec;color:#c0392b}.intg-pill.neutre{background:#f0f3f2;color:#5b7a70}' +
      '.intg-empty{padding:14px;text-align:center;color:#5b7a70;font-size:12px;background:#fff;border-radius:14px}' +
      '.intg-scroll{overflow-x:auto}';
    document.head.appendChild(s);
  }

  function badge(ok, warn) {
    if (ok) return '<span class="intg-badge ok">Configuré</span>';
    if (warn) return '<span class="intg-badge warn">À tester</span>';
    return '<span class="intg-badge ko">Non configuré</span>';
  }

  function fieldHtml(svc, f) {
    var id = 'intg-' + svc + '-' + f.key;
    var ph = f.present ? (f.hint + ' — laisser vide pour conserver') : (f.secret ? 'Saisir la valeur…' : 'Saisir…');
    var type = f.secret ? 'password' : 'text';
    var val = f.secret ? '' : esc2(f.hint || '');
    return '<div class="intg-field">' +
      '<label for="' + id + '">' + esc2(f.label) + (f.required ? ' *' : '') + '</label>' +
      '<input type="' + type + '" id="' + id + '" data-svc="' + svc + '" data-field="' + esc2(f.key) + '" data-secret="' + (f.secret ? '1' : '0') + '" ' +
        'value="' + val + '" placeholder="' + esc2(ph) + '" autocomplete="new-password" spellcheck="false">' +
      (f.secret ? '<div class="hint">' + (f.present ? 'Enregistrée — seuls les 4 derniers caractères sont affichés.' : 'Champ masqué, jamais renvoyé au navigateur.') + '</div>' : '') +
    '</div>';
  }

  function settingsHtml(svc, st) {
    st = st || {};
    if (svc === 'payment') {
      var tpct = (st.tva_pct != null ? Number(st.tva_pct) : 18);
      var fpct = (st.fee_pct != null ? Number(st.fee_pct) : 3.5);
      /* Exemple sur une vente de 10 000 F + 1 500 F de livraison payée en ligne : commission 8 % = 800 F
         ventilée en TVA sur la commission TTC, frais du prestataire de paiement sur le montant total
         encaissé (article 7 du contrat), commission nette SEN TEW. */
      var exComm = 800;
      var exTva = Math.round((exComm - Math.round(exComm / (1 + tpct / 100) * 100) / 100) * 100) / 100;
      exTva = Math.max(0, Math.min(exComm, exTva));
      var exFra = Math.min(Math.round((exComm - exTva) * 100) / 100, Math.round(11500 * fpct / 100 * 100) / 100);
      var exNet = Math.round((exComm - exTva - exFra) * 100) / 100;
      return '<div class="intg-field"><label for="intg-payment-app_url">Adresse publique de l\'application</label>' +
        '<input type="text" id="intg-payment-app_url" data-setting="app_url" value="' + esc2(st.app_url || '') + '" placeholder="https://exemple.com/sentew-app"></div>' +
        '<label class="intg-inline"><input type="checkbox" id="intg-payment-online_enabled"' + (st.online_enabled === false ? '' : ' checked') + '> Proposer le paiement en ligne au panier</label>' +
        '<div style="border-top:1px solid #e6ede9;margin:10px 0 8px"></div>' +
        '<div style="font-size:12px;font-weight:900;color:#0a1f17;margin:0 0 4px">Ventilation de la commission 8 %</div>' +
        '<div class="intg-desc" style="margin-bottom:8px">La commission SEN TEW (8 % TTC du prix des produits, hors livraison) est répartie automatiquement au grand livre en trois rôles : TVA sur la commission TTC, frais du prestataire de paiement (commandes payées en ligne uniquement, sur le montant total encaissé : prix des produits + livraison ; 0 en paiement à la livraison) et commission nette SEN TEW. Le client ne paie que le prix et la livraison.</div>' +
        '<div class="intg-field"><label for="intg-payment-tva_pct">TVA sur la commission TTC (%)</label>' +
        '<input type="number" step="0.01" min="0" max="30" id="intg-payment-tva_pct" data-setting="tva_pct" value="' + tpct + '"></div>' +
        '<div class="intg-field"><label for="intg-payment-fee_pct">Frais du prestataire de paiement (% du montant total encaissé en ligne)</label>' +
        '<input type="number" step="0.01" min="0" max="20" id="intg-payment-fee_pct" data-setting="fee_pct" value="' + fpct + '"></div>' +
        '<div class="hint" id="intg-payment-vent">Exemple sur 10 000 F de produits + 1 500 F de livraison payés en ligne — commission 800 F : TVA <b>' + exTva.toFixed(2).replace('.', ',') + ' F</b> · frais <b>' + exFra.toFixed(2).replace('.', ',') + ' F</b> · commission nette SEN TEW <b>' + exNet.toFixed(2).replace('.', ',') + ' F</b> (total 800 F).</div>';
    }
    if (svc === 'ai') {
      return '<div class="intg-field"><label for="intg-ai-daily_user">Quota par personne et par jour</label>' +
        '<input type="number" id="intg-ai-daily_user" data-setting="daily_user" min="0" max="10000" value="' + esc2(st.daily_user != null ? st.daily_user : 30) + '"></div>' +
        '<div class="intg-field"><label for="intg-ai-daily_global">Quota global par jour</label>' +
        '<input type="number" id="intg-ai-daily_global" data-setting="daily_global" min="0" max="200000" value="' + esc2(st.daily_global != null ? st.daily_global : 300) + '"></div>' +
        '<div class="intg-field"><label for="intg-ai-max_output_tokens">Longueur max des réponses (jetons)</label>' +
        '<input type="number" id="intg-ai-max_output_tokens" data-setting="max_output_tokens" min="32" max="4096" value="' + esc2(st.max_output_tokens != null ? st.max_output_tokens : 700) + '"></div>' +
        '<div class="hint" style="font-size:10.5px;color:#8aa39a;margin-bottom:6px">Utilisation aujourd\'hui : <b>' + n2(INTG.data.ai && INTG.data.ai.usage_today) + '</b> demande(s) par <b>' + n2(INTG.data.ai && INTG.data.ai.users_today) + '</b> personne(s).</div>';
    }
    return '';
  }

  function cardHtml(meta) {
    var svc = meta.key;
    var d = (INTG.data && INTG.data[svc]) || {};
    var conf = !!d.configured;
    var fields = (d.fields || []).map(function (f) { return fieldHtml(svc, f); }).join('');
    var modeHtml = '';
    if (svc === 'payment') {
      modeHtml = '<div class="intg-field"><label for="intg-payment-mode">Mode</label><select id="intg-payment-mode">' +
        '<option value="test"' + (d.mode !== 'production' ? ' selected' : '') + '>Test (clés de test)</option>' +
        '<option value="production"' + (d.mode === 'production' ? ' selected' : '') + '>Production (clés réelles)</option></select></div>';
    }
    var testHtml = '';
    if (d.tested_at) {
      testHtml = '<div class="intg-test ' + (d.test_ok ? 'ok' : 'ko') + '">' + (d.test_ok ? '✓ ' : '✗ ') +
        esc2(d.test_message || '') + ' <span style="opacity:.7">· ' + esc2(String(d.tested_at).slice(0, 16).replace('T', ' ')) + '</span></div>';
    }
    return '<div class="intg-card" data-svc="' + svc + '">' +
      '<div class="intg-card-top"><h3>' + meta.icon + ' ' + esc2(meta.title) + '</h3>' + badge(conf, !!d.tested_at && !d.test_ok) + '</div>' +
      '<p class="intg-desc">' + esc2(meta.sub) + '</p>' +
      fields + modeHtml + settingsHtml(svc, d.settings) +
      '<div class="intg-actions">' +
        '<button class="intg-btn ok" onclick="saveIntegration(\'' + svc + '\')">Enregistrer</button>' +
        '<button class="intg-btn gold" onclick="testIntegration(\'' + svc + '\')">Tester la connexion</button>' +
        '<button class="intg-btn danger" onclick="resetIntegration(\'' + svc + '\')">Réinitialiser</button>' +
      '</div>' + testHtml +
    '</div>';
  }

  function intentsHtml() {
    var rows = (INTG.data && INTG.data._intents) || [];
    if (!rows.length) return '<div class="intg-empty">Aucun paiement en ligne enregistré pour le moment.</div>';
    return '<div class="intg-scroll"><table class="intg-table"><thead><tr><th>Date</th><th>Commande</th><th>Montant</th><th>Mode</th><th>Paiement</th><th>Commande</th><th></th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr>' +
          '<td>' + esc2(String(r.created_at || '').slice(0, 16).replace('T', ' ')) + '</td>' +
          '<td>' + esc2(r.tracking_code || String(r.order_id || '').slice(0, 8)) + '</td>' +
          '<td class="r">' + n2(r.amount).toLocaleString('fr-FR') + ' F</td>' +
          '<td>' + (r.mode === 'production' ? 'Production' : 'Test') + '</td>' +
          '<td><span class="intg-pill ' + esc2(r.status || 'neutre') + '">' + esc2(r.status || '—') + '</span>' + (r.error_message ? '<div style="font-size:10px;color:#c0392b;margin-top:2px">' + esc2(r.error_message) + '</div>' : '') + '</td>' +
          '<td><span class="intg-pill ' + esc2(r.payment_status || 'neutre') + '">' + esc2(r.payment_status || '—') + '</span></td>' +
          '<td class="r">' + (r.status === 'paye' ? '' : '<button class="intg-btn" onclick="verifyIntent(\'' + esc2(r.id) + '\')">Vérifier</button>') + '</td>' +
        '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function render() {
    injectCss();
    var root = q('integrationsRoot');
    if (!root) return;
    if (INTG.loading) { root.innerHTML = '<div class="intg-empty">Chargement des intégrations…</div>'; return; }
    if (!INTG.data) { root.innerHTML = '<div class="intg-empty">Intégrations indisponibles.</div>'; return; }
    root.innerHTML =
      '<div class="intg-head"><div class="intg-title">Intégrations</div>' +
      '<div class="intg-sub">Branche les services de paiement en ligne, de vidéo en direct et de moteur IA. Saisis les clés ici puis teste la connexion : elles sont enregistrées côté serveur et ne sont plus jamais renvoyées en clair.</div></div>' +
      '<div class="intg-safe"><span>🔒</span><span>Les clés ne sont ni dans le code, ni dans le navigateur (localStorage), ni affichées après enregistrement. Pour remplacer une clé, saisis une nouvelle valeur puis Enregistre. Pour tout effacer, utilise Réinitialiser.</span></div>' +
      '<div id="intgMsg"></div>' +
      '<div class="intg-grid">' + SERVICE_META.map(cardHtml).join('') + '</div>' +
      '<div class="intg-sec">Derniers paiements en ligne</div>' +
      intentsHtml();
    if (typeof lucide !== 'undefined' && lucide.createIcons) { try { lucide.createIcons(); } catch (e) {} }
  }

  function msg(m, type) {
    var el = q('intgMsg');
    if (!el) { toast2(m); return; }
    el.innerHTML = m ? '<div class="intg-msg ' + (type || 'ok') + '">' + esc2(m) + '</div>' : '';
    if (!m) return;
    el.scrollIntoView && el.scrollIntoView({ block: 'nearest' });
  }

  function load(quiet) {
    INTG.loading = !quiet;
    if (!quiet) render();
    return Promise.all([
      apiCall('sentew_admin_integrations_list', {}),
      apiCall('sentew_admin_pay_intents', { p_limit: 30 }).catch(function () { return { intents: [] }; })
    ]).then(function (res) {
      var r = res[0];
      INTG.loading = false;
      INTG.data = (r && r.services) ? r.services : null;
      if (INTG.data) {
        var ints = res[1] && res[1].intents ? res[1].intents : [];
        INTG.data._intents = ints;
      }
      render();
    }).catch(function (e) {
      INTG.loading = false;
      INTG.data = null;
      var root = q('integrationsRoot');
      if (root) root.innerHTML = '<div class="intg-head"><div class="intg-title">Intégrations</div></div>' +
        '<div class="intg-msg err">' + esc2(e && e.message ? e.message : 'Impossible de charger les intégrations.') + '</div>' +
        '<button class="intg-btn ok" onclick="renderIntegrations()">Réessayer</button>';
    });
  }

  function collect(svc) {
    var cfg = {};
    Array.prototype.forEach.call(document.querySelectorAll('#integrationsRoot input[data-svc="' + svc + '"][data-field]'), function (inp) {
      var v = inp.value.trim();
      if (inp.getAttribute('data-secret') === '1') {
        if (v !== '') cfg[inp.getAttribute('data-field')] = v;
      } else {
        // champ non secret : valeur enregistrée, on envoie seulement si modifiée par rapport à l'existant
        cfg[inp.getAttribute('data-field')] = v;
      }
    });
    var settings = null;
    if (svc === 'payment') {
      var app = q('intg-payment-app_url');
      var on = q('intg-payment-online_enabled');
      var fp = q('intg-payment-fee_pct'), tv = q('intg-payment-tva_pct');
      settings = { app_url: app ? app.value.trim() : '', online_enabled: !!(on && on.checked) };
      if (fp && fp.value !== '') settings.fee_pct = parseFloat(fp.value.replace(',', '.'));
      if (tv && tv.value !== '') settings.tva_pct = parseFloat(tv.value.replace(',', '.'));
    } else if (svc === 'ai') {
      settings = {};
      ['daily_user', 'daily_global', 'max_output_tokens'].forEach(function (k) {
        var el = q('intg-ai-' + k);
        if (el && el.value !== '') settings[k] = parseInt(el.value, 10);
      });
    }
    var mode = null;
    if (svc === 'payment') { var m = q('intg-payment-mode'); mode = m ? m.value : 'test'; }
    return { config: cfg, settings: settings, mode: mode };
  }

  window.renderIntegrations = function () { load(false); };

  window.saveIntegration = function (svc) {
    var c = collect(svc);
    msg('');
    var args = { p_service: svc, p_config: c.config, p_settings: c.settings };
    if (c.mode) args.p_mode = c.mode;
    apiCall('sentew_admin_integration_save', args).then(function (r) {
      if (r && r.ok === false) { msg(r.message || 'Enregistrement impossible.', 'err'); return; }
      var extra = (r && r.configured) ? ' Tous les champs obligatoires sont présents : lance le test de connexion.' : ' Il manque encore des champs obligatoires.';
      msg((r && r.message ? r.message : 'Enregistré.') + extra, (r && r.configured) ? 'ok' : 'err');
      return load(true);
    }).catch(function (e) { msg((e && e.message) || 'Enregistrement impossible.', 'err'); });
  };

  window.testIntegration = function (svc) {
    msg('');
    var btns = document.querySelectorAll('#integrationsRoot .intg-card[data-svc="' + svc + '"] .intg-btn.gold');
    Array.prototype.forEach.call(btns, function (b) { b.disabled = true; b.textContent = 'Test en cours…'; });
    apiCall('sentew_admin_integration_test', { p_service: svc }).then(function (r) {
      if (r && r.ok === false && r.error === 'session') { msg(r.message || 'Session administrateur requise.', 'err'); }
      return load(true).then(function () {
        if (r && typeof r.ok === 'boolean') msg((r.ok ? '✓ ' : '✗ ') + (r.message || (r.ok ? 'Connexion valide.' : 'Test échoué.')), r.ok ? 'ok' : 'err');
      });
    }).catch(function (e) {
      Array.prototype.forEach.call(btns, function (b) { b.disabled = false; b.textContent = 'Tester la connexion'; });
      msg((e && e.message) || 'Test impossible.', 'err');
    });
  };

  window.resetIntegration = function (svc) {
    var labels = { payment: 'paiement en ligne', live: 'vidéo en direct', ai: 'moteur IA' };
    if (!confirm('Effacer définitivement les clés et réglages de « ' + (labels[svc] || svc) + ' » ?')) return;
    msg('');
    apiCall('sentew_admin_integration_reset', { p_service: svc }).then(function (r) {
      if (r && r.ok === false) { msg(r.message || 'Réinitialisation impossible.', 'err'); return; }
      msg('Intégration effacée.', 'ok');
      return load(true);
    }).catch(function (e) { msg((e && e.message) || 'Réinitialisation impossible.', 'err'); });
  };

  window.verifyIntent = function (id) {
    msg('');
    apiCall('sentew_admin_pay_verify', { p_intent_id: id }).then(function (r) {
      if (r && r.status) msg((r.paid ? '✓ Paiement confirmé.' : 'Statut : ' + r.status + '.') + (r.message ? ' ' + r.message : ''), r.paid ? 'ok' : 'err');
      else msg((r && r.message) || 'Vérification effectuée.', 'ok');
      return load(true);
    }).catch(function (e) { msg((e && e.message) || 'Vérification impossible.', 'err'); });
  };
})();
