/* SEN TEW — Admin : comptabilite separee par role (grand livre).
   Affiche la ventilation par beneficiaire sans jamais melanger les enveloppes :
   part vendeur (produits), livreur autonome (frais de course), partenaire de
   livraison (frais de course), commission SEN TEW. Chaque ecriture est
   recalculee cote serveur (aucun montant saisi ici). */
(function () {
  'use strict';

  var LG = {
    from: '', to: '', role: '', status: '', search: '',
    ov: null, entries: [], loading: false, err: ''
  };
  window.__ledgerState = LG;

  var ROLE_LABEL = {
    vendeur: 'Vendeur',
    livreur: 'Livreur autonome',
    partenaire: 'Partenaire livraison',
    commission: 'Commission SEN TEW'
  };
  var ROLE_COLOR = {
    vendeur: '#0f6b4e',
    livreur: '#1a56c4',
    partenaire: '#7c3aed',
    commission: '#b07a1f'
  };
  var STATUS_LABEL = { a_payer: 'À payer', paye: 'Payé', annule: 'Annulé' };
  var STATUS_CLASS = { a_payer: 'pending', paye: 'paid', annule: 'cancelled' };
  var PAYS = { client: 'Client', vendeur: 'Vendeur' };
  var MODES = { partenaire: 'Partenaire', autonome: 'Livreur autonome' };

  function q(id) { return document.getElementById(id); }
  function n(x) { return Number(x || 0); }
  function money(x) { return fmtN(Math.round(n(x))) + ' F'; }
  function signed(x) { var v = n(x); return (v < 0 ? '−' : '') + fmtN(Math.abs(Math.round(v))) + ' F'; }
  function iso(d) { return d.toISOString().slice(0, 10); }

  function injectCss() {
    if (q('lgCss')) return;
    var s = document.createElement('style');
    s.id = 'lgCss';
    s.textContent =
      '.lg-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:4px 0 12px}' +
      '.lg-head h2{font-size:17px;font-weight:900;color:#0a1f17;margin-bottom:3px}' +
      '.lg-head p{font-size:12px;color:#5b7a70;line-height:1.45;max-width:640px}' +
      '.lg-period{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin:0 0 12px}' +
      '.lg-field{display:flex;flex-direction:column;gap:4px;min-width:120px;flex:1 1 120px;max-width:220px}' +
      '.lg-field label{font-size:10px;font-weight:800;color:#5b7a70;text-transform:uppercase;letter-spacing:.4px}' +
      '.lg-field input,.lg-field select{width:100%;min-width:0;padding:9px 10px;border:1.5px solid #d4ddd8;border-radius:10px;font-size:12.5px;font-family:inherit;background:#fff;color:#0a1f17}' +
      '.lg-quick{display:flex;gap:6px;flex-wrap:wrap}' +
      '.lg-quick button{border:1.5px solid #d4ddd8;background:#fff;color:#12312a;border-radius:99px;padding:7px 12px;font-size:11.5px;font-weight:800;cursor:pointer}' +
      '.lg-quick button.on{background:#0f6b4e;border-color:#0f6b4e;color:#fff}' +
      '.lg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:12px}' +
      '.lg-card{background:#fff;border-radius:14px;padding:12px 13px;box-shadow:0 2px 8px rgba(10,31,23,.05);border-left:4px solid #0f6b4e;min-width:0}' +
      '.lg-card .lg-k{font-size:10px;font-weight:800;color:#5b7a70;text-transform:uppercase;letter-spacing:.4px;line-height:1.35}' +
      '.lg-card .lg-v{font-size:17px;font-weight:900;color:#0a1f17;margin:4px 0 2px;word-break:break-word}' +
      '.lg-card .lg-s{font-size:10.5px;color:#5b7a70;line-height:1.4}' +
      '.lg-card.total{background:#0a1f17;border-left-color:#c99a4b}' +
      '.lg-card.total .lg-k{color:#9db8af}.lg-card.total .lg-v{color:#fff}.lg-card.total .lg-s{color:#9db8af}' +
      '.lg-sec{font-size:12px;font-weight:900;color:#0a1f17;margin:16px 0 8px;display:flex;align-items:center;gap:6px}' +
      '.lg-sec i{width:15px;height:15px;color:#0f6b4e}' +
      '.lg-role-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:#fff;border-radius:13px;padding:11px 13px;box-shadow:0 2px 8px rgba(10,31,23,.05);margin-bottom:8px;border-left:4px solid #0f6b4e}' +
      '.lg-role-row .lg-nm{font-size:12.5px;font-weight:900;color:#0a1f17;flex:1 1 140px;min-width:0}' +
      '.lg-role-row .lg-amt{font-size:13px;font-weight:900;color:#0a1f17;text-align:right;min-width:90px}' +
      '.lg-role-row .lg-meta{font-size:10.5px;color:#5b7a70;width:100%;line-height:1.45}' +
      '.lg-chip{display:inline-block;font-size:9.5px;font-weight:900;padding:3px 8px;border-radius:99px;text-transform:uppercase;letter-spacing:.4px;color:#fff}' +
      '.lg-entry{background:#fff;border-radius:13px;padding:11px 13px;box-shadow:0 2px 8px rgba(10,31,23,.05);margin-bottom:8px}' +
      '.lg-entry .lg-eh{display:flex;align-items:center;gap:8px;flex-wrap:wrap}' +
      '.lg-entry .lg-ref{font-size:12.5px;font-weight:900;color:#0a1f17;flex:1 1 auto;min-width:0;word-break:break-word}' +
      '.lg-entry .lg-eamt{font-size:13.5px;font-weight:900;margin-left:auto;white-space:nowrap}' +
      '.lg-entry .lg-em{font-size:11px;color:#3d5a50;line-height:1.5;margin-top:4px;word-break:break-word}' +
      '.lg-entry .lg-em b{color:#0a1f17}' +
      '.lg-entry .lg-ef{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px}' +
      '.lg-pill{display:inline-block;font-size:10px;font-weight:900;padding:4px 9px;border-radius:99px;text-transform:uppercase;letter-spacing:.4px}' +
      '.lg-pill.a_payer{background:#fff4e0;color:#b07a1f}' +
      '.lg-pill.paye{background:#eafaf1;color:#0f6b4e}' +
      '.lg-pill.annule{background:#f0f3f2;color:#5b7a70}' +
      '.lg-empty{text-align:center;padding:22px;color:#8ea39c;font-size:12px;background:#fff;border-radius:14px}' +
      '.lg-alert{background:#fff8e6;border:1px solid #f3d48a;color:#7a5600;border-radius:12px;padding:10px 12px;font-size:12px;line-height:1.45;margin-bottom:10px}' +
      '.lg-note{font-size:11px;color:#5b7a70;line-height:1.5;margin:10px 0}' +
      '.lg-legacy-row{display:flex;justify-content:space-between;gap:8px;font-size:11.5px;padding:7px 0;border-bottom:1px solid #f0f3f2;flex-wrap:wrap}' +
      '.lg-legacy-row:last-child{border-bottom:none}' +
      '@media(max-width:520px){.lg-field{max-width:none}.lg-card .lg-v{font-size:15px}.lg-role-row .lg-amt{min-width:0}}';
    document.head.appendChild(s);
  }

  function setFilter(k, v) {
    LG[k] = v || '';
    if (k === 'from' || k === 'to' || k === 'role' || k === 'status') load();
    else renderEntriesOnly();
  }
  window.ledgerSetFilter = setFilter;
  window.ledgerQuick = function (kind) {
    var d = new Date(), f = '';
    if (kind === 'today') { LG.from = iso(d); LG.to = iso(d); }
    else if (kind === 'month') { LG.from = iso(new Date(d.getFullYear(), d.getMonth(), 1)); LG.to = iso(d); }
    else if (kind === '30') { var p = new Date(d.getTime() - 29 * 86400000); LG.from = iso(p); LG.to = iso(d); }
    else { LG.from = ''; LG.to = ''; }
    LG.quick = kind;
    var fi = q('lgFrom'), ti = q('lgTo');
    if (fi) fi.value = LG.from;
    if (ti) ti.value = LG.to;
    renderQuick();
    load();
  };
  function renderQuick() {
    var host = q('lgQuick');
    if (!host) return;
    var opts = [['all', 'Tout'], ['today', "Aujourd'hui"], ['month', 'Ce mois'], ['30', '30 jours']];
    host.innerHTML = opts.map(function (o) {
      return '<button type="button" class="' + (LG.quick === o[0] ? 'on' : '') + '" onclick="ledgerQuick(\'' + o[0] + '\')">' + o[1] + '</button>';
    }).join('');
  }

  window.renderLedger = function () {
    injectCss();
    var root = q('ledgerRoot');
    if (!root) return;
    root.innerHTML =
      '<div class="lg-head">' +
        '<div><h2>Comptabilité par rôle — grand livre</h2>' +
        '<p>L\'argent n\'est jamais cumulé dans un pot commun : chaque commande livrée crée une écriture séparée par bénéficiaire (part vendeur, livreur autonome, partenaire de livraison, commission SEN TEW). Les montants sont recalculés côté serveur depuis la commande et la livraison choisie ; rien n\'est saisi ici.</p></div>' +
        '<div class="lg-quick" style="align-items:center">' +
          '<button type="button" onclick="ledgerRecompute()" style="border-color:#0f6b4e;color:#0f6b4e">↻ Recalculer</button>' +
          '<button type="button" onclick="ledgerExportCsv()">⬇️ Export CSV</button>' +
        '</div>' +
      '</div>' +
      '<div class="lg-period">' +
        '<div class="lg-field"><label for="lgFrom">Du</label><input type="date" id="lgFrom" value="' + (LG.from || '') + '" onchange="ledgerSetFilter(\'from\',this.value)"></div>' +
        '<div class="lg-field"><label for="lgTo">Au</label><input type="date" id="lgTo" value="' + (LG.to || '') + '" onchange="ledgerSetFilter(\'to\',this.value)"></div>' +
        '<div class="lg-field"><label for="lgRole">Rôle</label><select id="lgRole" onchange="ledgerSetFilter(\'role\',this.value)">' +
          '<option value="">Tous les rôles</option><option value="vendeur">Vendeur</option><option value="livreur">Livreur autonome</option><option value="partenaire">Partenaire livraison</option><option value="commission">Commission SEN TEW</option>' +
        '</select></div>' +
        '<div class="lg-field"><label for="lgStatus">Statut</label><select id="lgStatus" onchange="ledgerSetFilter(\'status\',this.value)">' +
          '<option value="">Tous les statuts</option><option value="a_payer">À payer</option><option value="paye">Payé</option><option value="annule">Annulé</option>' +
        '</select></div>' +
        '<div class="lg-field"><label for="lgSearch">Recherche</label><input type="text" id="lgSearch" placeholder="Référence, bénéficiaire…" value="' + esc(LG.search || '') + '" oninput="ledgerSetFilter(\'search\',this.value)"></div>' +
        '<div class="lg-quick" id="lgQuick"></div>' +
      '</div>' +
      '<div id="lgBody"><div class="lg-empty">Chargement du grand livre…</div></div>';
    var r = q('lgRole'); if (r && LG.role) r.value = LG.role;
    var st = q('lgStatus'); if (st && LG.status) st.value = LG.status;
    renderQuick();
    load();
  };

  function load() {
    var body = q('lgBody');
    if (!body) return;
    LG.loading = true;
    var p = { p_from: LG.from || null, p_to: LG.to || null };
    var pe = { p_from: LG.from || null, p_to: LG.to || null, p_role: LG.role || null, p_status: LG.status || null, p_search: LG.search || null, p_limit: 500 };
    Promise.all([rpc('sentew_admin_ledger_overview', p), rpc('sentew_admin_ledger_entries', pe)]).then(function (res) {
      LG.loading = false;
      var ov = res[0], en = res[1];
      var err = '';
      if (ov && ov.__err) err = ov.__err;
      else if (en && en.__err) err = en.__err;
      LG.err = err;
      LG.ov = (ov && ov.ok) ? ov : null;
      LG.entries = arr(en);
      renderBody();
    });
  }
  window.ledgerReload = function () { load(); };

  function renderBody() {
    var body = q('lgBody');
    if (!body) return;
    if (LG.err) {
      body.innerHTML = '<div class="lg-alert"><b>Grand livre indisponible.</b> Le script SQL « Correctif Supabase - comptabilite separee par role.sql » n\'est pas encore exécuté en base, ou la session admin a expiré. Message : ' + esc(LG.err) + '<br><button class="abtn plain" style="margin-top:8px" onclick="ledgerReload()">Réessayer</button></div>';
      return;
    }
    var ov = LG.ov;
    if (!ov) { body.innerHTML = '<div class="lg-empty">Aucune donnée.</div>'; return; }
    var e = ov.encaisse || {}, v = ov.ventilation || {}, t = ov.totals || {};

    var html = '';
    /* --- Encaisse clients --- */
    html += '<div class="lg-sec"><i data-lucide="wallet"></i>Encaissé des clients (commandes livrées sur la période)</div>';
    html += '<div class="lg-grid">' +
      card('Encaissé clients', money(e.total_clients), n(e.commandes) + ' commande(s) livrée(s)', '#0a1f17') +
      card('Ventes produits (brut)', money(e.produits), 'avant commission · remises accordées ' + money(e.remises), '#0f6b4e') +
      card('Frais de livraison encaissés', money(e.livraison_encaissee), 'écart après frais de course : ' + signed(e.ecart_livraison), '#1a56c4') +
      card('Garanties cash', money(e.garanties_cash), 'remboursables si colis conforme', '#5b7a70') +
      '</div>';

    /* --- Ventilation par role --- */
    html += '<div class="lg-sec"><i data-lucide="layers"></i>Ventilation par rôle — chaque enveloppe est séparée</div>';
    var roles = arr(ov.roles);
    html += '<div class="lg-grid">';
    roles.forEach(function (r) {
      html += card(ROLE_LABEL[r.role] || r.role, money(r.du),
        'À reverser ' + money(r.a_payer) + ' · payé ' + money(r.paye) + (n(r.annule) !== 0 ? ' · annulé ' + money(r.annule) : ''),
        ROLE_COLOR[r.role] || '#0f6b4e');
    });
    html += card('Total général (somme des rôles)', money(v.total),
      'vendeur ' + money(v.part_vendeur) + ' + livreur ' + money(v.part_livreur) + ' + partenaire ' + money(v.part_partenaire) + ' + commission ' + money(v.commission),
      '#c99a4b', 'total');
    html += '</div>';

    /* --- Soldes a reverser par beneficiaire --- */
    html += '<div class="lg-sec"><i data-lucide="users"></i>Soldes à reverser par bénéficiaire</div>';
    var ben = arr(ov.beneficiaries);
    var withBal = ben.filter(function (b) { return n(b.a_payer) !== 0 || n(b.du) !== 0; });
    if (!withBal.length) {
      html += '<div class="lg-empty">Aucun bénéficiaire sur la période (aucune commande livrée ou aucun montant dû).</div>';
    } else {
      ['vendeur', 'livreur', 'partenaire'].forEach(function (role) {
        var list = withBal.filter(function (b) { return b.role === role; });
        if (!list.length) return;
        html += '<div style="font-size:11px;font-weight:900;color:#5b7a70;text-transform:uppercase;letter-spacing:.4px;margin:10px 0 6px">' + esc(ROLE_LABEL[role]) + '</div>';
        list.forEach(function (b) {
          html += '<div class="lg-role-row" style="border-left-color:' + (ROLE_COLOR[role] || '#0f6b4e') + '">' +
            '<div class="lg-nm">' + esc(b.name || '—') + '</div>' +
            '<div class="lg-amt">' + money(b.a_payer) + ' <span style="font-size:10px;font-weight:800;color:#b07a1f">à reverser</span></div>' +
            '<div class="lg-meta">' + n(b.entries) + ' écriture(s) · déjà payé ' + money(b.paye) + ' · total dû ' + money(b.du) +
            ' <button class="abtn plain" style="padding:4px 9px;font-size:10.5px;display:inline-flex;margin-left:4px" onclick="ledgerShowBeneficiary(\'' + esc(role) + '\',\'' + esc(String(b.name || '').replace(/'/g, "\\'")) + '\')">Voir les lignes</button></div>' +
          '</div>';
        });
      });
    }

    /* --- Ecritures --- */
    html += '<div class="lg-sec" style="justify-content:space-between"><span style="display:flex;align-items:center;gap:6px"><i data-lucide="book-open"></i>Écritures du grand livre</span>' +
      '<span style="font-size:11px;font-weight:700;color:#5b7a70">' + LG.entries.length + ' ligne(s) · à reverser ' + money(t.a_payer) + ' · payé ' + money(t.paye) + '</span></div>';
    html += '<div id="lgEntries">' + entriesHtml() + '</div>';

    /* --- Anciens reversements (heritage) --- */
    html += legacyHtml();

    body.innerHTML = html;
    if (window.lucide) lucide.createIcons();
  }

  function card(k, val, sub, color, cls) {
    return '<div class="lg-card ' + (cls || '') + '" style="border-left-color:' + (color || '#0f6b4e') + '">' +
      '<div class="lg-k">' + esc(k) + '</div><div class="lg-v">' + esc(val) + '</div><div class="lg-s">' + esc(sub || '') + '</div></div>';
  }

  function entriesHtml() {
    var list = LG.entries || [];
    if (!list.length) return '<div class="lg-empty">Aucune écriture pour ces filtres.</div>';
    return list.map(function (en) {
      var role = en.role || '';
      var annul = en.entry_kind === 'annulation';
      var amtColor = n(en.amount) < 0 ? '#c0392b' : (en.status === 'annule' ? '#8ea39c' : '#0a1f17');
      var h = '<div class="lg-entry">' +
        '<div class="lg-eh">' +
          '<span class="lg-chip" style="background:' + (ROLE_COLOR[role] || '#0f6b4e') + '">' + esc(ROLE_LABEL[role] || role) + '</span>' +
          '<span class="lg-ref">' + esc(en.order_ref || ('CMD-' + String(en.order_id || '').slice(0, 8))) + '</span>' +
          '<span class="lg-eamt" style="color:' + amtColor + '">' + signed(en.amount) + '</span>' +
        '</div>' +
        '<div class="lg-em">' +
          '<b>' + esc(en.beneficiary_name || 'SEN TEW') + '</b> · payé par ' + esc(PAYS[en.payer] || en.payer || '—') +
          (en.delivery_mode ? ' · livraison : ' + esc(MODES[en.delivery_mode] || en.delivery_mode) : '') +
          (annul ? ' · <b style="color:#c0392b">régularisation (à récupérer)</b>' : '') +
        '</div>' +
        '<div class="lg-em">Le ' + esc(fmtDate(en.occurred_at)) +
          (en.status === 'paye' ? ' · payé le ' + esc(fmtDate(en.paid_at)) + ' par ' + esc(en.paid_by || 'admin') +
            (en.payment_method ? ' (' + esc(en.payment_method) + (en.payment_ref ? ' · réf. ' + esc(en.payment_ref) : '') + ')' : '') : '') +
          (en.status === 'annule' && en.reason ? ' · ' + esc(en.reason) : '') +
        '</div>' +
        '<div class="lg-ef">' +
          '<span class="lg-pill ' + (STATUS_CLASS[en.status] || 'pending') + '">' + esc(STATUS_LABEL[en.status] || en.status) + '</span>' +
          (en.status === 'a_payer' ? '<button class="abtn ok" style="padding:6px 11px;font-size:11px" onclick="ledgerOpenPay(\'' + esc(en.id) + '\')"><i data-lucide="banknote"></i>Marquer payé</button>' : '') +
        '</div>' +
      '</div>';
      return h;
    }).join('');
  }

  function renderEntriesOnly() {
    var host = q('lgEntries');
    if (host) host.innerHTML = entriesHtml();
    if (window.lucide) lucide.createIcons();
  }

  window.ledgerShowBeneficiary = function (role, name) {
    LG.role = role; LG.search = name;
    var r = q('lgRole'); if (r) r.value = role;
    var s = q('lgSearch'); if (s) s.value = name;
    load();
  };

  /* --- Marquer paye : une seule ecriture a la fois --- */
  window.ledgerOpenPay = function (entryId) {
    var en = (LG.entries || []).filter(function (x) { return String(x.id) === String(entryId); })[0];
    if (!en) return;
    var sheet = q('sheet'), modal = q('modal');
    if (!sheet || !modal) return;
    sheet.innerHTML =
      '<h3>Marquer payé — ' + esc(ROLE_LABEL[en.role] || en.role) + '</h3>' +
      '<p style="font-size:12px;color:#5b7a70;line-height:1.5;margin:4px 0 10px">' +
        '<b>' + esc(en.beneficiary_name || 'SEN TEW') + '</b> · commande ' + esc(en.order_ref || '') + ' · montant <b>' + signed(en.amount) + '</b>' +
        (en.entry_kind === 'annulation' ? '<br>Écriture de régularisation (montant à récupérer).' : '') +
      '</p>' +
      '<label class="lb">Moyen de paiement</label>' +
      '<select class="sin" id="lgPayMethod">' +
        '<option value="Mobile Money">Mobile Money</option>' +
        '<option value="Virement bancaire">Virement bancaire</option>' +
        '<option value="Espèces">Espèces</option>' +
        '<option value="Autre">Autre</option>' +
      '</select>' +
      '<label class="lb">Référence (facultatif)</label>' +
      '<input class="sin" id="lgPayRef" placeholder="N° transaction, bordereau…">' +
      '<div class="actions" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
        '<button class="abtn ok" onclick="ledgerConfirmPay(\'' + esc(en.id) + '\')"><i data-lucide="check"></i>Confirmer le paiement</button>' +
        '<button class="abtn plain" onclick="closeModal()">Annuler</button>' +
      '</div>';
    modal.classList.add('on');
    if (window.lucide) lucide.createIcons();
  };

  window.ledgerConfirmPay = function (entryId) {
    var m = q('lgPayMethod'), ref = q('lgPayRef');
    var method = m ? m.value : 'Mobile Money';
    var reference = ref ? ref.value.trim() : '';
    rpc('sentew_admin_ledger_mark_paid', { p_entry_id: entryId, p_method: method, p_ref: reference || null }).then(function (r) {
      if (!r || r.__err || !r.ok) {
        toast('❌ ' + ((r && (r.message || r.__err || r.error)) || 'Paiement refusé'));
        return;
      }
      toast(r.already ? 'Déjà payé ✅' : 'Paiement enregistré ✅');
      closeModal();
      load();
    });
  };

  window.ledgerRecompute = function () {
    toast('Recalcul du grand livre…');
    rpc('sentew_admin_ledger_recompute', {}).then(function (r) {
      if (!r || r.__err || !r.ok) { toast('❌ ' + ((r && (r.message || r.__err || r.error)) || 'Recalcul refusé')); return; }
      toast('Grand livre recalculé : ' + n(r.orders) + ' commande(s) ✅');
      load();
    });
  };

  window.ledgerExportCsv = function () {
    if (typeof dlCSV !== 'function') return;
    var rows = [['date', 'reference', 'role', 'beneficiaire', 'payeur', 'mode_livraison', 'type', 'montant_FCFA', 'statut', 'paye_le', 'paye_par', 'moyen', 'reference_paiement', 'motif']];
    (LG.entries || []).forEach(function (en) {
      rows.push([
        String(en.occurred_at || '').slice(0, 10), en.order_ref || '', ROLE_LABEL[en.role] || en.role,
        en.beneficiary_name || '', PAYS[en.payer] || en.payer || '', MODES[en.delivery_mode] || en.delivery_mode || '',
        en.entry_kind === 'annulation' ? 'regularisation' : 'part', n(en.amount),
        STATUS_LABEL[en.status] || en.status,
        en.paid_at ? String(en.paid_at).slice(0, 10) : '', en.paid_by || '', en.payment_method || '', en.payment_ref || '', en.reason || ''
      ]);
    });
    dlCSV('sentew-grand-livre-' + iso(new Date()) + '.csv', rows);
    toast('Export du grand livre téléchargé ⬇️');
  };

  function legacyHtml() {
    var p = (window.DATA && Array.isArray(window.DATA.payouts)) ? window.DATA.payouts : [];
    if (!p.length) return '';
    var rows = p.slice(0, 12).map(function (x) {
      return '<div class="lg-legacy-row"><span><b>' + esc(x.recipient_name || x.recipient_email || '—') + '</b> · ' + esc(x.recipient_type === 'driver' ? 'Livreur' : 'Vendeur') + ' · ' + esc(x.method || '') + '</span>' +
        '<span>' + money(x.amount) + ' · ' + esc(fmtDate(x.paid_at || x.created_at)) + ' · ' + esc(x.status || '') + '</span></div>';
    }).join('');
    return '<div class="lg-note" style="margin-top:18px"><b>Anciens reversements (avant le grand livre)</b> — historique conservé, en lecture seule. Les reversements se font désormais ligne par ligne ci-dessus, dans la bonne enveloppe de rôle.</div>' +
      '<div class="card2" style="padding:8px 12px">' + rows + '</div>';
  }
})();
