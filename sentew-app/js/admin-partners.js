/* SEN TEW — Admin : écran Partenaires (portail partenaire livraison + clés d'API).
   S'appuie sur les RPC admin sentew_admin_partner* (session admin obligatoire côté serveur).
   Aucune table n'est lue directement : tout passe par les RPC SECURITY DEFINER. */
(function () {
  'use strict';

  var PM = {
    partners: [],
    counts: { en_attente: 0, valide: 0, suspendu: 0 },
    orders: [],
    selectedOrder: null,
    lastPlainKey: null,
    lastPlainPartner: null,
    search: '',
    timer: null,
    modalPartner: null,
    superOverview: null,
    superMissions: [],
    superOffers: [],
    superTariffs: [],
    superMissing: 0,
    supTab: 'missions',
    tariffPartner: null
  };

  var LABELS = {
    a_collecter: 'À collecter', collecte: 'Collecté', en_livraison: 'En livraison', livre: 'Livré',
    client_absent: 'Client absent', retourne: 'Retourné', incident: 'Incident signalé',
    en_attente: 'En attente', valide: 'Validé', suspendu: 'Suspendu',
    proposee: 'Proposée', acceptee: 'Acceptée', refusee: 'Refusée', expiree: 'Expirée', annulee: 'Annulée'
  };
  var TONES = {
    a_collecter: 'pending', collecte: 'in_delivery', en_livraison: 'in_delivery', livre: 'delivered',
    client_absent: 'pending', retourne: 'draft', incident: 'rejected',
    en_attente: 'pending', valide: 'active', suspendu: 'rejected',
    proposee: 'pending', acceptee: 'active', refusee: 'rejected', expiree: 'draft', annulee: 'draft'
  };

  function escA(s) {
    if (typeof esc === 'function') return esc(s);
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toastA(m) { if (typeof toast === 'function') toast(m); }
  function dateA(d) {
    if (!d) return '—';
    try {
      var x = new Date(d);
      return x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) + ' ' +
        x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return '—'; }
  }
  function moneyA(n) {
    return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' F';
  }
  function setBadgeA(id, n) {
    var el = document.getElementById(id);
    if (!el) return;
    if (n > 0) { el.textContent = n > 9 ? '9+' : String(n); el.style.display = 'inline-flex'; }
    else { el.textContent = ''; el.style.display = 'none'; }
  }
  function findPartner(id) {
    for (var i = 0; i < PM.partners.length; i++) if (PM.partners[i].id === id) return PM.partners[i];
    return null;
  }

  /* ---------- Styles injectés (une seule fois) ---------- */
  function injectStyles() {
    if (document.getElementById('pmStyles')) return;
    var st = document.createElement('style');
    st.id = 'pmStyles';
    st.textContent = '' +
      '.pm-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:4px 0 12px}' +
      '.pm-links{display:flex;gap:8px;flex-wrap:wrap}' +
      '.pm-link{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:10px;background:var(--ui-surface,#fff);border:1.5px solid var(--ui-border,#d7ded9);color:var(--ui-green,#0f6b4e);font-size:12px;font-weight:800;text-decoration:none;cursor:pointer}' +
      '.pm-sub{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;color:var(--ui-text-2,#5b7a70);margin:16px 0 8px;display:flex;align-items:center;gap:6px}' +
      '.pm-card{background:var(--ui-surface,#fff);color:var(--ui-text,#0a1f17);border-radius:16px;padding:14px;margin-bottom:10px;box-shadow:0 2px 10px rgba(10,31,23,.06);border:1px solid var(--ui-border,#edf2ef)}' +
      '.pm-card .pm-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap}' +
      '.pm-nm{font-size:14px;font-weight:800;color:var(--ui-text,#0a1f17)}' +
      '.pm-meta{font-size:11.5px;color:var(--ui-text-2,#7a938a);line-height:1.55;margin-top:2px}' +
      '.pm-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}' +
      '.pm-btn{padding:8px 12px;border-radius:10px;border:1.5px solid var(--ui-border,#d7ded9);background:var(--ui-surface,#fff);color:var(--ui-green,#0f6b4e);font-size:11.5px;font-weight:800;cursor:pointer;font-family:inherit}' +
      '.pm-btn.ok{background:#0f6b4e;border-color:#0f6b4e;color:#fff}' +
      '.pm-btn.warn{background:rgba(201,154,75,.16);border-color:rgba(201,154,75,.4);color:#7a5410}' +
      '.pm-btn.danger{background:rgba(192,57,43,.12);border-color:rgba(192,57,43,.3);color:#b5342a}' +
      '.pm-btn.plain{background:var(--ui-surface-2,#f5f7f6);border-color:var(--ui-border,#e3e9e6);color:var(--ui-text-2,#40564d)}' +
      'html[data-theme="dark"] .pm-btn.warn{color:#e0b15e}' +
      'html[data-theme="dark"] .pm-btn.danger{color:#f08a80}' +
      'html[data-theme="dark"] .pm-btn:not(.ok):not(.warn):not(.danger){color:#4fd1a0}' +
      '.pm-overlay{position:fixed;inset:0;background:rgba(8,22,16,.55);z-index:9999;display:none;align-items:center;justify-content:center;padding:14px}' +
      '.pm-overlay.on{display:flex}' +
      '.pm-box{background:var(--ui-surface,#fff);color:var(--ui-text,#0a1f17);border-radius:20px;width:100%;max-width:560px;max-height:90vh;overflow-y:auto;padding:18px;box-shadow:0 20px 50px rgba(0,0,0,.35)}' +
      '.pm-box h3{font-size:16px;font-weight:900;margin:0 0 4px;color:var(--ui-text,#0a1f17);display:flex;align-items:center;justify-content:space-between;gap:8px}' +
      '.pm-box p.pm-lead{font-size:12px;color:var(--ui-text-2,#6b7c74);margin:0 0 12px;line-height:1.5}' +
      '.pm-close{border:none;background:var(--ui-surface-2,#f2f5f3);width:32px;height:32px;border-radius:50%;cursor:pointer;font-size:15px;color:var(--ui-text-2,#40564d);flex-shrink:0}' +
      '.pm-field{margin-bottom:10px}' +
      '.pm-label{display:block;font-size:11px;font-weight:800;color:var(--ui-text-2,#5b7a70);margin-bottom:5px;text-transform:uppercase;letter-spacing:.4px}' +
      '.pm-input,.pm-select{width:100%;padding:11px 12px;border:1.5px solid var(--ui-border,#d7ded9);border-radius:11px;font:inherit;font-size:13px;background:var(--ui-surface,#fff);color:var(--ui-text,#0a1f17)}' +
      '.pm-input:focus,.pm-select:focus{outline:none;border-color:#0f6b4e}' +
      '.pm-row{display:flex;gap:6px;align-items:center;padding:9px 10px;border:1.5px solid var(--ui-border,#e7edea);border-radius:11px;margin-bottom:6px;cursor:pointer;font-size:12.5px;background:var(--ui-surface,#fff)}' +
      '.pm-row.on{border-color:#0f6b4e;background:rgba(15,107,78,.12)}' +
      '.pm-row .pm-r1{font-weight:800;color:var(--ui-text,#0a1f17)}' +
      '.pm-row .pm-r2{font-size:11px;color:var(--ui-text-2,#7a938a)}' +
      '.pm-plain{background:rgba(15,107,78,.10);border:1.5px solid rgba(15,107,78,.35);border-radius:14px;padding:12px;margin-bottom:12px}' +
      '.pm-plain .pm-key{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12.5px;font-weight:800;word-break:break-all;color:var(--ui-text,#0a1f17);background:var(--ui-surface,#fff);border:1px solid var(--ui-border,#d7e6dd);border-radius:9px;padding:9px;margin:8px 0}' +
      '.pm-err{color:#b5342a;font-size:12px;font-weight:700;margin-top:8px;min-height:16px}' +
      'html[data-theme="dark"] .pm-err{color:#f08a80}' +
      '.pm-ok{color:#0f6b4e;font-size:12px;font-weight:700;margin-top:8px}' +
      '.pm-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}' +
      '.pm-kpi{background:var(--ui-surface,#fff);border-radius:14px;padding:11px 8px;text-align:center;box-shadow:0 2px 8px rgba(10,31,23,.06);border-left:4px solid #0f6b4e}' +
      '.pm-kpi.warn{border-left-color:#c99a4b}.pm-kpi.danger{border-left-color:#c0392b}' +
      '.pm-kpi b{display:block;font-size:19px;font-weight:900;color:var(--ui-text,#0a1f17)}' +
      '.pm-kpi span{font-size:10px;font-weight:800;color:var(--ui-text-2,#7a938a);text-transform:uppercase;letter-spacing:.3px}' +
      '.pm-empty{font-size:12.5px;color:var(--ui-text-3,#8aa69c);text-align:center;padding:18px 10px}' +
      '.pm-check{display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:var(--ui-text,#0a1f17);margin:8px 0}';
    document.head.appendChild(st);
  }

  /* ---------- Modale ---------- */
  function ensureModal() {
    if (document.getElementById('pmOverlay')) return;
    var o = document.createElement('div');
    o.id = 'pmOverlay';
    o.className = 'pm-overlay';
    o.innerHTML = '<div class="pm-box" id="pmBox"></div>';
    document.body.appendChild(o);
    o.addEventListener('click', function (e) { if (e.target === o) closeModal(); });
  }
  function openModal(html) {
    ensureModal();
    document.getElementById('pmBox').innerHTML = html;
    document.getElementById('pmOverlay').classList.add('on');
    if (window.lucide) lucide.createIcons();
  }
  function closeModal() {
    var o = document.getElementById('pmOverlay');
    if (o) o.classList.remove('on');
    PM.modalPartner = null; PM.selectedOrder = null; PM.lastPlainKey = null; PM.lastPlainPartner = null;
  }
  function modalHeader(title) {
    return '<h3><span>' + escA(title) + '</span><button class="pm-close" type="button" data-act="modal-close" aria-label="Fermer">✕</button></h3>';
  }
  function showErr(id, msg) { var e = document.getElementById(id); if (e) { e.textContent = msg || ''; } }

  /* ---------- Données ---------- */
  window.updatePartnersBadge = function () {
    rpc('sentew_admin_partners_list', {}).then(function (j) {
      if (j && j.ok) {
        PM.counts = j.counts || PM.counts;
        setBadgeA('nbPart', PM.counts.en_attente || 0);
      }
    });
  };

  window.renderPartners = function () {
    injectStyles();
    var panel = document.getElementById('partenaires');
    if (!panel) return;
    panel.innerHTML = '<div class="pm-empty">Chargement des partenaires…</div>';
    Promise.all([
      rpc('sentew_admin_partners_list', {}),
      rpc('sentew_admin_partner_missions_list', {}),
      rpc('sentew_admin_partner_keys_list', {}),
      rpc('sentew_admin_logistics_overview', {}),
      rpc('sentew_admin_logistics_missions_list', {}),
      rpc('sentew_admin_logistics_offers_list', {}),
      rpc('sentew_admin_partner_tariffs_list', {})
    ]).then(function (res) {
      var pj = res[0], mj = res[1], kj = res[2];
      if (!pj || !pj.ok) {
        panel.innerHTML = '<div class="pm-empty">' + escA((pj && (pj.__err || pj.message)) || 'Impossible de charger les partenaires.') + '</div>';
        return;
      }
      PM.partners = (pj.partners || []).map(function (p) {
        p._missions = (mj && mj.ok && mj.missions) ? mj.missions.filter(function (m) { return m.partner_id === p.id; }) : [];
        p._keys = (kj && kj.ok && kj.keys) ? kj.keys.filter(function (k) { return k.partner_id === p.id; }) : [];
        return p;
      });
      PM.counts = pj.counts || PM.counts;
      PM.superOverview = (res[3] && res[3].ok) ? (res[3].counts || {}) : null;
      PM.superMissions = (res[4] && res[4].ok && res[4].missions) ? res[4].missions : [];
      PM.superOffers = (res[5] && res[5].ok && res[5].offers) ? res[5].offers : [];
      PM.superTariffs = (res[6] && res[6].ok && res[6].tariffs) ? res[6].tariffs : [];
      PM.superMissing = (res[6] && res[6].ok) ? (res[6].missing_valides || 0) : 0;
      setBadgeA('nbPart', PM.counts.en_attente || 0);
      renderPanel();
    });
  };

  function partnerCard(p) {
    var tone = TONES[p.status] || '';
    var pending = p.status === 'en_attente';
    var btns = '';
    if (pending) {
      btns += '<button class="pm-btn ok" type="button" data-act="validate" data-id="' + p.id + '">✅ Valider le partenaire</button>';
      btns += '<button class="pm-btn warn" type="button" data-act="suspend" data-id="' + p.id + '">⏸️ Suspendre</button>';
    } else if (p.status === 'valide') {
      btns += '<button class="pm-btn ok" type="button" data-act="assign" data-id="' + p.id + '">📦 Attribuer un colis</button>';
      btns += '<button class="pm-btn" type="button" data-act="missions" data-id="' + p.id + '">🗂️ Missions (' + p._missions.length + ')</button>';
      btns += '<button class="pm-btn" type="button" data-act="keys" data-id="' + p.id + '">🔑 Clés API (' + p._keys.filter(function (k) { return k.status === 'active'; }).length + ')</button>';
      btns += '<button class="pm-btn warn" type="button" data-act="suspend" data-id="' + p.id + '">⏸️ Suspendre</button>';
    } else {
      btns += '<button class="pm-btn ok" type="button" data-act="validate" data-id="' + p.id + '">✅ Réactiver</button>';
      btns += '<button class="pm-btn" type="button" data-act="missions" data-id="' + p.id + '">🗂️ Missions (' + p._missions.length + ')</button>';
      btns += '<button class="pm-btn" type="button" data-act="keys" data-id="' + p.id + '">🔑 Clés API (' + p._keys.filter(function (k) { return k.status === 'active'; }).length + ')</button>';
    }
    return '<div class="pm-card">' +
      '<div class="pm-top"><div>' +
        '<div class="pm-nm">' + escA(p.company_name) + (p.activity ? ' <span style="font-weight:600;color:#7a938a;font-size:11.5px">· ' + escA(p.activity) + '</span>' : '') + '</div>' +
        '<div class="pm-meta">' + escA(p.contact_name || '') + (p.email ? ' · ' + escA(p.email) : '') + (p.phone ? ' · ' + escA(p.phone) : '') + (p.city ? ' · ' + escA(p.city) : '') + '</div>' +
        '<div class="pm-meta">Inscrit le ' + dateA(p.created_at) + (p.validated_at ? ' · Validé le ' + dateA(p.validated_at) : '') + '</div>' +
        '<div class="pm-meta">Missions : ' + (p._missions.length || 0) + ' · livrées : ' + (p.missions_delivered || 0) + ' · clés actives : ' + (p._keys.filter(function (k) { return k.status === 'active'; }).length) + '</div>' +
      '</div><span class="pill ' + tone + '">' + escA(LABELS[p.status] || p.status) + '</span></div>' +
      '<div class="pm-actions">' + btns + '</div></div>';
  }

  function renderPanel() {
    var panel = document.getElementById('partenaires');
    if (!panel) return;
    var pending = PM.partners.filter(function (p) { return p.status === 'en_attente'; });
    var others = PM.partners.filter(function (p) { return p.status !== 'en_attente'; });
    var h = '';
    h += '<div class="pm-head"><div class="pm-links">' +
      '<a class="pm-link" href="partenaire.html" target="_blank" rel="noopener"><i data-lucide="external-link" style="width:14px;height:14px"></i> Portail partenaire</a>' +
      '<a class="pm-link" href="doc-api-partenaire.md" target="_blank" rel="noopener"><i data-lucide="file-text" style="width:14px;height:14px"></i> Doc API</a>' +
      '<button class="pm-link" type="button" data-act="refresh"><i data-lucide="refresh-cw" style="width:14px;height:14px"></i> Actualiser</button>' +
      '</div></div>';
    h += '<div class="pm-kpis">' +
      '<div class="pm-kpi warn"><b>' + (PM.counts.en_attente || 0) + '</b><span>En attente</span></div>' +
      '<div class="pm-kpi"><b>' + (PM.counts.valide || 0) + '</b><span>Validés</span></div>' +
      '<div class="pm-kpi danger"><b>' + (PM.counts.suspendu || 0) + '</b><span>Suspendus</span></div>' +
      '</div>';
    if (!PM.partners.length) {
      h += '<div class="pm-card"><div class="pm-empty">Aucun partenaire pour le moment. Les demandes d\'inscription arrivent ici pour validation.</div></div>';
      panel.innerHTML = h; if (window.lucide) lucide.createIcons();
      return;
    }
    h += '<div class="pm-sub"><i data-lucide="hourglass" style="width:14px;height:14px"></i> Demandes en attente (' + pending.length + ')</div>';
    h += pending.length ? pending.map(partnerCard).join('') : '<div class="pm-card"><div class="pm-empty">Aucune demande en attente.</div></div>';
    h += '<div class="pm-sub"><i data-lucide="users" style="width:14px;height:14px"></i> Partenaires validés et suspendus (' + others.length + ')</div>';
    h += others.length ? others.map(partnerCard).join('') : '<div class="pm-card"><div class="pm-empty">Aucun partenaire validé pour le moment.</div></div>';
    h += supervisionHtml();
    h += '<div class="pm-card" style="background:#f7faf8"><div class="pm-meta">Règles : le vendeur choisit lui-même son partenaire (prix et distance affichés) ou un livreur autonome ; l\'admin garde la supervision et l\'attribution d\'override ci-dessus. Un partenaire ne voit que les colis qui lui sont attribués ; un colis déjà attribué ne peut pas l\'être deux fois ; une mission commencée ne peut plus être retirée. Les clés d\'API sont affichées une seule fois à la création (seul un hash est conservé en base).</div></div>';
    panel.innerHTML = h;
    if (window.lucide) lucide.createIcons();
  }

  /* ---------- Supervision logistique (vendeur / partenaires / livreurs autonomes) ---------- */
  function moneyF(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' F'; }
  function kmF(n) { if (n === null || n === undefined || n === '') return '—'; return (Math.round(Number(n) * 10) / 10).toLocaleString('fr-FR') + ' km'; }
  function hF(n) { if (n === null || n === undefined || n === '') return ''; var v = Number(n); return v ? (v >= 24 ? (Math.round(v / 24 * 10) / 10).toLocaleString('fr-FR') + ' j' : v.toLocaleString('fr-FR') + ' h') : ''; }
  function supervisionHtml() {
    var c = PM.superOverview;
    if (!c) return '';
    var h = '<div class="pm-sub"><i data-lucide="truck" style="width:14px;height:14px"></i> Supervision logistique <button class="pm-btn plain" type="button" data-act="sup-refresh" style="margin-left:auto;padding:5px 9px;font-size:11px">Actualiser</button></div>';
    h += '<div class="pm-kpis">' +
      '<div class="pm-kpi"><b>' + (c.partners_valides || 0) + '</b><span>Partenaires validés</span><div class="pm-meta" style="text-align:center">' + (c.partners_avec_grille || 0) + ' avec grille' + ((c.partners_sans_grille || 0) ? ' · ' + c.partners_sans_grille + ' sans' : '') + '</div></div>' +
      '<div class="pm-kpi"><b>' + (c.missions_en_cours || 0) + '</b><span>Missions en cours</span><div class="pm-meta" style="text-align:center">' + (c.missions_total || 0) + ' au total</div></div>' +
      '<div class="pm-kpi warn"><b>' + (c.offres_proposees || 0) + '</b><span>Offres en attente</span><div class="pm-meta" style="text-align:center">' + (c.offres_acceptees || 0) + ' acceptées · ' + (c.offres_refusees || 0) + ' refusées</div></div>' +
      '<div class="pm-kpi"><b>' + (c.livreurs_disponibles || 0) + '</b><span>Livreurs disponibles</span><div class="pm-meta" style="text-align:center">' + (c.livreurs_total || 0) + ' inscrits</div></div>' +
      '<div class="pm-kpi danger"><b>' + (c.missions_incident || 0) + ' · ' + (c.litiges_ouverts || 0) + '</b><span>Incidents · litiges</span><div class="pm-meta" style="text-align:center">ouverts</div></div>' +
      '<div class="pm-kpi"><b>' + (c.missions_source_vendeur || 0) + ' / ' + (c.missions_source_admin || 0) + '</b><span>Source vendeur / admin</span><div class="pm-meta" style="text-align:center">missions partenaires</div></div>' +
      '</div>';
    h += '<div class="pm-links" style="margin-bottom:10px">' +
      '<button class="pm-link" type="button" data-act="sup-tab" data-id="missions" style="' + (PM.supTab === 'missions' ? 'background:#0f6b4e;color:#fff;border-color:#0f6b4e' : '') + '">🗂️ Missions (' + PM.superMissions.length + ')</button>' +
      '<button class="pm-link" type="button" data-act="sup-tab" data-id="offers" style="' + (PM.supTab === 'offers' ? 'background:#0f6b4e;color:#fff;border-color:#0f6b4e' : '') + '">🛵 Offres livreurs (' + PM.superOffers.length + ')</button>' +
      '<button class="pm-link" type="button" data-act="sup-tab" data-id="tariffs" style="' + (PM.supTab === 'tariffs' ? 'background:#0f6b4e;color:#fff;border-color:#0f6b4e' : '') + '">💰 Grilles tarifaires (' + PM.superTariffs.length + ')</button>' +
      '</div>';
    if (PM.supTab === 'missions') {
      h += PM.superMissions.length ? PM.superMissions.slice(0, 60).map(function (m) {
        var tone = TONES[m.status] || '';
        return '<div class="pm-card" style="padding:11px"><div class="pm-top"><div>' +
          '<div class="pm-nm" style="font-family:ui-monospace,Menlo,Consolas,monospace">' + escA(m.tracking_code || '') + '</div>' +
          '<div class="pm-meta">Partenaire : ' + escA(m.partner_name || '—') + (m.source === 'vendeur' ? ' · confiée par ' + escA(m.vendor_name || 'vendeur') : ' · attribuée par l\'équipe') + '</div>' +
          '<div class="pm-meta">' + escA(m.city || '') + (m.quoted_fee != null ? ' · ' + moneyF(m.quoted_fee) : '') + (m.quoted_distance_km != null ? ' · ' + kmF(m.quoted_distance_km) : '') + (m.quoted_delay_hours != null ? ' · ' + hF(m.quoted_delay_hours) : '') + ' · ' + dateA(m.assigned_at) + '</div>' +
          '</div><span class="pill ' + tone + '">' + escA(LABELS[m.status] || m.status || '') + '</span></div></div>';
      }).join('') : '<div class="pm-card"><div class="pm-empty">Aucune mission partenaire pour le moment.</div></div>';
    } else if (PM.supTab === 'offers') {
      h += PM.superOffers.length ? PM.superOffers.slice(0, 60).map(function (f) {
        var tone = TONES[f.status] || '';
        return '<div class="pm-card" style="padding:11px"><div class="pm-top"><div>' +
          '<div class="pm-nm" style="font-family:ui-monospace,Menlo,Consolas,monospace">' + escA(f.tracking_code || '') + '</div>' +
          '<div class="pm-meta">' + escA(f.driver_name || 'Livreur') + (f.driver_vehicle ? ' · ' + escA(f.driver_vehicle) : '') + (f.driver_plate ? ' · ' + escA(f.driver_plate) : '') + (f.vendor_name ? ' · vendeur : ' + escA(f.vendor_name) : '') + '</div>' +
          '<div class="pm-meta">' + moneyF(f.fee_fcfa) + (f.distance_total_km != null ? ' · ' + kmF(f.distance_total_km) + ' (vendeur ' + kmF(f.distance_vendor_km) + ', client ' + kmF(f.distance_client_km) + ')' : '') + ' · proposée ' + dateA(f.offered_at) + (f.responded_at ? ' · réponse ' + dateA(f.responded_at) : '') + '</div>' +
          '</div><span class="pill ' + tone + '">' + escA(LABELS[f.status] || f.status || '') + '</span></div></div>';
      }).join('') : '<div class="pm-card"><div class="pm-empty">Aucune offre aux livreurs autonomes pour le moment.</div></div>';
    } else if (PM.supTab === 'tariffs') {
      if (!PM.superTariffs.length) {
        h += '<div class="pm-card"><div class="pm-empty">Aucun partenaire inscrit.</div></div>';
      } else {
        if (PM.superMissing > 0) {
          h += '<div class="pm-card" style="background:#fffbeb;border-color:#fde68a"><div class="pm-meta" style="color:#8a6100"><b>' + PM.superMissing + ' partenaire(s) validé(s) sans grille tarifaire</b> : ils ne peuvent pas être choisis par les vendeurs tant qu\'ils n\'ont pas renseigné leurs tarifs.</div></div>';
        }
        h += PM.superTariffs.map(function (t) {
          var zones = (t.zones || []).map(function (z) { return z.city + ' (' + moneyF(z.base_fee) + ' + ' + moneyF(z.per_km) + '/km)'; }).join(', ');
          return '<div class="pm-card" style="padding:11px"><div class="pm-top"><div>' +
            '<div class="pm-nm">' + escA(t.company_name) + ' <span style="font-weight:600;color:#7a938a;font-size:11px">· ' + escA(t.city || '') + '</span></div>' +
            (t.has_tariff ?
              '<div class="pm-meta">Base ' + moneyF(t.base_fee) + ' · ' + moneyF(t.per_km) + '/km · ' + moneyF(t.per_kg) + '/kg · min ' + moneyF(t.min_fee) +
              (t.intercity_per_km != null ? ' · longue distance ' + moneyF(t.intercity_per_km) + '/km' : '') +
              (t.delay_hours != null ? ' · délai ' + hF(t.delay_hours) : '') + '</div>' +
              (zones ? '<div class="pm-meta">Villes : ' + escA(zones) + '</div>' : '<div class="pm-meta">Aucun tarif par ville</div>')
              : '<div class="pm-meta" style="color:#8a6100;font-weight:700">Grille non renseignée</div>') +
            '</div><span class="pill ' + (t.status === 'valide' ? 'active' : (t.status === 'suspendu' ? 'rejected' : 'pending')) + '">' + escA(LABELS[t.status] || t.status) + '</span></div>' +
            '<div class="pm-actions"><button class="pm-btn" type="button" data-act="sup-tariff-edit" data-id="' + t.partner_id + '">✏️ Corriger la grille</button></div></div>';
        }).join('');
      }
    }
    return h;
  }
  function openTariffModal(partnerId) {
    var t = null;
    PM.superTariffs.forEach(function (x) { if (x.partner_id === partnerId) t = x; });
    if (!t) return;
    PM.tariffPartner = t;
    openModal(modalHeader('Grille tarifaire — ' + t.company_name) +
      '<p class="pm-lead">Supervision : vous pouvez corriger la grille par défaut. Les tarifs par ville restent gérés par le partenaire dans son portail.</p>' +
      '<div class="pm-field"><label class="pm-label" for="stBase">Prix de base (FCFA)</label><input class="pm-input" id="stBase" type="number" min="0" value="' + (t.has_tariff ? t.base_fee : '') + '"></div>' +
      '<div class="pm-field"><label class="pm-label" for="stKm">Prix au km (FCFA)</label><input class="pm-input" id="stKm" type="number" min="0" value="' + (t.has_tariff ? t.per_km : '') + '"></div>' +
      '<div class="pm-field"><label class="pm-label" for="stKg">Prix au kg (FCFA)</label><input class="pm-input" id="stKg" type="number" min="0" value="' + (t.has_tariff ? t.per_kg : '') + '"></div>' +
      '<div class="pm-field"><label class="pm-label" for="stMin">Minimum (FCFA)</label><input class="pm-input" id="stMin" type="number" min="0" value="' + (t.has_tariff ? t.min_fee : '') + '"></div>' +
      '<div class="pm-field"><label class="pm-label" for="stInter">Longue distance — prix au km (facultatif)</label><input class="pm-input" id="stInter" type="number" min="0" value="' + (t.intercity_per_km != null ? t.intercity_per_km : '') + '"></div>' +
      '<div class="pm-field"><label class="pm-label" for="stDelay">Délai estimé en heures (facultatif)</label><input class="pm-input" id="stDelay" type="number" min="0" step="0.5" value="' + (t.delay_hours != null ? t.delay_hours : '') + '"></div>' +
      '<div class="pm-err" id="stErr"></div>' +
      '<div style="display:flex;gap:8px;margin-top:10px"><button class="pm-btn plain" type="button" data-act="modal-close" style="flex:1">Annuler</button>' +
      '<button class="pm-btn ok" type="button" data-act="sup-tariff-save" style="flex:2">Enregistrer la grille</button></div>');
  }
  function saveAdminTariff() {
    var t = PM.tariffPartner;
    if (!t) return;
    function n(id){ var v = String((document.getElementById(id) || {}).value || '').replace(',', '.').trim(); return v === '' ? null : Number(v); }
    var base = n('stBase'), km = n('stKm'), kg = n('stKg'), min = n('stMin');
    if (base === null || km === null || kg === null || min === null || isNaN(base) || isNaN(km) || isNaN(kg) || isNaN(min) || base < 0 || km < 0 || kg < 0 || min < 0) {
      showErr('stErr', 'Renseignez des montants valides (nombres positifs).'); return;
    }
    var def = { base_fee: base, per_km: km, per_kg: kg, min_fee: min };
    var inter = n('stInter'); def.intercity_per_km = (inter === null || isNaN(inter) || inter < 0) ? null : inter;
    var delay = n('stDelay'); def.delay_hours = (delay === null || isNaN(delay) || delay < 0) ? null : delay;
    rpc('sentew_admin_partner_tariff_save', { p_partner_id: t.partner_id, p_default: def, p_zones: null }).then(function (j) {
      if (!j || !j.ok) { showErr('stErr', (j && (j.message || j.__err)) || 'Enregistrement impossible.'); return; }
      closeModal();
      toastA('Grille tarifaire mise à jour');
      window.renderPartners();
    });
  }

  /* ---------- Actions (délégation) ---------- */
  function setStatus(id, status) {
    rpc('sentew_admin_partner_set_status', { p_partner_id: id, p_status: status }).then(function (j) {
      if (j && j.ok) { toastA(status === 'valide' ? 'Partenaire validé ✅' : 'Partenaire suspendu'); window.renderPartners(); }
      else toastA('❌ ' + ((j && (j.message || j.__err)) || 'Action impossible'));
    });
  }

  function openAssignModal(partnerId) {
    var p = findPartner(partnerId);
    if (!p) return;
    PM.modalPartner = p; PM.selectedOrder = null; PM.search = '';
    openModal(modalHeader('Attribuer un colis — ' + p.company_name) +
      '<p class="pm-lead">Recherchez une commande sans mission partenaire, puis attribuez-la. Le colis rejoint uniquement ce partenaire.</p>' +
      '<div class="pm-field"><input class="pm-input" id="pmOrderSearch" type="search" placeholder="Numéro SEN TEW, client, téléphone…" value=""></div>' +
      '<div id="pmOrdersList"><div class="pm-empty">Recherche…</div></div>' +
      '<label class="pm-check"><input type="checkbox" id="pmProofReq"> Preuve de remise requise pour cette mission</label>' +
      '<div class="pm-err" id="pmAssignErr"></div>' +
      '<div style="display:flex;gap:8px;margin-top:10px"><button class="pm-btn plain" type="button" data-act="modal-close" style="flex:1">Annuler</button>' +
      '<button class="pm-btn ok" type="button" data-act="assign-confirm" id="pmAssignBtn" style="flex:2">Attribuer au partenaire</button></div>');
    loadAvailableOrders('');
    var inp = document.getElementById('pmOrderSearch');
    if (inp) {
      inp.addEventListener('input', function () {
        clearTimeout(PM.timer);
        var val = this.value;
        PM.timer = setTimeout(function () { loadAvailableOrders(val); }, 220);
      });
    }
  }
  function loadAvailableOrders(q) {
    var list = document.getElementById('pmOrdersList');
    if (list) list.innerHTML = '<div class="pm-empty">Recherche…</div>';
    rpc('sentew_admin_partner_orders_available', { p_search: q || null }).then(function (j) {
      if (!j || !j.ok) { if (list) list.innerHTML = '<div class="pm-empty">' + escA((j && (j.message || j.__err)) || 'Recherche impossible.') + '</div>'; return; }
      PM.orders = j.orders || [];
      renderAvailableOrders();
    });
  }
  function renderAvailableOrders() {
    var list = document.getElementById('pmOrdersList');
    if (!list) return;
    if (!PM.orders.length) { list.innerHTML = '<div class="pm-empty">Aucune commande sans mission partenaire.</div>'; return; }
    list.innerHTML = PM.orders.map(function (o) {
      var on = PM.selectedOrder === o.id ? ' on' : '';
      return '<div class="pm-row' + on + '" data-act="order-pick" data-id="' + o.id + '">' +
        '<div style="flex:1;min-width:0"><div class="pm-r1">' + escA(o.tracking_code || o.ref || o.id.slice(0, 8)) + '</div>' +
        '<div class="pm-r2">' + escA(o.client_name || 'Client') + (o.city ? ' · ' + escA(o.city) : '') + ' · ' + moneyA(o.total) + ' · ' + escA(o.status || '') + '</div></div>' +
        '</div>';
    }).join('');
  }

  function openMissionsModal(partnerId) {
    var p = findPartner(partnerId);
    if (!p) return;
    PM.modalPartner = p;
    rpc('sentew_admin_partner_missions_list', { p_partner_id: partnerId }).then(function (j) {
      var missions = (j && j.ok && j.missions) ? j.missions : [];
      var rows = missions.length ? missions.map(function (m) {
        var tone = TONES[m.status] || '';
        return '<div class="pm-card" style="margin-bottom:8px;padding:11px">' +
          '<div class="pm-top"><div><div class="pm-nm" style="font-family:ui-monospace,Menlo,Consolas,monospace">' + escA(m.tracking_code) + '</div>' +
          '<div class="pm-meta">' + escA(m.recipient_name || '') + (m.city ? ' · ' + escA(m.city) : '') + ' · ' + dateA(m.assigned_at) + '</div></div>' +
          '<span class="pill ' + tone + '">' + escA(LABELS[m.status] || m.status_label || m.status) + '</span></div>' +
          (m.status === 'a_collecter' ? '<div class="pm-actions"><button class="pm-btn danger" type="button" data-act="unassign" data-id="' + m.id + '">Retirer la mission</button></div>' : '') +
          '</div>';
      }).join('') : '<div class="pm-empty">Aucune mission pour ce partenaire.</div>';
      openModal(modalHeader('Missions — ' + p.company_name) +
        '<p class="pm-lead">' + missions.length + ' mission(s). Seule une mission « À collecter » peut être retirée.</p>' +
        '<div class="pm-err" id="pmMissionErr"></div>' + rows +
        '<div style="margin-top:10px"><button class="pm-btn plain" type="button" data-act="modal-close" style="width:100%">Fermer</button></div>');
    });
  }

  function openKeysModal(partnerId, plainKey) {
    var p = findPartner(partnerId);
    if (!p) return;
    PM.modalPartner = p;
    PM.lastPlainKey = plainKey || null;
    rpc('sentew_admin_partner_keys_list', { p_partner_id: partnerId }).then(function (j) {
      var keys = (j && j.ok && j.keys) ? j.keys : [];
      var rows = keys.length ? keys.map(function (k) {
        var active = k.status === 'active';
        return '<div class="pm-card" style="margin-bottom:8px;padding:11px">' +
          '<div class="pm-top"><div><div class="pm-nm" style="font-family:ui-monospace,Menlo,Consolas,monospace">' + escA(k.key_prefix) + '…</div>' +
          '<div class="pm-meta">' + escA(k.label || 'Sans libellé') + ' · ' + escA((k.scopes || []).join(', ')) + '</div>' +
          '<div class="pm-meta">Créée le ' + dateA(k.created_at) + ' · Dernier usage : ' + (k.last_used_at ? dateA(k.last_used_at) : 'jamais') +
          ' · Aujourd\'hui : ' + (k.usage_count || 0) + ' / ' + (k.quota_limit || 0) + '</div></div>' +
          '<span class="pill ' + (active ? 'active' : 'rejected') + '">' + (active ? 'Active' : 'Révoquée') + '</span></div>' +
          (active ? '<div class="pm-actions"><button class="pm-btn danger" type="button" data-act="key-revoke" data-id="' + k.id + '">Révoquer</button></div>' : '') +
          '</div>';
      }).join('') : '<div class="pm-empty">Aucune clé pour ce partenaire.</div>';
      openModal(modalHeader('Clés API — ' + p.company_name) +
        '<p class="pm-lead">Une clé n\'est affichée en clair qu\'une seule fois à la création : seul un hash est conservé. Révoquez une clé compromise, puis créez-en une nouvelle.</p>' +
        '<div id="pmPlainSlot"></div>' +
        '<div class="pm-card" style="background:#f7faf8;margin-bottom:12px">' +
          '<div class="pm-field"><label class="pm-label" for="pmKeyLabel">Libellé de la nouvelle clé</label><input class="pm-input" id="pmKeyLabel" type="text" maxlength="80" placeholder="Ex : ERP - production"></div>' +
          '<div class="pm-field"><label class="pm-label">Permissions</label>' +
            '<label class="pm-check"><input type="checkbox" id="pmScopeRead" checked> Lire les missions (missions:read)</label>' +
            '<label class="pm-check"><input type="checkbox" id="pmScopeWrite" checked> Mettre à jour les missions (missions:write)</label>' +
          '</div>' +
          '<div class="pm-field"><label class="pm-label" for="pmKeyQuota">Quota d\'appels par jour</label><input class="pm-input" id="pmKeyQuota" type="number" min="0" step="1" value="1000"></div>' +
          '<button class="pm-btn ok" type="button" data-act="key-create" id="pmKeyCreateBtn">Générer une clé API</button>' +
          '<div class="pm-err" id="pmKeyErr"></div>' +
        '</div>' +
        '<div class="pm-sub" style="margin-top:4px">Clés existantes (' + keys.length + ')</div>' + rows +
        '<div style="margin-top:10px"><button class="pm-btn plain" type="button" data-act="modal-close" style="width:100%">Fermer</button></div>');
      if (plainKey) showPlainKey(plainKey, p.company_name);
    });
  }

  function showPlainKey(key, partnerName) {
    var slot = document.getElementById('pmPlainSlot');
    if (!slot) return;
    slot.innerHTML = '<div class="pm-plain">' +
      '<div style="font-size:12px;font-weight:900;color:#0f6b4e">Nouvelle clé pour ' + escA(partnerName) + '</div>' +
      '<div class="pm-key" id="pmPlainKey">' + escA(key) + '</div>' +
      '<div class="pm-meta" style="color:#40564d">Copiez cette clé maintenant : elle ne sera plus jamais affichée en clair.</div>' +
      '<div class="pm-actions"><button class="pm-btn ok" type="button" data-act="key-copy" id="pmCopyBtn">📋 Copier la clé</button></div>' +
      '</div>';
    slot.scrollIntoView({ block: 'nearest' });
  }
  function copyKey() {
    var keyEl = document.getElementById('pmPlainKey');
    if (!keyEl) return;
    var t = keyEl.textContent;
    var btn = document.getElementById('pmCopyBtn');
    function done() { if (btn) btn.textContent = 'Copié ✓'; toastA('Clé copiée'); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toastA('Copie impossible : sélectionnez la clé à la main.'); }
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(done).catch(fallback);
    } else fallback();
  }

  function createKey() {
    var p = PM.modalPartner;
    if (!p) return;
    var label = (document.getElementById('pmKeyLabel') || {}).value || '';
    var quota = parseInt((document.getElementById('pmKeyQuota') || {}).value, 10);
    if (isNaN(quota)) quota = 1000;
    var scopes = [];
    if ((document.getElementById('pmScopeRead') || {}).checked) scopes.push('missions:read');
    if ((document.getElementById('pmScopeWrite') || {}).checked) scopes.push('missions:write');
    if (!scopes.length) { showErr('pmKeyErr', 'Choisissez au moins une permission.'); return; }
    var btn = document.getElementById('pmKeyCreateBtn'); if (btn) btn.disabled = true;
    rpc('sentew_admin_partner_key_create', { p_partner_id: p.id, p_label: label || null, p_scopes: scopes, p_quota: quota }).then(function (j) {
      if (btn) btn.disabled = false;
      if (!j || !j.ok) { showErr('pmKeyErr', (j && (j.message || j.__err)) || 'Création impossible.'); return; }
      PM.lastPlainKey = j.plain_key;
      toastA('Clé API générée');
      /* recharge la modale (liste à jour) en réaffichant la clé en clair une seule fois */
      openKeysModal(p.id, j.plain_key);
      window.renderPartners();
    });
  }

  /* ---------- Événements ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]');
    if (!t) return;
    var act = t.getAttribute('data-act');
    var id = t.getAttribute('data-id');
    if (act === 'modal-close') { closeModal(); return; }
    if (act === 'refresh') { window.renderPartners(); return; }
    if (act === 'sup-refresh') { window.renderPartners(); return; }
    if (act === 'sup-tab') { PM.supTab = id || 'missions'; renderPanel(); return; }
    if (act === 'sup-tariff-edit') { openTariffModal(id); return; }
    if (act === 'sup-tariff-save') { saveAdminTariff(); return; }
    if (act === 'validate') { setStatus(id, 'valide'); return; }
    if (act === 'suspend') { setStatus(id, 'suspendu'); return; }
    if (act === 'assign') { openAssignModal(id); return; }
    if (act === 'missions') { openMissionsModal(id); return; }
    if (act === 'keys') { openKeysModal(id); return; }
    if (act === 'order-pick') {
      PM.selectedOrder = (PM.selectedOrder === id) ? null : id;
      renderAvailableOrders();
      return;
    }
    if (act === 'assign-confirm') {
      var p = PM.modalPartner;
      if (!p) return;
      if (!PM.selectedOrder) { showErr('pmAssignErr', 'Choisissez une commande dans la liste.'); return; }
      var proof = !!(document.getElementById('pmProofReq') || {}).checked;
      var btn = t; btn.disabled = true;
      rpc('sentew_admin_partner_assign', { p_partner_id: p.id, p_order_id: PM.selectedOrder, p_proof_required: proof }).then(function (j) {
        btn.disabled = false;
        if (j && j.ok) {
          toastA('Colis attribué à ' + p.company_name + ' ✅');
          closeModal();
          window.renderPartners();
        } else {
          showErr('pmAssignErr', (j && (j.message || j.__err)) || 'Attribution impossible.');
        }
      });
      return;
    }
    if (act === 'unassign') {
      rpc('sentew_admin_partner_unassign', { p_mission_id: id }).then(function (j) {
        if (j && j.ok) {
          toastA('Mission retirée');
          if (PM.modalPartner) openMissionsModal(PM.modalPartner.id);
          window.renderPartners();
        } else {
          var e2 = document.getElementById('pmMissionErr');
          if (e2) e2.textContent = (j && (j.message || j.__err)) || 'Retrait impossible.';
        }
      });
      return;
    }
    if (act === 'key-create') { createKey(); return; }
    if (act === 'key-copy') { copyKey(); return; }
    if (act === 'key-revoke') {
      if (!PM.modalPartner) return;
      var pid = PM.modalPartner.id;
      rpc('sentew_admin_partner_key_revoke', { p_key_id: id }).then(function (j) {
        if (j && j.ok) {
          toastA('Clé révoquée');
          openKeysModal(pid);
          window.renderPartners();
        } else {
          showErr('pmKeyErr', (j && (j.message || j.__err)) || 'Révocation impossible.');
        }
      });
      return;
    }
  });

  /* Initialisation : badge à l'arrivée */
  injectStyles();
  updatePartnersBadge();
})();
