/* SEN TEW — Admin : onglet Contacts.
   Communication sécurisée : numéro SEN TEW pour les appels de livraison,
   masquage des numéros personnels, service d'appels masqués (relais),
   file d'envoi des e-mails de commande et journal des coordonnées bloquées.
   Les clés secrètes sont envoyées au serveur et ne sont jamais relues en clair. */
(function () {
  'use strict';

  var COMM = { data: null, loading: false, busy: false, violations: [], outbox: [], obStatus: '' };
  window.__commState = COMM;

  function q(id) { return document.getElementById(id); }
  function esc2(s) { return (typeof esc === 'function') ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast2(m) { if (typeof toast === 'function') toast(m); }
  function dt(s) { if (!s) return '—'; try { return new Date(s).toLocaleString('fr-FR'); } catch (e) { return String(s); } }

  function injectCss() {
    if (q('commCss')) return;
    var st = document.createElement('style');
    st.id = 'commCss';
    st.textContent =
      '.cm-head{margin:6px 0 12px}.cm-title{font-size:18px;font-weight:900;color:#0a1f17}' +
      '.cm-sub{font-size:12px;color:#5b7a70;line-height:1.55;max-width:820px;margin-top:4px}' +
      '.cm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}' +
      '.cm-card{background:#fff;border-radius:16px;padding:15px 16px;box-shadow:0 2px 10px rgba(10,31,23,.06);border:1px solid #e6ede9;min-width:0}' +
      '.cm-card h3{font-size:14.5px;font-weight:900;color:#0a1f17;margin:0 0 4px}' +
      '.cm-desc{font-size:11.5px;color:#5b7a70;line-height:1.5;margin:0 0 10px}' +
      '.cm-field{margin-bottom:9px}.cm-field label{display:block;font-size:10px;font-weight:800;color:#5b7a70;text-transform:uppercase;letter-spacing:.4px;margin-bottom:4px}' +
      '.cm-field input[type=text],.cm-field input[type=password],.cm-field select{width:100%;box-sizing:border-box;padding:9px 10px;border:1.5px solid #d4ddd8;border-radius:10px;font-size:12.5px;font-family:inherit;background:#fff;color:#0a1f17}' +
      '.cm-hint{font-size:10.5px;color:#8aa39a;margin-top:3px}' +
      '.cm-inline{display:flex;align-items:center;gap:7px;font-size:12px;color:#12312a;margin:6px 0 8px}' +
      '.cm-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:6px}' +
      '.cm-btn{border:1.5px solid #d4ddd8;background:#fff;color:#12312a;border-radius:10px;padding:8px 12px;font-size:11.5px;font-weight:800;cursor:pointer;font-family:inherit}' +
      '.cm-btn.ok{background:#0f6b4e;border-color:#0f6b4e;color:#fff}.cm-btn.danger{border-color:#e3b4ae;color:#c0392b}' +
      '.cm-btn[disabled]{opacity:.55;cursor:default}' +
      '.cm-msg{margin:10px 0;border-radius:12px;padding:10px 12px;font-size:12px;line-height:1.45}' +
      '.cm-msg.ok{background:#eafaf1;color:#0f6b4e;border:1px solid #bfe8cf}.cm-msg.err{background:#fdecec;color:#a02a1c;border:1px solid #f1c1bb}.cm-msg.info{background:#f4f7f6;color:#255847;border:1px solid #dbe6e1}' +
      '.cm-sec{font-size:13px;font-weight:900;color:#0a1f17;margin:20px 0 8px}' +
      '.cm-table{width:100%;border-collapse:collapse;font-size:11.5px}' +
      '.cm-table th{font-size:10px;text-transform:uppercase;letter-spacing:.3px;color:#5b7a70;text-align:left;padding:6px;border-bottom:1px solid #e6ede9}' +
      '.cm-table td{padding:7px 6px;border-bottom:1px solid #f4f7f5;vertical-align:middle}' +
      '.cm-pill{display:inline-block;font-size:9.5px;font-weight:900;padding:2px 7px;border-radius:99px;text-transform:uppercase;letter-spacing:.3px}' +
      '.cm-pill.ok{background:#eafaf1;color:#0f6b4e}.cm-pill.warn{background:#fff4e0;color:#b07a1f}.cm-pill.ko{background:#fdecec;color:#c0392b}.cm-pill.neutre{background:#f0f3f2;color:#5b7a70}' +
      '.cm-empty{padding:14px;text-align:center;color:#5b7a70;font-size:12px;background:#fff;border-radius:14px}' +
      '.cm-scroll{overflow-x:auto}';
    document.head.appendChild(st);
  }

  function call(fn, args) {
    if (typeof rpc !== 'function') return Promise.reject(new Error('RPC indisponible'));
    return Promise.resolve(rpc(fn, args || {})).then(function (r) {
      if (r && r.__err) throw new Error(String(r.__err).replace(/^[^:]+: /, ''));
      if (r && r.ok === false) throw new Error(r.message || 'Erreur serveur');
      return r;
    });
  }

  function msg(text, kind) {
    var el = q('commMsg');
    if (!el) { toast2(text); return; }
    if (!text) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="cm-msg ' + (kind || 'info') + '">' + esc2(text) + '</div>';
  }

  function load() {
    if (COMM.loading) return Promise.resolve();
    COMM.loading = true;
    return Promise.all([
      call('sentew_admin_comm_settings_get'),
      call('sentew_admin_contact_violations_list', { p_limit: 80 }),
      call('sentew_admin_email_outbox_list', { p_limit: 80 })
    ]).then(function (res) {
      COMM.data = res[0];
      COMM.violations = (res[1] && res[1].violations) || [];
      COMM.outbox = (res[2] && res[2].emails) || [];
      COMM.loading = false;
      render();
    }).catch(function (e) {
      COMM.loading = false;
      var root = q('commRoot');
      if (root) {
        var m = String(e && e.message || e);
        if (/Could not find the function|schema cache/i.test(m)) m = 'SQL non exécuté : lance le script « Correctif Supabase - communication securisee numeros masques.sql » puis réessaie.';
        root.innerHTML = '<div class="cm-msg err">' + esc2(m) + '</div>';
      }
    });
  }

  function render() {
    injectCss();
    var root = q('commRoot');
    if (!root || !COMM.data) return;
    var d = COMM.data, s = d.settings || {}, relay = d.relay || {}, email = d.email || {};
    var h = '';
    h += '<div class="cm-head"><div class="cm-title">🔐 Contacts et communication sécurisée</div>' +
      '<div class="cm-sub">Entre clients, vendeurs, livreurs et partenaires, aucun numéro de téléphone personnel n\'est affiché ou transmis. ' +
      'Les appels de livraison passent par le numéro SEN TEW ci-dessous ; les messages et notifications sont filtrés côté serveur ' +
      'et les coordonnées personnelles sont bloquées puis signalées ici.</div></div>';
    h += '<div id="commMsg"></div>';

    h += '<div class="cm-grid">';

    /* Carte 1 : numéro SEN TEW + masquage */
    h += '<div class="cm-card"><h3>📞 Numéro SEN TEW (appels de livraison)</h3>' +
      '<p class="cm-desc">Numéro affiché aux clients, vendeurs et partenaires à la place du numéro personnel. Un appel vers ce numéro doit être renvoyé vers le bon destinataire (service d\'appels masqués, carte suivante). Sans service configuré, ce numéro reste le point de contact SEN TEW.</p>' +
      '<div class="cm-field"><label>Numéro SEN TEW de contact / relais</label><input type="text" id="cmRelayPhone" inputmode="tel" maxlength="24" placeholder="+221 33 800 00 00" value="' + esc2(s.relay_phone || '') + '"><div class="cm-hint">8 à 15 chiffres. Format international conseillé (+221…).</div></div>' +
      '<div class="cm-field"><label>Libellé affiché</label><input type="text" id="cmRelayLabel" maxlength="60" value="' + esc2(s.relay_label || 'Contact sécurisé SEN TEW') + '"></div>' +
      '<div class="cm-inline"><input type="checkbox" id="cmMaskPhones"' + (s.mask_phones ? ' checked' : '') + '><label for="cmMaskPhones" style="text-transform:none;font-size:12px;font-weight:600">Masquer les numéros dans les réponses (vendeur, client, livreur, partenaire)</label></div>' +
      '<div class="cm-inline"><input type="checkbox" id="cmFilterMessages"' + (s.filter_messages ? ' checked' : '') + '><label for="cmFilterMessages" style="text-transform:none;font-size:12px;font-weight:600">Filtrer numéros et e-mails personnels dans les messages et notifications</label></div>' +
      '<div class="cm-field"><label>Mode d\'appel</label><select id="cmRelayMode"><option value="contact"' + (s.relay_mode === 'contact' ? ' selected' : '') + '>Numéro SEN TEW de contact</option><option value="relay"' + (s.relay_mode === 'relay' ? ' selected' : '') + '>Relais masqué (service d\'appels configuré)</option></select></div>' +
      '<div class="cm-field"><label>Fournisseur de relais</label><input type="text" id="cmRelayProvider" maxlength="40" placeholder="ex. twilio_proxy" value="' + esc2(s.relay_provider || '') + '"></div>' +
      '<div class="cm-actions"><button class="cm-btn ok" id="cmSaveBtn" onclick="window.__saveCommSettings()">Enregistrer</button></div>' +
      '<div class="cm-hint" style="margin-top:8px">Dernière modification : ' + esc2(dt(s.updated_at)) + (s.updated_by ? ' par ' + esc2(s.updated_by) : '') + '</div></div>';

    /* Carte 2 : service d'appels masqués */
    h += '<div class="cm-card"><h3>🔀 Service d\'appels masqués (relais)</h3>' +
      '<p class="cm-desc">Pour que le numéro SEN TEW sonne chez le livreur ou le destinataire sans révéler aucun numéro, il faut un service de numéro masqué / relais d\'appels (abonnement téléphonie pro). Le fournisseur et ses clés se saisissent ici, côté serveur uniquement.</p>' +
      '<div class="cm-field"><label>Fournisseur</label><select id="cmRlProvider"><option value="">— à choisir —</option>' +
      ['twilio_proxy|Twilio Proxy (numéros masqués)',
       'orange_business|Orange Business – numéro masqué Sénégal',
       'africastalking|Africa\'s Talking – Voice / relais',
       'autre|Autre fournisseur (webhook)'].map(function (o) { var p = o.split('|'); return '<option value="' + p[0] + '"' + ((relay.provider && (relay.provider.value || relay.provider) === p[0]) ? ' selected' : '') + '>' + p[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="cm-field"><label>Clé d\'API (Account SID / clé)</label><input type="password" id="cmRlKey" autocomplete="new-password" placeholder="' + (relay.api_key && relay.api_key.configured ? 'Clé enregistrée ••••' + esc2(((relay.api_key || {}).hint || '').replace(/^••••/, '')) + ' — laisser vide pour conserver' : 'À saisir (côté serveur uniquement)') + '"></div>' +
      '<div class="cm-field"><label>Secret / jeton du fournisseur</label><input type="password" id="cmRlSecret" autocomplete="new-password" placeholder="' + (relay.api_secret && relay.api_secret.configured ? 'Secret enregistré ••••' + esc2(((relay.api_secret || {}).hint || '').replace(/^••••/, '')) + ' — laisser vide pour conserver' : 'À saisir (côté serveur uniquement)') + '"></div>' +
      '<div class="cm-field"><label>Numéro d\'entrée fournisseur</label><input type="text" id="cmRlFrom" placeholder="+221…" value="' + esc2((relay.from_number && relay.from_number.value) || '') + '"></div>' +
      '<div class="cm-field"><label>Adresse de rappel (webhook)</label><input type="text" id="cmRlHook" placeholder="https://…" value="' + esc2((relay.webhook_url && relay.webhook_url.value) || '') + '"></div>' +
      '<div class="cm-actions"><button class="cm-btn ok" onclick="window.__saveCommService(\'relay\')">Enregistrer le relais</button><button class="cm-btn danger" onclick="window.__resetCommService(\'relay\')">Retirer</button></div>' +
      '<div class="cm-hint" style="margin-top:8px">État : ' + (relay.api_key && relay.api_key.configured ? '<span class="cm-pill ok">Clé enregistrée</span>' : '<span class="cm-pill neutre">Non configuré</span>') + (d.relay_active ? ' · actif' : '') + '</div></div>';

    /* Carte 3 : e-mails de commande */
    h += '<div class="cm-card"><h3>✉️ E-mails de commande (file d\'envoi)</h3>' +
      '<p class="cm-desc">Les e-mails de confirmation, d\'expédition, de livraison et de remboursement sont préparés côté serveur pour le bon destinataire (client, vendeur) sans aucune coordonnée personnelle de tiers. Bouton « Envoyer » pour les remettre au service d\'envoi.</p>' +
      '<div class="cm-hint" style="margin-bottom:8px">Passerelle réseau serveur (pg_net) : ' + (d.pg_net ? '<span class="cm-pill ok">disponible</span>' : '<span class="cm-pill ko">à activer dans Supabase</span>') + '</div>' +
      '<div class="cm-field"><label>Service ID</label><input type="text" id="cmEmSvc" placeholder="ex. service_xxxxxxx" value="' + esc2((email.service_id && email.service_id.value) || '') + '"></div>' +
      '<div class="cm-field"><label>Template ID</label><input type="text" id="cmEmTpl" placeholder="ex. template_xxxxxxx" value="' + esc2((email.template_id && email.template_id.value) || '') + '"></div>' +
      '<div class="cm-field"><label>Public Key</label><input type="text" id="cmEmPub" placeholder="clé publique du service e-mail" value="' + esc2((email.public_key && email.public_key.value) || '') + '"></div>' +
      '<div class="cm-field"><label>Private Key (secrète)</label><input type="password" id="cmEmPriv" autocomplete="new-password" placeholder="' + (email.private_key && email.private_key.configured ? 'Clé enregistrée ••••' + esc2(((email.private_key || {}).hint || '').replace(/^••••/, '')) + ' — laisser vide pour conserver' : 'À saisir (côté serveur uniquement)') + '"></div>' +
      '<div class="cm-actions"><button class="cm-btn ok" onclick="window.__saveCommService(\'email\')">Enregistrer l\'e-mail</button><button class="cm-btn" onclick="window.__sendCommEmails()">Envoyer les e-mails en attente</button><button class="cm-btn danger" onclick="window.__resetCommService(\'email\')">Retirer</button></div>' +
      '<div class="cm-hint" style="margin-top:8px">En attente : <b>' + esc2(d.outbox_pending) + '</b> · Envoyés : <b>' + esc2(d.outbox_sent) + '</b> · Échecs : <b>' + esc2(d.outbox_failed) + '</b></div></div>';

    h += '</div>';

    /* Journal + file d'e-mails */
    h += '<div class="cm-sec">⛔ Journal des coordonnées personnelles bloquées <span class="cm-pill ' + (d.violations_count ? 'warn' : 'neutre') + '">' + esc2(d.violations_count) + ' au total · ' + esc2(d.violations_24h) + ' sur 24 h</span></div>';
    if (!COMM.violations.length) {
      h += '<div class="cm-empty">Aucun numéro ni e-mail personnel bloqué pour le moment.</div>';
    } else {
      h += '<div class="cm-card cm-scroll"><table class="cm-table"><thead><tr><th>Date</th><th>Auteur</th><th>Contexte</th><th>Type</th><th>Extrait (filtré)</th></tr></thead><tbody>';
      COMM.violations.forEach(function (v) {
        h += '<tr><td>' + esc2(dt(v.created_at)) + '</td><td>' + esc2(v.actor_email || '—') + '<br><span class="cm-hint">' + esc2(v.actor_role || '') + '</span></td><td>' + esc2(v.context || '') + (v.order_id ? '<br><span class="cm-hint">commande ' + esc2(String(v.order_id).slice(0, 8)) + '</span>' : '') + '</td><td><span class="cm-pill warn">' + esc2(v.kind || '') + '</span></td><td>' + esc2(v.excerpt || '') + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }

    h += '<div class="cm-sec">✉️ File d\'envoi des e-mails de commande</div>';
    if (!COMM.outbox.length) {
      h += '<div class="cm-empty">Aucun e-mail dans la file pour le moment.</div>';
    } else {
      h += '<div class="cm-card cm-scroll"><table class="cm-table"><thead><tr><th>Date</th><th>Type</th><th>Destinataire</th><th>Objet</th><th>Statut</th><th></th></tr></thead><tbody>';
      COMM.outbox.forEach(function (e) {
        var cls = e.status === 'sent' ? 'ok' : (e.status === 'failed' ? 'ko' : 'warn');
        h += '<tr><td>' + esc2(dt(e.created_at)) + '</td><td>' + esc2(e.kind || '') + '</td><td>' + esc2(e.to_email || '') + '<br><span class="cm-hint">' + esc2(e.to_role || '') + '</span></td><td>' + esc2(e.subject || '') + (e.error ? '<br><span class="cm-hint" style="color:#a02a1c">' + esc2(e.error) + '</span>' : '') + '</td><td><span class="cm-pill ' + cls + '">' + esc2(e.status) + '</span>' + (e.sent_at ? '<br><span class="cm-hint">' + esc2(dt(e.sent_at)) + '</span>' : '') + '</td><td>' + (e.status === 'failed' ? '<button class="cm-btn" onclick="window.__retryCommEmail(\'' + esc2(e.id) + '\')">Réessayer</button>' : '') + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }

    root.innerHTML = h;
  }

  window.renderComm = function () {
    injectCss();
    var root = q('commRoot');
    if (root && !COMM.data) root.innerHTML = '<div class="cm-empty">Chargement des réglages de communication…</div>';
    return load();
  };

  window.__saveCommSettings = function () {
    var btn = q('cmSaveBtn');
    if (btn) btn.disabled = true;
    var args = {
      p_relay_phone: (q('cmRelayPhone') || {}).value || '',
      p_relay_label: (q('cmRelayLabel') || {}).value || '',
      p_mask_phones: !!(q('cmMaskPhones') || {}).checked,
      p_filter_messages: !!(q('cmFilterMessages') || {}).checked,
      p_relay_mode: (q('cmRelayMode') || {}).value || 'contact',
      p_relay_provider: (q('cmRelayProvider') || {}).value || ''
    };
    call('sentew_admin_comm_settings_save', args).then(function (r) {
      COMM.data = r;
      render();
      msg('Réglages de communication enregistrés.', 'ok');
      toast2('✅ Réglages enregistrés');
    }).catch(function (e) {
      if (btn) btn.disabled = false;
      msg(String(e && e.message || e), 'err');
    });
  };

  window.__saveCommService = function (service) {
    var cfg = {};
    var active = true;
    if (service === 'relay') {
      cfg.provider = (q('cmRlProvider') || {}).value || '';
      cfg.api_key = (q('cmRlKey') || {}).value || '';
      cfg.api_secret = (q('cmRlSecret') || {}).value || '';
      cfg.from_number = (q('cmRlFrom') || {}).value || '';
      cfg.webhook_url = (q('cmRlHook') || {}).value || '';
      if (!cfg.provider) { msg('Choisis le fournisseur du service d\'appels masqués.', 'err'); return; }
      active = true;
    } else {
      cfg.service_id = (q('cmEmSvc') || {}).value || '';
      cfg.template_id = (q('cmEmTpl') || {}).value || '';
      cfg.public_key = (q('cmEmPub') || {}).value || '';
      cfg.private_key = (q('cmEmPriv') || {}).value || '';
      if (!cfg.service_id || !cfg.template_id || !cfg.public_key) { msg('Service ID, Template ID et Public Key sont nécessaires pour le service e-mail.', 'err'); return; }
    }
    call('sentew_admin_comm_service_save', { p_service: service, p_config: cfg, p_active: active }).then(function (r) {
      COMM.data = r;
      render();
      msg(service === 'relay' ? 'Service d\'appels masqués enregistré (clés stockées côté serveur).' : 'Service e-mail enregistré (clé privée stockée côté serveur).', 'ok');
      toast2('✅ Enregistré');
    }).catch(function (e) { msg(String(e && e.message || e), 'err'); });
  };

  window.__resetCommService = function (service) {
    if (!confirm('Retirer la configuration du service ' + (service === 'relay' ? 'd\'appels masqués' : 'e-mail') + ' ?')) return;
    call('sentew_admin_comm_service_reset', { p_service: service }).then(function (r) {
      COMM.data = r;
      render();
      msg('Configuration retirée.', 'ok');
    }).catch(function (e) { msg(String(e && e.message || e), 'err'); });
  };

  window.__sendCommEmails = function () {
    msg('Envoi des e-mails en attente…', 'info');
    call('sentew_email_send_pending', { p_limit: 20 }).then(function (r) {
      return call('sentew_email_collect').then(function (c) {
        return call('sentew_admin_email_outbox_list', { p_limit: 80 }).then(function (ob) {
          COMM.outbox = (ob && ob.emails) || [];
          return call('sentew_admin_comm_settings_get').then(function (st) {
            COMM.data = st;
            render();
            var txt = (r && r.message) || '';
            if (c && (c.sent || c.failed)) txt += ' · résultat : ' + (c.sent || 0) + ' envoyé(s), ' + (c.failed || 0) + ' échec(s).';
            msg(txt || 'Traitement terminé.', (r && r.ok === false) ? 'err' : 'ok');
          });
        });
      });
    }).catch(function (e) { msg(String(e && e.message || e), 'err'); });
  };

  window.__retryCommEmail = function (id) {
    call('sentew_admin_email_outbox_retry', { p_id: id }).then(function () {
      return load().then(function () { msg('E-mail remis en attente d\'envoi.', 'ok'); });
    }).catch(function (e) { msg(String(e && e.message || e), 'err'); });
  };
})();
