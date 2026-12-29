/* SEN TEW — Admin : finances separees (taxes/TVA, depenses, factures,
   salaires/paie, budget) + resultat. Chaque montant calcule (TVA, paie,
   totaux, resultat) vient du serveur ; l'ecran n'envoie que les saisies
   declarees (libelle, categorie, montant declare, base/primes/retenues). */
(function () {
  'use strict';

  var FIN = { month: '', ov: null, salMonth: '', budMonth: '', loading: false };
  window.__financeState = FIN;

  var CATS = [
    ['loyer', 'Loyer'],
    ['salaires', 'Salaires'],
    ['taxes', 'Taxes / fiscalité'],
    ['transport', 'Transport'],
    ['autre', 'Autre']
  ];
  var TAX_BASES = [
    ['ventes_livrees', 'Ventes produits livrées (HT)'],
    ['ventes_livrees_livraison', 'Ventes livrées + frais de livraison']
  ];

  function q(id) { return document.getElementById(id); }
  function n(x) { return Number(x || 0); }
  function money(x) { return (typeof fmtN === 'function' ? fmtN(Math.round(n(x))) : Math.round(n(x))) + ' F'; }
  function esc2(s) { return (typeof esc === 'function') ? esc(s) : String(s == null ? '' : s); }
  function toast2(m) { if (typeof toast === 'function') toast(m); }
  function todayIso() { return new Date().toISOString().slice(0, 10); }
  function curMonth() { return new Date().toISOString().slice(0, 7); }

  function monthRange(m) {
    var y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7));
    var last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    return { from: m + '-01', to: m + '-' + String(last).padStart(2, '0') };
  }
  function monthLabel(m) {
    try {
      var d = new Date(m + '-01T00:00:00Z');
      return d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    } catch (e) { return m; }
  }
  function dLbl(d) {
    if (!d) return '—';
    var s = String(d).slice(0, 10);
    var p = s.split('-');
    return p.length === 3 ? (p[2] + '/' + p[1] + '/' + p[0]) : s;
  }
  function catLabel(c) {
    var f = CATS.filter(function (x) { return x[0] === c; })[0];
    return f ? f[1] : 'Autre';
  }
  function catNorm(c) {
    var v = String(c || '').toLowerCase().trim();
    if (v === 'loyer') return 'loyer';
    if (v === 'salaires' || v === 'salaire') return 'salaires';
    if (v === 'taxes' || v === 'taxe') return 'taxes';
    if (v === 'transport' || v === 'livraison') return 'transport';
    return 'autre';
  }
  function statusPill(st) {
    if (st === 'paye' || st === 'paid') return '<span class="fin-pill paye">Payé</span>';
    if (st === 'retard') return '<span class="fin-pill retard">En retard</span>';
    if (st === 'a_payer' || st === 'pending') return '<span class="fin-pill a_payer">À payer</span>';
    if (st === 'partiel') return '<span class="fin-pill a_payer">Partiel</span>';
    return '<span class="fin-pill neutre">' + esc2(st || '—') + '</span>';
  }

  function injectCss() {
    if (q('finCss')) return;
    var s = document.createElement('style');
    s.id = 'finCss';
    s.textContent =
      '.fin-head{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;justify-content:space-between;margin:6px 0 12px}' +
      '.fin-title{font-size:18px;font-weight:900;color:#0a1f17}' +
      '.fin-sub{font-size:12px;color:#5b7a70;line-height:1.5;max-width:760px;margin-top:3px}' +
      '.fin-ctl{display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap}' +
      '.fin-ctl label{display:flex;flex-direction:column;font-size:10px;font-weight:800;color:#5b7a70;text-transform:uppercase;letter-spacing:.4px;gap:4px}' +
      '.fin-ctl input,.fin-ctl select{padding:9px 10px;border:1.5px solid #d4ddd8;border-radius:10px;font-size:12.5px;font-family:inherit;background:#fff;color:#0a1f17}' +
      '.fin-btn{border:1.5px solid #d4ddd8;background:#fff;color:#12312a;border-radius:10px;padding:9px 13px;font-size:12px;font-weight:800;cursor:pointer;font-family:inherit}' +
      '.fin-btn.ok{background:#0f6b4e;border-color:#0f6b4e;color:#fff}' +
      '.fin-btn.gold{background:#b07a1f;border-color:#b07a1f;color:#fff}' +
      '.fin-btn.danger{background:#fff;border-color:#e3b4ae;color:#c0392b}' +
      '.fin-btn.sm{padding:6px 9px;font-size:11px;border-radius:8px}' +
      '.fin-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:12px}' +
      '.fin-card{background:#fff;border-radius:14px;padding:12px 13px;box-shadow:0 2px 8px rgba(10,31,23,.05);border-left:4px solid #0f6b4e;min-width:0}' +
      '.fin-card .k{font-size:10px;font-weight:800;color:#5b7a70;text-transform:uppercase;letter-spacing:.4px;line-height:1.35}' +
      '.fin-card .v{font-size:17px;font-weight:900;color:#0a1f17;margin:4px 0 2px;word-break:break-word}' +
      '.fin-card .s{font-size:10.5px;color:#5b7a70;line-height:1.4}' +
      '.fin-card.warn{border-left-color:#b07a1f}.fin-card.bad{border-left-color:#c0392b}' +
      '.fin-card.dark{background:#0a1f17;border-left-color:#c99a4b}.fin-card.dark .k,.fin-card.dark .s{color:#9db8af}.fin-card.dark .v{color:#fff}' +
      '.fin-sec{font-size:13px;font-weight:900;color:#0a1f17;margin:18px 0 8px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}' +
      '.fin-sec .fin-hint{font-size:11px;font-weight:600;color:#5b7a70}' +
      '.fin-box{background:#fff;border-radius:14px;padding:12px 13px;box-shadow:0 2px 8px rgba(10,31,23,.05);margin-bottom:8px}' +
      '.fin-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid #f0f3f2;font-size:12px}' +
      '.fin-row:last-child{border-bottom:none}' +
      '.fin-row .grow{flex:1 1 160px;min-width:0;word-break:break-word}' +
      '.fin-row .r{font-weight:900;white-space:nowrap}' +
      '.fin-muted{color:#5b7a70;font-size:11px;line-height:1.45}' +
      '.fin-pos{color:#0f6b4e}.fin-neg{color:#c0392b}.fin-warn{color:#b07a1f}' +
      '.fin-pill{display:inline-block;font-size:10px;font-weight:900;padding:3px 8px;border-radius:99px;text-transform:uppercase;letter-spacing:.4px}' +
      '.fin-pill.paye{background:#eafaf1;color:#0f6b4e}.fin-pill.a_payer{background:#fff4e0;color:#b07a1f}' +
      '.fin-pill.retard{background:#fdecec;color:#c0392b}.fin-pill.neutre{background:#f0f3f2;color:#5b7a70}' +
      '.fin-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;align-items:end}' +
      '.fin-form .full{grid-column:1/-1}' +
      '.fin-form label{display:flex;flex-direction:column;gap:4px;font-size:10px;font-weight:800;color:#5b7a70;text-transform:uppercase;letter-spacing:.4px}' +
      '.fin-hours summary{cursor:pointer;font-size:12.5px;font-weight:800;color:#0f6b4e;padding:8px 0}' +
      '.fin-form input:disabled{background:#f0f3f2;color:#8a9a93}' +
      '.fin-form input,.fin-form select{padding:9px 10px;border:1.5px solid #d4ddd8;border-radius:10px;font-size:12.5px;font-family:inherit;background:#fff;color:#0a1f17;min-width:0;width:100%;box-sizing:border-box}' +
      '.fin-bar{height:8px;background:#f0f3f2;border-radius:4px;overflow:hidden;margin-top:6px}' +
      '.fin-bar>i{display:block;height:100%;background:#0f6b4e}' +
      '.fin-table{width:100%;border-collapse:collapse;font-size:11.5px}' +
      '.fin-table th{font-size:10px;text-transform:uppercase;letter-spacing:.4px;color:#5b7a70;text-align:left;padding:6px;border-bottom:1px solid #e6ede9}' +
      '.fin-table td{padding:7px 6px;border-bottom:1px solid #f4f7f5;vertical-align:top}' +
      '.fin-table td.r,.fin-table th.r{text-align:right;white-space:nowrap}' +
      '.fin-table tr.tot td{font-weight:900;border-top:2px solid #e6ede9}' +
      '.fin-alert{background:#fff8e6;border:1px solid #f3d48a;color:#7a5600;border-radius:12px;padding:10px 12px;font-size:12px;line-height:1.45;margin-bottom:10px}' +
      '.fin-err{background:#fdecec;border:1px solid #f1c1bb;color:#a02a1c;border-radius:12px;padding:10px 12px;font-size:12px;line-height:1.45;margin-bottom:10px}' +
      '.fin-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}' +
      '.fin-loading{padding:18px;text-align:center;color:#5b7a70;font-size:12px}' +
      '@media(max-width:520px){.fin-card .v{font-size:15px}.fin-title{font-size:16px}}';
    document.head.appendChild(s);
  }

  function apiCall(fn, args) {
    if (typeof rpc !== 'function') return Promise.reject(new Error('RPC indisponible'));
    return Promise.resolve(rpc(fn, args || {})).then(function (r) {
      if (r && r.__err) {
        var msg = String(r.__err).replace(/^[^:]+: /, '');
        throw new Error(msg || 'Erreur serveur');
      }
      if (r && typeof r === 'object' && r.ok === false) {
        throw new Error(r.message || r.error || 'Erreur serveur');
      }
      return r;
    });
  }
  function arr2(x) { return Array.isArray(x) ? x : []; }

  function loadOverview(m) {
    var rg = monthRange(m);
    return apiCall('sentew_admin_finance_overview', { p_from: rg.from, p_to: rg.to, p_month: m });
  }
  function refreshLists() {
    return Promise.all([
      apiCall('sentew_admin_list_expenses', { p_limit: 500 }).catch(function () { return []; }),
      apiCall('sentew_admin_list_invoices', { p_limit: 500 }).catch(function () { return []; }),
      apiCall('sentew_admin_list_salaries', { p_limit: 500 }).catch(function () { return []; }),
      apiCall('sentew_admin_list_budgets', {}).catch(function () { return []; }),
      apiCall('sentew_admin_list_echeances', { p_limit: 500 }).catch(function () { return []; })
    ]).then(function (rs) {
      if (typeof DATA === 'undefined') return rs;
      DATA.expenses = arr2(rs[0]);
      DATA.invoices = arr2(rs[1]);
      DATA.salaries = arr2(rs[2]);
      DATA.budgets = arr2(rs[3]);
      DATA.echeances = arr2(rs[4]);
      return rs;
    });
  }
  function openTab(tab) {
    if (typeof showTab !== 'function') return;
    var btn = null;
    document.querySelectorAll('.tab').forEach(function (b) {
      var oc = b.getAttribute('onclick') || '';
      if (oc.indexOf("'" + tab + "'") > -1) btn = b;
    });
    showTab(tab, btn);
  }
  function openSheet(html) {
    var sh = q('sheet'), md = q('modal');
    if (!sh || !md) return;
    sh.innerHTML = '<button class="close" onclick="closeModal()">✕</button>' + html;
    md.classList.add('on');
    if (window.lucide) lucide.createIcons();
  }
  function closeSheet() { if (typeof closeModal === 'function') closeModal(); }

  /* ============================================================
     COMPTABILITE — vue d'ensemble par famille
     ============================================================ */
  window.renderFinanceCompta = function () {
    injectCss();
    var el = q('comptaLegacy');
    if (!el) return;
    if (!FIN.month) FIN.month = curMonth();
    el.innerHTML =
      '<div class="fin-head">' +
        '<div><div class="fin-title">Finances — contrôle par famille</div>' +
        '<div class="fin-sub">Chaque flux d\'argent hors commandes a son propre total : taxes et TVA, dépenses, factures, salaires et budget. ' +
        'Le résultat additionne la commission (grand livre), les ventes livrées, puis retire les dépenses, les salaires et les taxes. Aucun pot commun.</div></div>' +
        '<div class="fin-ctl">' +
          '<label>Mois<input type="month" id="finMonth" value="' + FIN.month + '" onchange="finSetMonth(this.value)"></label>' +
          '<button class="fin-btn" onclick="finReloadCompta()">Actualiser</button>' +
          '<button class="fin-btn gold" onclick="finExportCSV()">Export CSV</button>' +
        '</div>' +
      '</div>' +
      '<div id="finComptaBody"><div class="fin-loading">Chargement des finances…</div></div>';
    if (window.lucide) lucide.createIcons();
    loadCompta();
  };

  window.finSetMonth = function (v) {
    if (!v) return;
    FIN.month = v;
    loadCompta();
  };
  window.finReloadCompta = function () { loadCompta(); };

  function loadCompta() {
    var body = q('finComptaBody');
    if (!body) return;
    body.innerHTML = '<div class="fin-loading">Chargement des finances…</div>';
    Promise.all([loadOverview(FIN.month), refreshLists()]).then(function (rs) {
      FIN.ov = rs[0];
      renderComptaBody(rs[0]);
      if (window.lucide) lucide.createIcons();
    }).catch(function (e) {
      body.innerHTML =
        '<div class="fin-err"><b>Finances indisponibles</b> — ' + esc2(e.message || e) +
        '<br><span class="fin-muted">Si le message indique que la fonction n\'existe pas, le script « Correctif Supabase - taxes depenses factures et salaires.sql » n\'est pas encore exécuté.</span>' +
        '<div style="margin-top:8px"><button class="fin-btn" onclick="finReloadCompta()">Réessayer</button></div></div>';
    });
  }

  function renderComptaBody(ov) {
    var el = q('finComptaBody');
    if (!el) return;
    var tax = ov.taxes || {}, taxT = tax.totals || {};
    var exp = ov.expenses || {};
    var inv = ov.invoices || {};
    var sal = ov.salaries || {}, salT = sal.totals || {};
    var bud = ov.budget || {};
    var led = ov.ledger || {};
    var res = ov.result || {};
    var totExp = n(exp.total);
    var invPending = n(inv.pending_ttc);

    var h = '';
    // KPI
    h += '<div class="fin-grid">' +
      card('Taxes & TVA dues', money(taxT.due), 'payé ' + money(taxT.paid) + ' · reste ' + money(taxT.remaining), 'warn') +
      card('Dépenses', money(totExp), 'hors salaires ' + money(exp.total_other_categories), 'ok') +
      card('Factures à payer', money(invPending), 'en retard ' + money(inv.overdue_ttc), n(inv.overdue_ttc) > 0 ? 'bad' : 'warn') +
      card('Salaires — coût employeur', money(salT.employer_cost), 'net ' + money(salT.net) + ' · ' + n(salT.count) + ' bulletin(s)', 'ok') +
      card('Budget du mois', money(bud.total_actual), 'prévu ' + money(bud.total_planned) + ' · écart ' + money(bud.total_variance), 'ok') +
      card('Résultat', money(res.resultat), 'commission + ventes − dépenses − salaires − taxes', 'dark') +
      '</div>';

    // Compte de resultat
    h += '<div class="fin-sec"><i data-lucide="scale"></i>Compte de résultat <span class="fin-hint">chaque flux séparé</span></div>';
    h += '<div class="fin-box fin-scroll"><table class="fin-table"><thead><tr><th>Flux</th><th class="r">Montant</th></tr></thead><tbody>';
    h += '<tr><td>Commission SEN TEW <span class="fin-muted">(grand livre, ' + (led.available ? 'source grand livre' : 'repli commandes — grand livre non installé') + ')</span></td><td class="r fin-pos">' + money(res.commission) + '</td></tr>';
    h += '<tr><td>Ventes livrées <span class="fin-muted">(produits HT : part vendeur + commission)</span></td><td class="r fin-pos">' + money(res.ventes) + '</td></tr>';
    h += '<tr><td>− Dépenses <span class="fin-muted">(hors catégorie Salaires)</span></td><td class="r fin-neg">' + money(res.depenses) + '</td></tr>';
    h += '<tr><td>− Salaires <span class="fin-muted">(coût employeur, bulletins du mois)</span></td><td class="r fin-neg">' + money(res.salaires) + '</td></tr>';
    h += '<tr><td>− Taxes / TVA <span class="fin-muted">(TVA due sur ventes livrées du mois)</span></td><td class="r fin-neg">' + money(res.taxes) + '</td></tr>';
    h += '<tr class="tot"><td>Résultat</td><td class="r ' + (n(res.resultat) >= 0 ? 'fin-pos' : 'fin-neg') + '">' + money(res.resultat) + '</td></tr>';
    h += '</tbody></table>' +
         '<div class="fin-muted" style="margin-top:8px">Règle : commission + ventes − dépenses (hors salaires) − salaires (coût employeur) − taxes (TVA due). ' +
         'Les factures sont suivies à part (engagements et paiements) et ne sont pas ajoutées aux dépenses pour éviter un double compte.</div></div>';

    // Grand livre par role (coherence)
    h += '<div class="fin-sec"><i data-lucide="users"></i>Grand livre par rôle <span class="fin-hint">' + (led.available ? 'installé' : 'non installé — repli sur les commandes livrées') + '</span></div>';
    h += '<div class="fin-box"><div class="fin-grid" style="margin-bottom:0">' +
      card('Part vendeur', money(led.vendeur), 'produits − commission') +
      card('Livreur autonome', money(led.livreur), 'frais de course') +
      card('Partenaire livraison', money(led.partenaire), 'frais de course') +
      card('Commission SEN TEW', money(led.commission), 'revenu plateforme') +
      '</div>' +
      (led.available ? '' : '<div class="fin-alert" style="margin-top:10px">Le script « comptabilite separee par role » n\'est pas encore exécuté : la commission et les ventes sont estimées depuis les commandes livrées.</div>') +
      '</div>';

    // ---------- TAXES & TVA ----------
    h += '<div class="fin-sec"><i data-lucide="landmark"></i>Taxes & TVA <span class="fin-hint">calcul serveur sur les ventes livrées · taux configurable</span>' +
         '<button class="fin-btn sm" onclick="finTaxRecompute()">Recalculer</button>' +
         '<button class="fin-btn sm" onclick="finTaxConfigOpen()">Taux / taxe</button></div>';
    var cfgs = arr2(tax.configs);
    h += '<div class="fin-box"><div class="fin-row">' + (cfgs.length ? cfgs.map(function (c) {
      return '<span class="fin-pill ' + (c.active ? 'paye' : 'neutre') + '">' + esc2(c.code) + ' · ' + esc2(c.rate) + '% · ' +
        (c.base_kind === 'ventes_livrees_livraison' ? 'Ventes + livraison' : 'Ventes produits') + '</span>';
    }).join(' ') : '<span class="fin-muted">Aucune taxe configurée.</span>') + '</div></div>';
    var taxRows = arr2(tax.entries);
    if (!taxRows.length) {
      h += '<div class="fin-box"><div class="fin-muted">Aucune taxe calculée sur la période sélectionnée (aucune vente livrée sur ce mois).</div></div>';
    } else {
      h += '<div class="fin-box fin-scroll"><table class="fin-table"><thead><tr><th>Mois</th><th>Taxe</th><th class="r">Base HT</th><th class="r">Taux</th><th class="r">Montant dû</th><th class="r">Payé</th><th class="r">Reste</th><th>Statut</th><th></th></tr></thead><tbody>';
      taxRows.forEach(function (e) {
        h += '<tr><td>' + esc2(e.period) + '</td><td>' + esc2(e.label || e.tax_code) + '</td>' +
          '<td class="r">' + money(e.base_amount) + '</td><td class="r">' + n(e.rate) + ' %</td>' +
          '<td class="r">' + money(e.amount) + '</td><td class="r">' + money(e.status === 'paye' ? e.amount : 0) + '</td>' +
          '<td class="r">' + money(e.remaining) + '</td><td>' + statusPill(e.status) + '</td>' +
          '<td>' + (e.status === 'a_payer' ? '<button class="fin-btn ok sm" onclick="finTaxPayOpen(\'' + e.id + '\')">Marquer payé</button>' : '') + '</td></tr>';
      });
      h += '<tr class="tot"><td colspan="2">Total période</td><td class="r">' + money(taxT.base) + '</td><td></td><td class="r">' + money(taxT.due) + '</td><td class="r">' + money(taxT.paid) + '</td><td class="r">' + money(taxT.remaining) + '</td><td colspan="2"></td></tr>';
      h += '</tbody></table></div>';
    }

    // ---------- DEPENSES ----------
    h += '<div class="fin-sec"><i data-lucide="receipt"></i>Dépenses <span class="fin-hint">une ligne par catégorie · total = somme exacte des catégories</span></div>';
    h += '<div class="fin-box"><div class="fin-form">' +
      '<label>Libellé<input id="finExLabel" maxlength="200" placeholder="Ex : Loyer bureau"></label>' +
      '<label>Catégorie<select id="finExCat">' + CATS.map(function (c) { return '<option value="' + c[0] + '">' + c[1] + '</option>'; }).join('') + '</select></label>' +
      '<label>Montant (F)<input id="finExAmount" type="number" min="1" step="1" inputmode="numeric" placeholder="50000"></label>' +
      '<label>Date<input id="finExDate" type="date" value="' + todayIso() + '"></label>' +
      '<label class="full">Note (facultatif)<input id="finExNote" maxlength="500" placeholder="Référence, justificatif…"></label>' +
      '<div class="full"><button class="fin-btn ok" onclick="finAddExpense()">+ Enregistrer la dépense</button></div>' +
      '</div></div>';
    var expRows = arr2(exp.by_category);
    h += '<div class="fin-box fin-scroll"><table class="fin-table"><thead><tr><th>Catégorie</th><th class="r">Nombre</th><th class="r">Total</th></tr></thead><tbody>';
    expRows.forEach(function (c) {
      h += '<tr><td>' + esc2(c.label || catLabel(c.code)) + '</td><td class="r">' + n(c.count) + '</td><td class="r">' + money(c.total) + '</td></tr>';
    });
    h += '<tr class="tot"><td>Total général</td><td class="r"></td><td class="r">' + money(exp.total) + '</td></tr>';
    h += '</tbody></table></div>';
    var expList = arr2(typeof DATA !== 'undefined' ? DATA.expenses : []).filter(function (x) {
      return String(x.expense_date || x.created_at || '').slice(0, 7) === FIN.month;
    });
    h += '<div class="fin-box">' + (expList.length ? expList.map(function (x) {
      return '<div class="fin-row"><div class="grow"><b>' + esc2(x.label) + '</b> <span class="fin-muted">' + esc2(catLabel(catNorm(x.category))) +
        ' · ' + dLbl(x.expense_date) + (x.note ? ' · ' + esc2(x.note) : '') + (x.source === 'echeance' ? ' · échéance' : '') + '</span></div>' +
        '<div class="r fin-neg">−' + money(x.amount) + '</div>' +
        '<button class="fin-btn danger sm" onclick="finDeleteExpense(\'' + x.id + '\')">Suppr.</button></div>';
    }).join('') : '<div class="fin-muted">Aucune dépense sur ' + monthLabel(FIN.month) + '.</div>') + '</div>';

    // ---------- FACTURES ----------
    h += '<div class="fin-sec"><i data-lucide="file-text"></i>Factures <span class="fin-hint">fournisseur, n°, HT, TVA, échéance, payée / à payer</span></div>';
    h += '<div class="fin-box"><div class="fin-form">' +
      '<label>N° facture<input id="finInvNum" maxlength="150" placeholder="FAC-2026-001"></label>' +
      '<label>Fournisseur / client<input id="finInvSup" maxlength="200" placeholder="Ex : Hébergeur, imprimeur…"></label>' +
      '<label>Libellé<input id="finInvLbl" maxlength="200" placeholder="Objet de la facture"></label>' +
      '<label>Type<select id="finInvType"><option value="expense">Dépense (sortie)</option><option value="sale">Vente (entrée)</option></select></label>' +
      '<label>Montant HT (F)<input id="finInvAmt" type="number" min="1" step="1" inputmode="numeric" placeholder="50000"></label>' +
      '<label>TVA (F)<input id="finInvTax" type="number" min="0" step="1" inputmode="numeric" placeholder="0" value="0"></label>' +
      '<label>Date facture<input id="finInvDate" type="date" value="' + todayIso() + '"></label>' +
      '<label>Échéance<input id="finInvDue" type="date"></label>' +
      '<div class="full"><button class="fin-btn gold" onclick="finAddInvoice()">+ Enregistrer la facture</button></div>' +
      '</div></div>';
    h += '<div class="fin-box"><div class="fin-grid" style="margin-bottom:0">' +
      card('Total TTC', money(inv.total_ttc), 'HT ' + money(inv.total_ht) + ' · TVA ' + money(inv.total_tva), 'ok') +
      card('Payé', money(inv.paid_ttc), n(inv.paid_count) + ' facture(s)', 'ok') +
      card('À payer', money(inv.pending_ttc), n(inv.pending_count) + ' facture(s)', 'warn') +
      card('En retard', money(inv.overdue_ttc), n(inv.overdue_count) + ' facture(s)', n(inv.overdue_count) > 0 ? 'bad' : 'ok') +
      '</div></div>';
    var invList = arr2(typeof DATA !== 'undefined' ? DATA.invoices : []).filter(function (x) {
      return String(x.invoice_date || x.created_at || '').slice(0, 7) === FIN.month;
    });
    h += '<div class="fin-box">' + (invList.length ? invList.map(function (x) {
      var ttc = n(x.amount) + n(x.tax);
      var paid = x.status === 'paid';
      var late = !paid && x.due_date && String(x.due_date).slice(0, 10) < todayIso();
      return '<div class="fin-row"><div class="grow"><b>' + esc2(x.number || '—') + '</b> · ' + esc2(x.supplier || '') +
        ' <span class="fin-muted">' + esc2(x.label || '') + ' · HT ' + money(x.amount) + ' + TVA ' + money(x.tax) +
        ' · ' + (x.type === 'sale' ? 'vente' : 'dépense') + ' · date ' + dLbl(x.invoice_date) +
        (x.due_date ? ' · échéance ' + dLbl(x.due_date) : '') + (x.paid_at ? ' · payée le ' + dLbl(x.paid_at) : '') + '</span></div>' +
        '<div class="r">' + money(ttc) + '</div>' +
        (paid ? statusPill('paye') : statusPill(late ? 'retard' : 'a_payer')) +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        (paid ? '' : '<button class="fin-btn ok sm" onclick="finPayInvoice(\'' + x.id + '\')">Payée</button>') +
        (typeof dlInvoicePDF === 'function' ? '<button class="fin-btn sm" onclick="dlInvoicePDF(\'' + x.id + '\')">PDF</button>' : '') +
        (typeof dlInvoiceCSV === 'function' ? '<button class="fin-btn sm" onclick="dlInvoiceCSV(\'' + x.id + '\')">CSV</button>' : '') +
        (paid && typeof dlRecuPDF === 'function' ? '<button class="fin-btn sm" onclick="dlRecuPDF(\'' + x.id + '\')">Reçu</button>' : '') +
        '<button class="fin-btn danger sm" onclick="finDeleteInvoice(\'' + x.id + '\')">Suppr.</button>' +
        '</div></div>';
    }).join('') : '<div class="fin-muted">Aucune facture sur ' + monthLabel(FIN.month) + '.</div>') + '</div>';

    // ---------- BUDGET (resume) ----------
    h += '<div class="fin-sec"><i data-lucide="piggy-bank"></i>Budget du mois <span class="fin-hint">prévu / réalisé / écart — détail et échéances dans l\'onglet Budget</span>' +
         '<button class="fin-btn sm" onclick="finOpenBudgetTab()">Ouvrir Budget</button></div>';
    var bRows = arr2(bud.rows);
    h += '<div class="fin-box fin-scroll"><table class="fin-table"><thead><tr><th>Catégorie</th><th class="r">Prévu</th><th class="r">Réalisé</th><th class="r">Écart</th></tr></thead><tbody>';
    bRows.forEach(function (r) {
      h += '<tr><td>' + esc2(r.label) + '</td><td class="r">' + money(r.planned) + '</td><td class="r">' + money(r.actual) +
        '</td><td class="r ' + (n(r.variance) >= 0 ? 'fin-pos' : 'fin-neg') + '">' + money(r.variance) + '</td></tr>';
    });
    h += '<tr class="tot"><td>Total</td><td class="r">' + money(bud.total_planned) + '</td><td class="r">' + money(bud.total_actual) +
      '</td><td class="r ' + (n(bud.total_variance) >= 0 ? 'fin-pos' : 'fin-neg') + '">' + money(bud.total_variance) + '</td></tr>';
    h += '</tbody></table></div>';

    el.innerHTML = h;
  }

  function card(k, v, s, cls) {
    return '<div class="fin-card ' + (cls || '') + '"><div class="k">' + esc2(k) + '</div><div class="v">' + v + '</div><div class="s">' + esc2(s || '') + '</div></div>';
  }

  /* ---------- Actions depenses ---------- */
  window.finAddExpense = function () {
    var label = (q('finExLabel').value || '').trim();
    var cat = q('finExCat').value;
    var amount = parseFloat(q('finExAmount').value);
    var date = q('finExDate').value || todayIso();
    var note = (q('finExNote').value || '').trim();
    if (!label || !(amount > 0)) { toast2('Libellé et montant requis'); return; }
    apiCall('sentew_admin_add_expense', { p_label: label, p_category: cat, p_amount: amount, p_expense_date: date, p_note: note || null })
      .then(function () { toast2('Dépense enregistrée'); return loadCompta(); })
      .catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };
  window.finDeleteExpense = function (id) {
    if (!confirm('Supprimer cette dépense ?')) return;
    apiCall('sentew_admin_delete_expense', { p_id: id })
      .then(function () { toast2('Dépense supprimée'); return loadCompta(); })
      .catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };

  /* ---------- Actions factures ---------- */
  window.finAddInvoice = function () {
    var num = (q('finInvNum').value || '').trim();
    var sup = (q('finInvSup').value || '').trim();
    var lbl = (q('finInvLbl').value || '').trim();
    var typ = q('finInvType').value;
    var amt = parseFloat(q('finInvAmt').value);
    var tax = parseFloat(q('finInvTax').value || '0');
    var date = q('finInvDate').value || todayIso();
    var due = q('finInvDue').value || null;
    if (!num || !sup || !lbl || !(amt > 0)) { toast2('N°, fournisseur, libellé et montant HT requis'); return; }
    if (!(tax >= 0)) { toast2('TVA invalide'); return; }
    apiCall('sentew_admin_add_invoice', {
      p_number: num, p_supplier: sup, p_label: lbl, p_type: typ,
      p_amount: amt, p_tax: tax, p_invoice_date: date, p_due_date: due
    }).then(function () { toast2('Facture enregistrée'); return loadCompta(); })
      .catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };
  window.finPayInvoice = function (id) {
    if (!confirm('Marquer cette facture comme payée ? (aucun paiement n\'est déclenché par l\'admin)')) return;
    apiCall('sentew_admin_mark_invoice_paid', { p_id: id })
      .then(function () { toast2('Facture marquée payée'); return loadCompta(); })
      .catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };
  window.finDeleteInvoice = function (id) {
    if (!confirm('Supprimer cette facture ?')) return;
    apiCall('sentew_admin_delete_invoice', { p_id: id })
      .then(function () { toast2('Facture supprimée'); return loadCompta(); })
      .catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };

  /* ---------- Actions taxes ---------- */
  window.finTaxRecompute = function () {
    apiCall('sentew_admin_taxes_recompute', {}).then(function () {
      toast2('Taxes recalculées'); return loadCompta();
    }).catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };
  window.finTaxConfigOpen = function () {
    var cfgs = arr2(FIN.ov && FIN.ov.taxes ? FIN.ov.taxes.configs : []);
    var html = '<h3>Taxe / TVA</h3><div class="fin-muted">Le taux et la base sont enregistrés côté serveur ; le montant dû est recalculé automatiquement sur les ventes livrées. Une ligne déjà payée n\'est jamais modifiée.</div>' +
      '<div class="fin-form" style="margin-top:12px">' +
      '<label>Taxe existante<select id="finTaxPick" onchange="finTaxPickChange()"><option value="">— Nouvelle taxe —</option>' +
      cfgs.map(function (c) { return '<option value="' + esc2(c.code) + '">' + esc2(c.code) + ' — ' + esc2(c.label) + ' (' + n(c.rate) + ' %)</option>'; }).join('') +
      '</select></label>' +
      '<label>Code<input id="finTaxCode" maxlength="16" placeholder="TVA"></label>' +
      '<label>Libellé<input id="finTaxLabel" maxlength="100" placeholder="TVA"></label>' +
      '<label>Taux (%)<input id="finTaxRate" type="number" min="0" max="100" step="0.01" placeholder="18"></label>' +
      '<label>Base<select id="finTaxBase">' + TAX_BASES.map(function (b) { return '<option value="' + b[0] + '">' + b[1] + '</option>'; }).join('') + '</select></label>' +
      '<label>Active<select id="finTaxActive"><option value="1">Oui</option><option value="0">Non</option></select></label>' +
      '</div>' +
      '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="fin-btn ok" onclick="finTaxConfigSave()">Enregistrer et recalculer</button>' +
      '<button class="fin-btn" onclick="closeModal()">Fermer</button></div>';
    openSheet(html);
    window.__finTaxConfigs = cfgs;
  };
  window.finTaxPickChange = function () {
    var code = (q('finTaxPick') || {}).value || '';
    var cfgs = window.__finTaxConfigs || [];
    var c = cfgs.filter(function (x) { return x.code === code; })[0];
    if (!c) { c = { code: '', label: '', rate: 18, base_kind: 'ventes_livrees', active: true }; }
    q('finTaxCode').value = c.code || '';
    q('finTaxLabel').value = c.label || '';
    q('finTaxRate').value = n(c.rate);
    q('finTaxBase').value = c.base_kind || 'ventes_livrees';
    q('finTaxActive').value = c.active ? '1' : '0';
  };
  window.finTaxConfigSave = function () {
    var code = (q('finTaxCode').value || '').trim().toUpperCase();
    var label = (q('finTaxLabel').value || '').trim();
    var rate = parseFloat(q('finTaxRate').value);
    var base = q('finTaxBase').value;
    var active = q('finTaxActive').value === '1';
    if (!/^[A-Z0-9_]{2,16}$/.test(code)) { toast2('Code de taxe invalide (2 à 16 lettres/chiffres)'); return; }
    if (!label) { toast2('Libellé requis'); return; }
    if (!(rate >= 0 && rate <= 100)) { toast2('Taux entre 0 et 100'); return; }
    apiCall('sentew_admin_taxes_config_save', { p_code: code, p_label: label, p_rate: rate, p_base_kind: base, p_active: active })
      .then(function () { closeSheet(); toast2('Taxe enregistrée et recalculée'); return loadCompta(); })
      .catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };
  window.finTaxPayOpen = function (id) {
    var html = '<h3>Marquer la taxe payée</h3><div class="fin-muted">Enregistrement interne : déclare le règlement de cette ligne de taxe. Aucun paiement n\'est exécuté.</div>' +
      '<div class="fin-form" style="margin-top:12px">' +
      '<label>Moyen<select id="finTaxMethod"><option value="Mobile Money">Mobile Money</option><option value="Virement bancaire">Virement bancaire</option><option value="Espèces">Espèces</option><option value="Autre">Autre</option></select></label>' +
      '<label>Référence<input id="finTaxRef" maxlength="120" placeholder="N° déclaration / quittance"></label>' +
      '</div><div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">' +
      '<button class="fin-btn ok" onclick="finTaxPayConfirm(\'' + id + '\')">Confirmer le paiement déclaré</button>' +
      '<button class="fin-btn" onclick="closeModal()">Fermer</button></div>';
    openSheet(html);
  };
  window.finTaxPayConfirm = function (id) {
    var method = (q('finTaxMethod') || {}).value || null;
    var ref = (q('finTaxRef') || {}).value || null;
    apiCall('sentew_admin_taxes_mark_paid', { p_id: id, p_method: method, p_ref: ref })
      .then(function (ok) { closeSheet(); toast2(ok ? 'Taxe marquée payée' : 'Ligne déjà traitée'); return loadCompta(); })
      .catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };

  window.finOpenBudgetTab = function () { openTab('budget'); };

  window.finExportCSV = function () {
    var ov = FIN.ov; if (!ov) { toast2('Finances pas encore chargées'); return; }
    var rows = [['Famille', 'Libellé', 'Période', 'Montant F', 'Statut']];
    arr2(ov.taxes && ov.taxes.entries).forEach(function (e) {
      rows.push(['taxe-' + e.tax_code, (e.label || '') + ' base ' + e.base_amount + ' taux ' + e.rate + '%', e.period, e.amount, e.status]);
    });
    arr2(typeof DATA !== 'undefined' ? DATA.expenses : []).forEach(function (x) {
      if (String(x.expense_date || x.created_at || '').slice(0, 7) === FIN.month) rows.push(['depense-' + catNorm(x.category), x.label, String(x.expense_date || '').slice(0, 10), -(n(x.amount)), '']);
    });
    arr2(typeof DATA !== 'undefined' ? DATA.invoices : []).forEach(function (x) {
      if (String(x.invoice_date || x.created_at || '').slice(0, 7) === FIN.month) rows.push(['facture-' + (x.type === 'sale' ? 'vente' : 'depense'), (x.number || '') + ' ' + (x.supplier || ''), String(x.invoice_date || '').slice(0, 10), (x.type === 'sale' ? 1 : -1) * (n(x.amount) + n(x.tax)), x.status]);
    });
    arr2(typeof DATA !== 'undefined' ? DATA.salaries : []).forEach(function (s) {
      if (String(s.period || '').slice(0, 7) === FIN.month) rows.push(['salaire', s.employee_name + ' ' + (s.role || ''), s.period, -n(s.employer_cost != null ? s.employer_cost : s.base_salary), s.status]);
    });
    arr2(ov.budget && ov.budget.rows).forEach(function (b) {
      rows.push(['budget-' + b.code, 'prévu ' + b.planned + ' / réalisé ' + b.actual + ' / écart ' + b.variance, ov.budget.month, b.variance, '']);
    });
    var r = ov.result || {};
    rows.push(['resultat', 'commission', FIN.month, n(r.commission), '']);
    rows.push(['resultat', 'ventes', FIN.month, n(r.ventes), '']);
    rows.push(['resultat', 'depenses', FIN.month, -n(r.depenses), '']);
    rows.push(['resultat', 'salaires', FIN.month, -n(r.salaires), '']);
    rows.push(['resultat', 'taxes', FIN.month, -n(r.taxes), '']);
    rows.push(['resultat', 'RESULTAT', FIN.month, n(r.resultat), '']);
    if (typeof dlCSV === 'function') dlCSV('sentew-finances-' + FIN.month + '.csv', rows);
    toast2('Export CSV téléchargé');
  };

  /* ============================================================
     SALAIRES / PAIE
     ============================================================ */
  window.renderFinanceSalaries = function () {
    injectCss();
    var el = q('salaires');
    if (!el) return;
    if (!FIN.salMonth) FIN.salMonth = curMonth();
    el.innerHTML =
      '<div class="fin-head">' +
        '<div><div class="fin-title">Salaires & paie</div>' +
        '<div class="fin-sub">Chaque bulletin est ventilé côté serveur depuis les taux du pays (table de paie) : brut, retenues, impôt, net, charges patronales et coût employeur. Totaux par mois et par personne.</div></div>' +
        '<div class="fin-ctl">' +
          '<label>Mois<input type="month" id="finSalMonth" value="' + FIN.salMonth + '" onchange="finSetSalMonth(this.value)"></label>' +
          '<button class="fin-btn" onclick="finReloadSalaries()">Actualiser</button>' +
        '</div>' +
      '</div>' +
      '<div id="finSalBody"><div class="fin-loading">Chargement de la paie…</div></div>';
    if (window.lucide) lucide.createIcons();
    loadSalaries();
  };
  window.finSetSalMonth = function (v) { if (v) { FIN.salMonth = v; loadSalaries(); } };
  window.finReloadSalaries = function () { loadSalaries(); };

  function loadSalaries() {
    var body = q('finSalBody');
    if (!body) return;
    body.innerHTML = '<div class="fin-loading">Chargement de la paie…</div>';
    var ready = (typeof ensurePayrollReady === 'function') ? ensurePayrollReady() : Promise.resolve();
    Promise.resolve(ready).then(function () {
      return Promise.all([loadOverview(FIN.salMonth), refreshLists()]);
    }).then(function (rs) {
      renderSalariesBody(rs[0]);
      if (window.lucide) lucide.createIcons();
      salaryPreview();
    }).catch(function (e) {
      body.innerHTML = '<div class="fin-err"><b>Paie indisponible</b> — ' + esc2(e.message || e) +
        '<br><span class="fin-muted">Si le message indique que la fonction n\'existe pas, le script « Correctif Supabase - taxes depenses factures et salaires.sql » n\'est pas encore exécuté.</span>' +
        '<div style="margin-top:8px"><button class="fin-btn" onclick="finReloadSalaries()">Réessayer</button></div></div>';
    });
  }

  function salaryView(s) {
    var stored = (s.gross_salary != null && s.net_salary != null);
    if (stored) {
      return {
        brut: n(s.gross_salary), pension: n(s.pension_employee), trimf: n(s.trimf), ir: n(s.income_tax),
        ded: n(s.deductions), net: n(s.net_salary), charges: n(s.employer_charges), cost: n(s.employer_cost),
        currency: (s.payroll_details && s.payroll_details.currency) || 'XOF',
        countryName: (s.payroll_details && s.payroll_details.country) || s.country || 'SN',
        pensionName: (s.payroll_details && s.payroll_details.pension_name) || 'Retraite',
        fiable: !s.payroll_details || s.payroll_details.fiable !== false,
        stored: true
      };
    }
    // Repli d'affichage tant que le SQL n'a pas ventilé ce bulletin.
    if (window.calcBulletinPan) {
      var b = calcBulletinPan(s.country || 'SN', n(s.base_salary), n(s.bonuses), n(s.deductions), s.hours_input);
      return {
        brut: n(b.brut), pension: n(b.pensionEmp), trimf: n(b.trimf), ir: n(b.ir), ded: n(s.deductions),
        net: n(b.net), charges: n(b.pensionPatr) + n(b.familyPatr) + n(b.atmpPatr) + n(b.otherPatr),
        cost: n(b.coutEmployeur), currency: b.currency || 'XOF', countryName: b.country || 'SN',
        pensionName: b.pension_name || 'Retraite', fiable: b.fiable !== false, stored: false
      };
    }
    return { brut: n(s.base_salary) + n(s.bonuses), pension: 0, trimf: 0, ir: 0, ded: n(s.deductions),
      net: n(s.base_salary) + n(s.bonuses) - n(s.deductions), charges: 0, cost: n(s.base_salary) + n(s.bonuses),
      currency: 'XOF', countryName: s.country || 'SN', pensionName: 'Retraite', fiable: false, stored: false };
  }

  function countriesHtml(selected) {
    var cfgs = (window.PAYROLL && PAYROLL.configs) ? PAYROLL.configs : {};
    var keys = Object.keys(cfgs);
    if (!keys.length) keys = ['SN'];
    return keys.map(function (k) {
      var c = cfgs[k] || { name: k };
      return '<option value="' + esc2(k) + '"' + (k === selected ? ' selected' : '') + '>' + esc2(c.name || k) + (c.fiable === false ? ' ⚠️' : '') + '</option>';
    }).join('');
  }

  function hoursHtml(country) {
    if (typeof payrollHoursFieldsHtml !== 'function') return '';
    var f = payrollHoursFieldsHtml(country, 'salaryPreview()');
    return '<div class="fin-muted" style="margin:8px 0">' + (f.monthly ? 'Taux horaire = salaire de base / ' + String(f.monthly).replace('.', ',') + ' h. ' : '') +
      (f.missing ? 'Certains taux ne sont pas renseignés pour ce pays : à compléter dans l\'onglet Pays, après validation par un comptable local.' : 'Majorations réglables dans l\'onglet Pays.') + '</div>' +
      '<div class="fin-form">' + f.html + '</div>';
  }
  window.finSalCountry = function () {
    var z = q('salHoursBox');
    if (z) z.innerHTML = hoursHtml((q('salCountry') || {}).value || 'SN');
    salaryPreview();
  };

  function renderSalariesBody(ov) {
    var el = q('finSalBody');
    if (!el) return;
    var sal = ov.salaries || {}, t = sal.totals || {};
    var h = '';
    h += '<div class="fin-grid">' +
      card('Masse salariale brute', money(t.gross), n(t.count) + ' bulletin(s) sur ' + monthLabel(FIN.salMonth), 'ok') +
      card('Net à payer', money(t.net), 'après retenues et impôt', 'ok') +
      card('Charges patronales', money(t.employer_charges), 'part employeur', 'warn') +
      card('Coût employeur', money(t.employer_cost), 'brut + charges patronales', 'dark') +
      card('Reste à payer', n(t.pending_count) + ' bulletin(s)', 'statut des bulletins du mois', n(t.pending_count) > 0 ? 'warn' : 'ok') +
      '</div>';

    // Formulaire nouveau bulletin
    h += '<div class="fin-sec"><i data-lucide="plus-circle"></i>Nouveau bulletin <span class="fin-hint">l\'aperçu et les montants sont calculés par le serveur depuis la table de paie</span></div>';
    h += '<div class="fin-box"><div class="fin-form">' +
      '<label>Pays<select id="salCountry" onchange="finSalCountry()">' + countriesHtml('SN') + '</select></label>' +
      '<label>Employé<input id="salName" maxlength="200" placeholder="Ex : Fatou Ndiaye"></label>' +
      '<label>Poste<input id="salRole" maxlength="150" placeholder="Ex : Support client"></label>' +
      '<label>Matricule (optionnel)<input id="salNumber" maxlength="60" placeholder="Ex : ST-004"></label>' +
      '<label>Classification (optionnel)<input id="salClass" maxlength="120" placeholder="Ex : 5e catégorie"></label>' +
      '<label>Email (optionnel)<input id="salEmail" type="email" maxlength="254" placeholder="employe@exemple.com"></label>' +
      '<label>Période<input id="salPeriod" type="month" value="' + FIN.salMonth + '"></label>' +
      '<label>Salaire de base<input id="salBase" type="number" min="0" step="1" inputmode="numeric" placeholder="150000" oninput="salaryPreview()"></label>' +
      '<label>Primes<input id="salBonus" type="number" min="0" step="1" inputmode="numeric" placeholder="0" value="0" oninput="salaryPreview()"></label>' +
      '<label>Retenues diverses<input id="salDed" type="number" min="0" step="1" inputmode="numeric" placeholder="0" value="0" oninput="salaryPreview()"></label>' +
      '<details class="full fin-hours"><summary>Heures supplémentaires, jours fériés, absences et congés</summary><div id="salHoursBox">' + hoursHtml('SN') + '</div></details>' +
      '<div class="full" id="salPreview"></div>' +
      '<div class="full"><button class="fin-btn ok" onclick="finAddSalary()">Créer le bulletin</button></div>' +
      '</div></div>';

    // Totaux par mois
    var months = arr2(sal.by_month);
    h += '<div class="fin-sec"><i data-lucide="calendar"></i>Totaux par mois</div>';
    h += '<div class="fin-box fin-scroll"><table class="fin-table"><thead><tr><th>Mois</th><th class="r">Bulletins</th><th class="r">Brut</th><th class="r">Net</th><th class="r">Charges patronales</th><th class="r">Coût employeur</th><th>Statut</th></tr></thead><tbody>';
    if (!months.length) h += '<tr><td colspan="7" class="fin-muted">Aucun bulletin sur la période.</td></tr>';
    months.forEach(function (m) {
      h += '<tr><td>' + esc2(m.period) + '</td><td class="r">' + n(m.count) + '</td><td class="r">' + money(m.gross) + '</td><td class="r">' + money(m.net) +
        '</td><td class="r">' + money(m.employer_charges) + '</td><td class="r">' + money(m.employer_cost) + '</td><td>' + statusPill(m.status) + '</td></tr>';
    });
    h += '</tbody></table></div>';

    // Totaux par personne
    var persons = arr2(sal.by_person);
    h += '<div class="fin-sec"><i data-lucide="user"></i>Totaux par personne</div>';
    h += '<div class="fin-box fin-scroll"><table class="fin-table"><thead><tr><th>Personne</th><th>Poste</th><th>Mois</th><th class="r">Bulletins</th><th class="r">Brut</th><th class="r">Net</th><th class="r">Coût employeur</th><th class="r">À payer</th></tr></thead><tbody>';
    if (!persons.length) h += '<tr><td colspan="8" class="fin-muted">Aucun salarié sur la période.</td></tr>';
    persons.forEach(function (p) {
      var per = Array.isArray(p.periods) ? p.periods.slice().sort().join(', ') : '';
      h += '<tr><td><b>' + esc2(p.name) + '</b></td><td>' + esc2(p.role || '—') + '</td><td>' + esc2(per) + '</td><td class="r">' + n(p.count) +
        '</td><td class="r">' + money(p.gross) + '</td><td class="r">' + money(p.net) + '</td><td class="r">' + money(p.employer_cost) +
        '</td><td class="r">' + n(p.pending_count) + '</td></tr>';
    });
    h += '</tbody></table></div>';

    // Bulletins du mois
    var list = arr2(typeof DATA !== 'undefined' ? DATA.salaries : []).filter(function (s) {
      return String(s.period || '').slice(0, 7) === FIN.salMonth;
    });
    h += '<div class="fin-sec"><i data-lucide="briefcase"></i>Bulletins de ' + monthLabel(FIN.salMonth) + ' <span class="fin-hint">' + list.length + ' bulletin(s)</span></div>';
    if (!list.length) {
      h += '<div class="fin-box"><div class="fin-muted">Aucun bulletin créé sur ce mois.</div></div>';
    } else {
      list.forEach(function (s) {
        var v = salaryView(s);
        h += '<div class="fin-box">' +
          '<div class="fin-row"><div class="grow"><b>' + esc2(s.employee_name) + '</b> <span class="fin-muted">' + esc2(s.role || '') + ' · ' + esc2(s.period || '') + ' · ' + esc2(v.countryName) + (s.email ? ' · ' + esc2(s.email) : '') + '</span></div>' +
          statusPill(s.status === 'paid' ? 'paye' : 'a_payer') +
          (s.status === 'paid' ? '' : '<button class="fin-btn ok sm" onclick="finPaySalary(\'' + s.id + '\')">Marquer payé</button>') +
          '<button class="fin-btn sm" onclick="dlBulletin(\'' + s.id + '\')">CSV</button>' +
          '<button class="fin-btn sm" onclick="dlBulletinPDF(\'' + s.id + '\')">PDF</button>' +
          '<button class="fin-btn danger sm" onclick="finDeleteSalary(\'' + s.id + '\')">Suppr.</button></div>' +
          '<div class="fin-grid" style="margin-bottom:0;margin-top:8px">' +
            card('Brut', money(v.brut) + ' ' + v.currency, 'base ' + money(s.base_salary) + ' + primes ' + money(s.bonuses) + (n(s.overtime_amount) ? ' + heures majorées ' + money(s.overtime_amount) : '') + (n(s.leave_amount) ? ' + congés ' + money(s.leave_amount) : '') + (n(s.absence_amount) + n(s.leave_deduction) ? ' − absences/congés ' + money(n(s.absence_amount) + n(s.leave_deduction)) : ''), 'ok') +
            card('Retenues salarié', money(v.pension + v.trimf + v.ir + v.ded), v.pensionName + ' ' + money(v.pension) + ' · TRIMF ' + money(v.trimf) + ' · IR ' + money(v.ir) + ' · autres ' + money(v.ded), 'warn') +
            card('Net à payer', money(v.net) + ' ' + v.currency, v.stored ? 'calculé serveur' : 'estimation locale (SQL non exécuté)', 'dark') +
            card('Charges patronales', money(v.charges) + ' ' + v.currency, 'coût employeur ' + money(v.cost), 'ok') +
          '</div>' +
          (v.fiable ? '' : '<div class="fin-alert" style="margin-top:8px">Taux estimatifs pour ' + esc2(v.countryName) + ' — à valider par un comptable local avant usage officiel.</div>') +
          '</div>';
      });
    }
    el.innerHTML = h;
  }

  window.salaryPreview = function () {
    var box = q('salPreview');
    if (!box) return;
    var country = (q('salCountry') || {}).value || 'SN';
    var base = parseFloat((q('salBase') || {}).value) || 0;
    var bonus = parseFloat((q('salBonus') || {}).value) || 0;
    var ded = parseFloat((q('salDed') || {}).value) || 0;
    if (!(base > 0)) { box.innerHTML = ''; return; }
    var token = (window.__finPrevSeq || 0) + 1;
    window.__finPrevSeq = token;
    var hours = payrollReadHours(), args = { p_country: country, p_base_salary: base, p_bonuses: bonus, p_deductions: ded };
    if (hours) args.p_hours = hours;
    apiCall('sentew_admin_salary_preview', args)
      .then(function (r) {
        if (window.__finPrevSeq !== token) return;
        box.innerHTML =
          '<div class="fin-box" style="background:#f7faf8;margin-top:4px">' +
          (r.fiable === false ? '<div class="fin-alert">⚠️ Taux estimatifs pour ' + esc2(r.country) + ' — à faire valider par un comptable local.</div>' : '') +
          '<div class="fin-grid" style="margin-bottom:0">' +
            card('Brut', money(r.brut) + ' ' + esc2(r.currency), 'base + primes' + (hours ? ' + heures et congés' : ''), 'ok') +
            (n(r.overtime_total) ? card('Heures majorées', '+' + money(r.overtime_total), arr2(r.hours_lines).map(function (l) { return esc2(l.label) + ' : ' + n(l.hours) + ' h'; }).join(' · '), 'ok') : '') +
            (n(r.absence_amount) ? card('Absences', '−' + money(r.absence_amount), n(r.absence_hours) + ' h non payées', 'warn') : '') +
            (n(r.leave_allowance) ? card('Congés payés', '+' + money(r.leave_allowance), n(r.leave_days) + ' j · salaire retiré ' + money(r.leave_deduction) + (r.leave_reference_estimated ? ' · référence estimée à 12 x le salaire de base' : ''), 'ok') : '') +
            card(esc2(r.pension_name || 'Retraite'), '−' + money(r.pension_employee), 'part salarié', 'warn') +
            card('TRIMF', '−' + money(r.trimf), 'taxe fixe additionnelle', 'warn') +
            card('Impôt sur le revenu', '−' + money(r.income_tax), 'barème progressif', 'warn') +
            card('Net à payer', money(r.net) + ' ' + esc2(r.currency), 'retenues diverses ' + money(r.deductions), 'dark') +
            card('Coût employeur', money(r.employer_cost) + ' ' + esc2(r.currency), 'charges patronales ' + money(r.employer_charges), 'ok') +
          '</div></div>';
      }).catch(function (e) {
        if (window.__finPrevSeq !== token) return;
        // Repli local : simple estimation, clairement signalée
        if (window.calcBulletinPan) {
          var b = calcBulletinPan(country, base, bonus, ded, hours);
          if (b.errors.length) { box.innerHTML = '<div class="fin-err">' + b.errors.map(esc2).join('<br>') + '</div>'; return; }
          box.innerHTML = '<div class="fin-box" style="background:#f7faf8;margin-top:4px">' +
            '<div class="fin-alert">Calcul serveur indisponible (' + esc2(e.message || e) + ') — estimation locale affichée : exécuter le script SQL pour un calcul de paie officiel.</div>' +
            '<div class="fin-muted">Brut ' + money(b.brut) + ' · retenues ' + money(b.pensionEmp + b.trimf + b.ir + ded) + ' · net <b>' + money(b.net) + '</b> · coût employeur ' + money(b.coutEmployeur) + '</div></div>';
        } else { box.innerHTML = ''; }
      });
  };

  window.finAddSalary = function () {
    var country = (q('salCountry') || {}).value || 'SN';
    var name = (q('salName').value || '').trim();
    var role = (q('salRole').value || '').trim();
    var email = (q('salEmail').value || '').trim();
    var period = q('salPeriod').value;
    var base = parseFloat(q('salBase').value);
    var bonus = parseFloat(q('salBonus').value || '0');
    var ded = parseFloat(q('salDed').value || '0');
    if (!name || !role || !period || !(base > 0)) { toast2('Employé, poste, période et salaire de base requis'); return; }
    if (!(bonus >= 0) || !(ded >= 0)) { toast2('Primes et retenues doivent être positives ou nulles'); return; }
    var args = {
      p_employee_name: name, p_role: role, p_period: period, p_base_salary: base,
      p_bonuses: bonus, p_deductions: ded, p_country: country, p_email: email || null
    };
    // Paramètres du script 08 : envoyés seulement s'ils sont remplis (un bulletin simple passe même sans le script).
    var hours = payrollReadHours(), num = ((q('salNumber') || {}).value || '').trim(), cls = ((q('salClass') || {}).value || '').trim();
    if (hours) args.p_hours = hours;
    if (num) args.p_employee_number = num;
    if (cls) args.p_classification = cls;
    apiCall('sentew_admin_add_salary', args).then(function () {
      toast2('Bulletin créé (ventilation serveur)');
      if (typeof sendDocEmail === 'function' && email) {
        sendDocEmail(email, 'Votre bulletin de paie ' + period, 'Bonjour ' + name + ',\n\nVotre bulletin de paie de la période ' + period + ' est établi. Le PDF signé par la direction vous est remis par l\'administration.\n\nSEN TEW SUARL');
      }
      return loadSalaries();
    }).catch(function (e) {
      var m = String(e.message || e);
      toast2('❌ ' + (/could not find the function/i.test(m) ? 'Exécutez d\'abord le script SQL « 08 - paie heures majorations et conges ».' : m));
    });
  };
  window.finPaySalary = function (id) {
    if (!confirm('Marquer ce bulletin comme payé ? (aucun versement n\'est déclenché par l\'admin)')) return;
    apiCall('sentew_admin_mark_salary_paid', { p_id: id })
      .then(function (ok) {
        toast2(ok ? 'Salaire marqué payé' : 'Bulletin déjà payé');
        var s = arr2(typeof DATA !== 'undefined' ? DATA.salaries : []).filter(function (x) { return String(x.id) === String(id); })[0];
        if (s && typeof sendDocEmail === 'function') {
          var v = salaryView(s);
          if (s.email) sendDocEmail(s.email, 'Votre salaire a été versé', 'Bonjour ' + s.employee_name + ',\n\nVotre salaire net de ' + fmtN(v.net) + ' ' + v.currency + ' (' + (s.period || '') + ') a été versé.\n\nSEN TEW SUARL');
        }
        return loadSalaries();
      }).catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };
  window.finDeleteSalary = function (id) {
    if (!confirm('Supprimer ce bulletin ?')) return;
    apiCall('sentew_admin_delete_salary', { p_id: id })
      .then(function () { toast2('Bulletin supprimé'); return loadSalaries(); })
      .catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };

  /* ============================================================
     BUDGET (+ echeances) — prevu / realise / ecart
     ============================================================ */
  window.renderFinanceBudget = function () {
    injectCss();
    var el = q('budget');
    if (!el) return;
    if (!FIN.budMonth) FIN.budMonth = curMonth();
    el.innerHTML =
      '<div class="fin-head">' +
        '<div><div class="fin-title">Budget & échéances</div>' +
        '<div class="fin-sub">Pour chaque catégorie : prévu (plafond mensuel), réalisé (dépenses du mois) et écart. Le budget est calculé côté serveur ; chaque catégorie a sa ligne et le total est la somme exacte des catégories.</div></div>' +
        '<div class="fin-ctl">' +
          '<label>Mois<input type="month" id="finBudMonth" value="' + FIN.budMonth + '" onchange="finSetBudMonth(this.value)"></label>' +
          '<button class="fin-btn" onclick="finReloadBudget()">Actualiser</button>' +
        '</div>' +
      '</div>' +
      '<div id="finBudBody"><div class="fin-loading">Chargement du budget…</div></div>';
    if (window.lucide) lucide.createIcons();
    loadBudget();
  };
  window.finSetBudMonth = function (v) { if (v) { FIN.budMonth = v; loadBudget(); } };
  window.finReloadBudget = function () { loadBudget(); };

  function loadBudget() {
    var body = q('finBudBody');
    if (!body) return;
    body.innerHTML = '<div class="fin-loading">Chargement du budget…</div>';
    Promise.all([loadOverview(FIN.budMonth), refreshLists()]).then(function (rs) {
      renderBudgetBody(rs[0]);
      if (window.lucide) lucide.createIcons();
      if (typeof renderFiscal === 'function') { try { renderFiscal(); } catch (e) {} }
    }).catch(function (e) {
      body.innerHTML = '<div class="fin-err"><b>Budget indisponible</b> — ' + esc2(e.message || e) +
        '<br><span class="fin-muted">Si le message indique que la fonction n\'existe pas, le script « Correctif Supabase - taxes depenses factures et salaires.sql » n\'est pas encore exécuté.</span>' +
        '<div style="margin-top:8px"><button class="fin-btn" onclick="finReloadBudget()">Réessayer</button></div></div>';
    });
  }

  function renderBudgetBody(ov) {
    var el = q('finBudBody');
    if (!el) return;
    var bud = ov.budget || {};
    var rows = arr2(bud.rows);
    var h = '';
    h += '<div class="fin-grid">' +
      card('Budget prévu', money(bud.total_planned), 'plafonds mensuels cumulés', 'ok') +
      card('Réalisé', money(bud.total_actual), 'dépenses du mois', 'warn') +
      card('Écart', money(bud.total_variance), n(bud.total_variance) >= 0 ? 'reste disponible' : 'dépassement', n(bud.total_variance) >= 0 ? 'ok' : 'bad') +
      '</div>';
    h += '<div class="fin-sec"><i data-lucide="piggy-bank"></i>Budget par catégorie <span class="fin-hint">' + monthLabel(bud.month || FIN.budMonth) + '</span></div>';
    rows.forEach(function (r) {
      var pct = r.pct != null ? Math.max(0, Math.min(100, n(r.pct))) : 0;
      var col = r.pct == null ? '#c9dcd3' : (n(r.pct) >= 100 ? '#c0392b' : (n(r.pct) >= 75 ? '#b07a1f' : '#0f6b4e'));
      h += '<div class="fin-box"><div class="fin-row"><div class="grow"><b>' + esc2(r.label) + '</b>' +
        '<div class="fin-muted">Prévu ' + money(r.planned) + ' · Réalisé ' + money(r.actual) + ' · Écart <b class="' + (n(r.variance) >= 0 ? 'fin-pos' : 'fin-neg') + '">' + money(r.variance) + '</b>' +
        (r.pct != null ? ' · ' + n(r.pct) + ' %' : ' · pas de plafond') + '</div>' +
        '<div class="fin-bar"><i style="width:' + pct + '%;background:' + col + '"></i></div></div>' +
        '<button class="fin-btn sm" onclick="finSetBudgetPrompt(\'' + r.code + '\',' + n(r.planned) + ')">Modifier</button>' +
        (n(r.planned) > 0 ? '<button class="fin-btn danger sm" onclick="finDeleteBudget(\'' + r.code + '\')">Suppr.</button>' : '') +
        '</div></div>';
    });
    h += '<div class="fin-box"><div class="fin-row"><div class="grow"><b>Total général</b></div>' +
      '<div class="r">Prévu ' + money(bud.total_planned) + ' · Réalisé ' + money(bud.total_actual) + ' · Écart ' + money(bud.total_variance) + '</div></div></div>';

    // Echeances
    h += '<div class="fin-sec"><i data-lucide="calendar-clock"></i>Échéances <span class="fin-hint">payer une échéance crée la dépense correspondante</span></div>';
    h += '<div class="fin-box"><div class="fin-form">' +
      '<label>Libellé<input id="echLabel" maxlength="200" placeholder="Ex : Loyer bureau, TVA à payer…"></label>' +
      '<label>Catégorie<select id="echCat">' + CATS.map(function (c) { return '<option value="' + c[0] + '"' + (c[0] === 'autre' ? ' selected' : '') + '>' + c[1] + '</option>'; }).join('') + '</select></label>' +
      '<label>Montant (F)<input id="echAmount" type="number" min="1" step="1" inputmode="numeric" placeholder="50000"></label>' +
      '<label>Échéance<input id="echDate" type="date"></label>' +
      '<label>Récurrence<select id="echRec"><option value="none">Une seule fois</option><option value="mensuelle">Mensuelle</option><option value="annuelle">Annuelle</option></select></label>' +
      '<div class="full"><button class="fin-btn" onclick="finAddEcheance()">+ Ajouter l\'échéance</button></div>' +
      '</div></div>';
    var echList = arr2(typeof DATA !== 'undefined' ? DATA.echeances : []);
    var today = todayIso();
    if (!echList.length) {
      h += '<div class="fin-box"><div class="fin-muted">Aucune échéance enregistrée.</div></div>';
    } else {
      echList.slice().sort(function (a, b) { return String(a.due_date || '').localeCompare(String(b.due_date || '')); }).forEach(function (e) {
        var paid = e.status === 'paid';
        var late = !paid && e.due_date && String(e.due_date).slice(0, 10) < today;
        h += '<div class="fin-box"><div class="fin-row"><div class="grow"><b>' + esc2(e.label) + '</b> <span class="fin-muted">' + esc2(catLabel(catNorm(e.category))) +
          ' · échéance ' + dLbl(e.due_date) + (e.recurring && e.recurring !== 'none' ? ' · ' + esc2(e.recurring) : '') + '</span></div>' +
          '<div class="r">' + money(e.amount) + '</div>' +
          (paid ? statusPill('paye') : statusPill(late ? 'retard' : 'a_payer')) +
          (paid ? '' : '<button class="fin-btn ok sm" onclick="finPayEcheance(\'' + e.id + '\')">Payée → dépense</button>') +
          '<button class="fin-btn danger sm" onclick="finDeleteEcheance(\'' + e.id + '\')">Suppr.</button>' +
          '</div></div>';
      });
    }
    el.innerHTML = h;
  }

  window.finSetBudgetPrompt = function (code, current) {
    var v = prompt('Plafond mensuel pour ' + catLabel(code) + ' (F) :', current || '');
    if (v === null) return;
    var amt = parseFloat(v);
    if (!(amt >= 0)) { toast2('Montant invalide'); return; }
    apiCall('sentew_admin_set_budget', { p_category: code, p_monthly_limit: amt })
      .then(function () { toast2('Budget enregistré'); return loadBudget(); })
      .catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };
  window.finDeleteBudget = function (code) {
    if (!confirm('Supprimer la limite ' + catLabel(code) + ' ?')) return;
    apiCall('sentew_admin_delete_budget', { p_category: code })
      .then(function () { toast2('Limite supprimée'); return loadBudget(); })
      .catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };
  window.finAddEcheance = function () {
    var label = (q('echLabel').value || '').trim();
    var cat = q('echCat').value;
    var amount = parseFloat(q('echAmount').value);
    var due = q('echDate').value;
    var rec = q('echRec').value;
    if (!label || !(amount > 0) || !due) { toast2('Libellé, montant et date requis'); return; }
    apiCall('sentew_admin_add_echeance', { p_label: label, p_category: cat, p_amount: amount, p_due_date: due, p_recurring: rec })
      .then(function () { toast2('Échéance ajoutée'); return loadBudget(); })
      .catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };
  window.finPayEcheance = function (id) {
    var e = arr2(typeof DATA !== 'undefined' ? DATA.echeances : []).filter(function (x) { return String(x.id) === String(id); })[0];
    if (!confirm('Marquer « ' + ((e && e.label) || 'cette échéance') + ' » payée ?\nUne dépense sera créée automatiquement en comptabilité' + (e && e.recurring && e.recurring !== 'none' ? ' et la prochaine échéance sera ajoutée.' : '.'))) return;
    apiCall('sentew_admin_pay_echeance', { p_id: id })
      .then(function (ok) { toast2(ok ? 'Échéance payée — dépense créée' : 'Échéance déjà payée ou introuvable'); return loadBudget(); })
      .catch(function (err) { toast2('❌ ' + (err.message || err)); });
  };
  window.finDeleteEcheance = function (id) {
    if (!confirm('Supprimer cette échéance ?')) return;
    apiCall('sentew_admin_delete_echeance', { p_id: id })
      .then(function () { toast2('Échéance supprimée'); return loadBudget(); })
      .catch(function (e) { toast2('❌ ' + (e.message || e)); });
  };
})();
