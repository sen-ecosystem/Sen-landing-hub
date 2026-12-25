/* SEN TEW — Admin : bons promo et portefeuille (crédits, recharges, retraits).
   Tous les calculs et décisions sont validés par le serveur (RPC sécurisées). */
(function () {
  'use strict';
  var STATE = { promos: [], ops: [], walletFilter: '', busy: '' };

  function q(id) { return document.getElementById(id); }
  function esc2(s) { return (typeof esc === 'function') ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast2(m) { if (typeof toast === 'function') toast(m); }
  function n2(x) { return Number(x || 0); }
  function money(x) { return (typeof fmtN === 'function' ? fmtN(x) : String(Math.round(n2(x)))) + ' F'; }
  function dt(x) {
    if (!x) return '—';
    try { return new Date(x).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); } catch (e) { return '—'; }
  }

  function injectCss() {
    if (q('opsCss')) return;
    var s = document.createElement('style');
    s.id = 'opsCss';
    s.textContent =
      '.ops-head{margin:6px 0 12px}.ops-title{font-size:18px;font-weight:900;color:#0a1f17}' +
      '.ops-sub{font-size:12px;color:#5b7a70;line-height:1.55;max-width:820px;margin-top:4px}' +
      '.ops-card{background:#fff;border-radius:16px;padding:15px 16px;box-shadow:0 2px 10px rgba(10,31,23,.06);border:1px solid #e6ede9;margin-bottom:12px;min-width:0}' +
      '.ops-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:9px;margin-top:8px}' +
      '.ops-field label{display:block;font-size:10px;font-weight:800;color:#5b7a70;text-transform:uppercase;letter-spacing:.4px;margin-bottom:4px}' +
      '.ops-field input,.ops-field select{width:100%;box-sizing:border-box;padding:9px 10px;border:1.5px solid #d4ddd8;border-radius:10px;font-size:12.5px;font-family:inherit;background:#fff;color:#0a1f17}' +
      '.ops-row{display:flex;align-items:flex-start;gap:10px;flex-wrap:wrap}' +
      '.ops-row .grow{flex:1;min-width:160px}.ops-nm{font-size:13.5px;font-weight:900;color:#0a1f17;overflow-wrap:anywhere}' +
      '.ops-meta{font-size:11.5px;color:#5b7a70;line-height:1.5;margin-top:2px;overflow-wrap:anywhere}' +
      '.ops-amt{font-size:14px;font-weight:900;white-space:nowrap}' +
      '.ops-amt.pos{color:#0f6b4e}.ops-amt.neg{color:#c0392b}.ops-amt.off{opacity:.5;text-decoration:line-through}' +
      '.ops-acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}' +
      '.ops-btn{border:none;border-radius:10px;padding:8px 12px;font-size:11.5px;font-weight:800;cursor:pointer;font-family:inherit}' +
      '.ops-btn.ok{background:#0f6b4e;color:#fff}.ops-btn.danger{background:#fdecec;color:#c0392b}.ops-btn.plain{background:#f0f3f2;color:#12312a}' +
      '.ops-pill{display:inline-block;font-size:10px;font-weight:900;padding:3px 9px;border-radius:99px;text-transform:uppercase;letter-spacing:.3px}' +
      '.ops-pill.actif{background:#eafaf1;color:#0f6b4e}.ops-pill.attente{background:#fff4e0;color:#b07a1f}.ops-pill.refuse{background:#fdecec;color:#c0392b}.ops-pill.inactif{background:#f0f3f2;color:#5b7a70}' +
      '.ops-filter{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 12px}' +
      '.ops-filter button{border:1.5px solid #d4ddd8;background:#fff;color:#12312a;border-radius:99px;padding:6px 12px;font-size:11.5px;font-weight:800;cursor:pointer;font-family:inherit}' +
      '.ops-filter button.on{background:#0f6b4e;border-color:#0f6b4e;color:#fff}';
    document.head.appendChild(s);
  }

  function failMsg(r) {
    if (r && r.__err) return String(r.__err).replace(/^[^:]+: /, '');
    if (r && (r.message || r.error)) return r.message || r.error;
    return 'Erreur serveur';
  }
  function call(fn, args) {
    return Promise.resolve(rpc(fn, args || {})).then(function (r) {
      if (r && r.__err) {
        var m = String(r.__err);
        if (/Could not find the function|schema cache/i.test(m)) {
          throw new Error('SQL non exécuté : lance le script « Correctif Supabase - portefeuille fidelite abonnements parrainage et bons promo.sql ».');
        }
        throw new Error(m.replace(/^[^:]+: /, ''));
      }
      if (r && r.ok === false) {
        if (r.error === 'session_admin' || r.error === 'session') throw new Error(r.message || 'Session administrateur requise.');
      }
      return r;
    });
  }

  /* ============================ BONS PROMO ============================ */
  function promoValue(p) {
    if (p.kind === 'pourcentage') return n2(p.value) + ' %';
    if (p.kind === 'livraison') return 'Livraison offerte';
    return money(p.value);
  }
  function promoStatus(p) {
    if (!p.active) return '<span class="ops-pill inactif">désactivé</span>';
    if (p.expires_at && new Date(p.expires_at).getTime() <= Date.now()) return '<span class="ops-pill inactif">expiré</span>';
    if (p.max_uses && n2(p.used_count) >= n2(p.max_uses)) return '<span class="ops-pill attente">épuisé</span>';
    return '<span class="ops-pill actif">actif</span>';
  }
  window.renderAdminPromos = function () {
    injectCss();
    var el = q('promos'); if (!el) return;
    el.innerHTML = '<div class="loading">Chargement des bons promo…</div>';
    call('sentew_admin_promo_list', {}).then(function (res) {
      STATE.promos = (res && Array.isArray(res.promos)) ? res.promos : [];
      drawPromos();
    }).catch(function (e) {
      el.innerHTML = '<div class="empty">Bons promo indisponibles : ' + esc2(e.message || e) + '</div>';
    });
  };
  function drawPromos() {
    var el = q('promos'); if (!el) return;
    var list = STATE.promos || [];
    var actifs = list.filter(function (p) { return p.active && !(p.expires_at && new Date(p.expires_at).getTime() <= Date.now()); });
    var uses = list.reduce(function (t, p) { return t + n2(p.uses_count || p.used_count); }, 0);
    var remise = list.reduce(function (t, p) { return t + n2(p.total_discount); }, 0);
    var h = '<div class="ops-head"><div class="ops-title">Bons promo</div>' +
      '<div class="ops-sub">Codes créés par l\'administration (valables sur tout le panier) et par les vendeurs (valables sur les articles de leur boutique). Le serveur valide chaque code au panier : échéance, minimum d\'achat, limite d\'utilisation et usage par client. Aucun code n\'est lu directement par le navigateur.</div></div>' +
      '<div class="kpis">' +
        '<div class="kpi"><div class="kv">' + list.length + '</div><div class="kl">Codes au total</div></div>' +
        '<div class="kpi blue"><div class="kv">' + actifs.length + '</div><div class="kl">Codes actifs</div></div>' +
        '<div class="kpi money"><div class="kv">' + (typeof fmtN === 'function' ? fmtN(uses) : uses) + '</div><div class="kl">Utilisations</div></div>' +
        '<div class="kpi warn"><div class="kv">' + money(remise) + '</div><div class="kl">Remises accordées</div></div>' +
      '</div>' +
      '<div class="ops-card"><div class="ops-nm">Créer un code promo global</div>' +
        '<div class="ops-form">' +
          '<div class="ops-field"><label>Code</label><input id="opCode" maxlength="20" placeholder="EX. SENTEW10" style="text-transform:uppercase"></div>' +
          '<div class="ops-field"><label>Libellé (optionnel)</label><input id="opLabel" maxlength="60" placeholder="Ex. Offre de fête"></div>' +
          '<div class="ops-field"><label>Type</label><select id="opKind"><option value="pourcentage">Pourcentage (%)</option><option value="montant">Montant (F)</option><option value="livraison">Livraison offerte</option></select></div>' +
          '<div class="ops-field"><label>Valeur</label><input id="opValue" type="number" min="0" inputmode="numeric" placeholder="10"></div>' +
          '<div class="ops-field"><label>Minimum d\'achat (F)</label><input id="opMin" type="number" min="0" inputmode="numeric" placeholder="0"></div>' +
          '<div class="ops-field"><label>Limite d\'utilisations</label><input id="opMax" type="number" min="1" inputmode="numeric" placeholder="illimité"></div>' +
          '<div class="ops-field"><label>Par client</label><input id="opPer" type="number" min="1" max="10" value="1"></div>' +
          '<div class="ops-field"><label>Échéance</label><input id="opExp" type="date"></div>' +
        '</div>' +
        '<div class="ops-acts"><button class="ops-btn ok" onclick="opsPromoCreate()"><i data-lucide="plus"></i> Créer le code</button></div>' +
      '</div>';
    if (!list.length) {
      h += '<div class="ops-card" style="text-align:center;color:#5b7a70;font-size:12.5px">Aucun code promo enregistré pour le moment.</div>';
    } else {
      h += list.map(function (p) {
        var scope = p.vendor_id ? 'Boutique : ' + esc2(p.shop_name || '—') : 'Global (tout le panier)';
        var lim = p.max_uses ? (n2(p.used_count) + ' / ' + n2(p.max_uses) + ' utilisations') : (n2(p.used_count) + ' utilisation(s)');
        var min = n2(p.min_order) > 0 ? (' · dès ' + money(p.min_order) + ' d\'achat') : '';
        var per = ' · max ' + n2(p.max_per_user || 1) + '/client';
        var exp = p.expires_at ? (' · jusqu\'au ' + dt(p.expires_at)) : ' · sans échéance';
        return '<div class="ops-card"><div class="ops-row">' +
          '<div class="grow"><div class="ops-nm">' + esc2(p.code) + ' — ' + esc2(promoValue(p)) + ' ' + promoStatus(p) + '</div>' +
          '<div class="ops-meta">' + scope + (p.label ? ' · ' + esc2(p.label) : '') + '</div>' +
          '<div class="ops-meta">' + lim + min + per + exp + '</div>' +
          (n2(p.total_discount) > 0 ? '<div class="ops-meta">Remises accordées : <b>' + money(p.total_discount) + '</b></div>' : '') +
          '</div></div>' +
          '<div class="ops-acts">' +
            '<button class="ops-btn plain" onclick="opsPromoToggle(\'' + esc2(String(p.id)) + '\',' + (p.active ? 'false' : 'true') + ')">' + (p.active ? 'Désactiver' : 'Réactiver') + '</button>' +
            (n2(p.used_count) === 0 && n2(p.uses_count) === 0 ? '<button class="ops-btn danger" onclick="opsPromoDelete(\'' + esc2(String(p.id)) + '\')">Supprimer</button>' : '') +
          '</div></div>';
      }).join('');
    }
    el.innerHTML = h;
    if (window.lucide) lucide.createIcons();
  }
  window.opsPromoCreate = function () {
    var code = (q('opCode').value || '').trim().toUpperCase();
    var label = (q('opLabel').value || '').trim();
    var kind = q('opKind').value;
    var value = n2(q('opValue').value);
    var minOrder = n2(q('opMin').value);
    var maxRaw = (q('opMax').value || '').trim();
    var maxUses = maxRaw ? Number(maxRaw) : null;
    var per = n2(q('opPer').value) || 1;
    var expRaw = (q('opExp').value || '').trim();
    var expIso = expRaw ? new Date(expRaw + 'T23:59:59').toISOString() : null;
    if (code.length < 4) { toast2('❌ Code : 4 caractères minimum'); return; }
    if (kind === 'livraison') value = 0;
    else if (!(value > 0)) { toast2('❌ Indique une valeur de réduction'); return; }
    call('sentew_admin_promo_create', {
      p_code: code, p_kind: kind, p_value: value, p_min_order: minOrder,
      p_max_uses: maxUses, p_max_per_user: per, p_expires_at: expIso, p_label: label || null
    }).then(function (r) {
      if (r && r.ok) { toast2('✅ ' + (r.message || 'Code créé')); window.renderAdminPromos(); }
      else toast2('❌ ' + failMsg(r));
    }).catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };
  window.opsPromoToggle = function (id, active) {
    call('sentew_admin_promo_set_active', { p_id: id, p_active: !!active }).then(function (r) {
      if (r && r.ok) { toast2(active ? '✅ Code activé' : 'Code désactivé'); window.renderAdminPromos(); }
      else toast2('❌ ' + failMsg(r));
    }).catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };
  window.opsPromoDelete = function (id) {
    if (!confirm('Supprimer ce code promo ?')) return;
    call('sentew_admin_promo_delete', { p_id: id }).then(function (r) {
      if (r && r.ok) { toast2('✅ Code supprimé'); window.renderAdminPromos(); }
      else toast2('❌ ' + failMsg(r));
    }).catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };

  /* ============================ PORTEFEUILLE ============================ */
  var KIND_LABEL = { recharge: 'Recharge', retrait: 'Retrait', credit: 'Crédit', debit: 'Débit', remboursement: 'Remboursement', parrainage: 'Parrainage' };
  var STATUS_PILL = { en_attente: '<span class="ops-pill attente">en attente</span>', valide: '<span class="ops-pill actif">validée</span>', refuse: '<span class="ops-pill refuse">refusée</span>' };
  var METHOD_LABEL = { mobile_money: 'Mobile Money', carte: 'Carte bancaire', virement: 'Virement' };
  function methodLabel(m) { if (!m) return ''; return METHOD_LABEL[m] || (String(m).indexOf('money') >= 0 ? 'Mobile Money' : String(m)); }

  window.renderAdminWallet = function () {
    injectCss();
    var el = q('portefeuille'); if (!el) return;
    el.innerHTML = '<div class="loading">Chargement du portefeuille…</div>';
    call('sentew_admin_wallet_ops', { p_status: STATE.walletFilter || null }).then(function (res) {
      STATE.ops = (res && Array.isArray(res.operations)) ? res.operations : [];
      drawWallet();
      refreshWalletBadge();
    }).catch(function (e) {
      el.innerHTML = '<div class="empty">Portefeuille indisponible : ' + esc2(e.message || e) + '</div>';
    });
  };
  function refreshWalletBadge() {
    call('sentew_admin_wallet_ops', { p_status: 'en_attente' }).then(function (r) {
      var n = (r && Array.isArray(r.operations)) ? r.operations.length : 0;
      if (typeof setBadge === 'function') setBadge('nbWallet', n);
    }).catch(function () {});
  }
  var PENDING_OPS = [];
  function drawWallet() {
    var el = q('portefeuille'); if (!el) return;
    var all = STATE.ops || [];
    var pend = all.filter(function (o) { return o.status === 'en_attente'; });
    var pIn = pend.filter(function (o) { return o.kind === 'recharge' || o.kind === 'credit'; }).reduce(function (t, o) { return t + n2(o.amount); }, 0);
    var pOut = pend.filter(function (o) { return o.kind === 'retrait' || o.kind === 'debit'; }).reduce(function (t, o) { return t + n2(o.amount); }, 0);
    var filters = [['', 'Toutes'], ['en_attente', 'En attente'], ['valide', 'Validées'], ['refuse', 'Refusées']];
    var h = '<div class="ops-head"><div class="ops-title">Portefeuille client</div>' +
      '<div class="ops-sub">Recharges (créditées après validation), retraits (montant bloqué à la demande, remboursé si refusé) et crédits. Le solde de chaque client est tenu par le serveur : aucune recharge ni aucun retrait n\'est modifié côté navigateur.</div></div>' +
      '<div class="kpis">' +
        '<div class="kpi"><div class="kv">' + pend.length + '</div><div class="kl">Opérations en attente</div></div>' +
        '<div class="kpi blue"><div class="kv">' + money(pIn) + '</div><div class="kl">Recharges à valider</div></div>' +
        '<div class="kpi warn"><div class="kv">' + money(pOut) + '</div><div class="kl">Retraits à payer</div></div>' +
        '<div class="kpi money"><div class="kv">' + all.length + '</div><div class="kl">Opérations affichées</div></div>' +
      '</div>' +
      '<div class="ops-card"><div class="ops-nm">Créditer un client (geste commercial, remboursement)</div>' +
        '<div class="ops-form">' +
          '<div class="ops-field"><label>E-mail du client</label><input id="wcEmail" type="email" placeholder="client@exemple.com"></div>' +
          '<div class="ops-field"><label>Montant (FCFA)</label><input id="wcAmount" type="number" min="1" inputmode="numeric" placeholder="1000"></div>' +
          '<div class="ops-field"><label>Motif</label><input id="wcReason" maxlength="120" placeholder="Geste commercial"></div>' +
        '</div>' +
        '<div class="ops-acts"><button class="ops-btn ok" onclick="opsWalletCredit()"><i data-lucide="plus"></i> Créditer le portefeuille</button></div>' +
      '</div>' +
      '<div class="ops-filter">' + filters.map(function (f) {
          return '<button class="' + (STATE.walletFilter === f[0] ? 'on' : '') + '" onclick="opsWalletFilter(\'' + f[0] + '\')">' + f[1] + '</button>';
        }).join('') + '</div>';
    if (!all.length) {
      h += '<div class="ops-card" style="text-align:center;color:#5b7a70;font-size:12.5px">Aucune opération pour ce filtre.</div>';
    } else {
      h += all.map(function (o) {
        var pos = ['recharge', 'credit', 'remboursement', 'parrainage'].indexOf(o.kind) !== -1;
        var st = o.status || 'en_attente';
        var when = dt(o.created_at) + (o.decided_at ? ' · traitée le ' + dt(o.decided_at) : '');
        var meta = KIND_LABEL[o.kind] || o.kind;
        if (o.method) meta += ' · ' + methodLabel(o.method);
        if (o.destination) meta += ' → ' + esc2(o.destination);
        if (o.decided_by) meta += ' · par ' + esc2(o.decided_by);
        if (o.admin_note) meta += ' · note : ' + esc2(o.admin_note);
        return '<div class="ops-card"><div class="ops-row">' +
          '<div class="grow"><div class="ops-nm">' + esc2(o.user_name || o.user_email || 'Client') + ' ' + (STATUS_PILL[st] || '') + '</div>' +
            '<div class="ops-meta">' + esc2(o.user_email || '') + '</div>' +
            '<div class="ops-meta">' + esc2(o.label || '') + '</div>' +
            '<div class="ops-meta">' + esc2(meta) + ' · ' + when + '</div>' +
          '</div>' +
          '<div class="ops-amt ' + (pos ? 'pos' : 'neg') + (st === 'refuse' ? ' off' : '') + '">' + (pos ? '+' : '−') + ' ' + money(o.amount) + '</div>' +
          '</div>' +
          (st === 'en_attente'
            ? '<div class="ops-acts"><button class="ops-btn ok" onclick="opsWalletDecide(\'' + esc2(String(o.id)) + '\',\'valide\')"><i data-lucide="check"></i> ' + (o.kind === 'retrait' ? 'Marquer payé' : 'Valider et créditer') + '</button>' +
              '<button class="ops-btn danger" onclick="opsWalletDecide(\'' + esc2(String(o.id)) + '\',\'refuse\')"><i data-lucide="x"></i> Refuser</button></div>'
            : '') +
          '</div>';
      }).join('');
    }
    el.innerHTML = h;
    if (window.lucide) lucide.createIcons();
  }
  window.opsWalletFilter = function (f) { STATE.walletFilter = f || ''; window.renderAdminWallet(); };
  window.opsWalletDecide = function (id, decision) {
    var msg = decision === 'valide' ? 'Valider cette opération ? (recharge : le solde sera crédité ; retrait : le virement est considéré payé)' : 'Refuser cette opération ? (un retrait refusé est recrédité au client)';
    if (!confirm(msg)) return;
    call('sentew_admin_wallet_decide', { p_op_id: id, p_decision: decision, p_note: null }).then(function (r) {
      if (r && r.ok) { toast2(decision === 'valide' ? '✅ Opération validée' : 'Opération refusée'); window.renderAdminWallet(); }
      else toast2('❌ ' + failMsg(r));
    }).catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };
  window.opsWalletCredit = function () {
    var email = (q('wcEmail').value || '').trim().toLowerCase();
    var amount = n2(q('wcAmount').value);
    var reason = (q('wcReason').value || '').trim();
    if (!email || email.indexOf('@') < 1) { toast2('❌ E-mail client invalide'); return; }
    if (!(amount > 0)) { toast2('❌ Montant invalide'); return; }
    call('sentew_admin_wallet_credit', { p_email: email, p_amount: amount, p_reason: reason || null }).then(function (r) {
      if (r && r.ok) { toast2('✅ ' + money(amount) + ' crédités à ' + email); window.renderAdminWallet(); }
      else toast2('❌ ' + failMsg(r));
    }).catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };
})();
