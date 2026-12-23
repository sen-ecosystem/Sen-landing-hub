/* SEN TEW - Garde de connexion (pages privees et espaces pro)
   Place dans <head>. Verifie la session locale sentew_user avant affichage.
   Sans session valide, la page privee n'est jamais montree : on affiche
   l'ecran de porte "porte.html?next=<page demandee>" (Veuillez vous connecter
   pour acceder a ce contenu) qui mene a login.html?next=<page demandee>.
   Sur profil.html (onglet Compte), l'etat "Bienvenue / Merci d'inserer votre
   compte / Se connecter" s'affiche a la place du profil vide.
   Aucune connexion automatique : il faut passer par le formulaire de connexion. */
(function () {
  'use strict';
  window.__senGate = false;

  function pageName() {
    var p = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    return p || 'index.html';
  }
  function currentTarget() {
    return pageName() + (location.search || '');
  }
  function readUser() {
    var raw = null;
    try { raw = sessionStorage.getItem('sentew_user') || localStorage.getItem('sentew_user'); } catch (e) { return null; }
    if (!raw) return null;
    try {
      var u = JSON.parse(raw);
      if (!u || typeof u !== 'object') return null;
      if (!u.id || !u.email || !u.role) return null;
      if (!u.session_token || !/^[0-9a-f-]{36}$/i.test(String(u.session_token))) return null;
      return u;
    } catch (e) { return null; }
  }
  function clearUser() {
    try { sessionStorage.removeItem('sentew_user'); localStorage.removeItem('sentew_user'); } catch (e) {}
  }
  function hasAdminSession() {
    try {
      var s = sessionStorage.getItem('sentew_admin') || localStorage.getItem('sentew_admin');
      if (s) return true;
      var a = sessionStorage.getItem('st_admin_session');
      if (a) { var o = JSON.parse(a); if (o && o.exp && o.exp > Date.now()) return true; }
      var sa = sessionStorage.getItem('sentew-admin-auth-v1');
      if (sa) { var j = JSON.parse(sa); if (j && j.access_token) return true; }
    } catch (e) {}
    return false;
  }
  function toDoor() {
    clearUser();
    location.replace('porte.html?next=' + encodeURIComponent(currentTarget()));
  }

  /* ---------- Etat "Bienvenue" de l'onglet Compte (profil.html) ---------- */
  function showWelcomeGate() {
    if (window.__senGate) return;
    window.__senGate = true;
    var href = 'login.html?next=' + encodeURIComponent(currentTarget());
    var css = '' +
      'html.sen-gate{background:#f5f5f0;min-height:100%}' +
      'html.sen-gate body{margin:0;background:#f5f5f0;overflow-x:hidden}' +
      'html.sen-gate body>*:not(#senGate):not(#st-shield-lock){display:none!important}' +
      '#senGate{position:fixed;inset:0;z-index:2147483500;background:#f5f5f0;overflow-y:auto;-webkit-overflow-scrolling:touch;' +
        'font-family:\'Segoe UI\',-apple-system,BlinkMacSystemFont,Roboto,sans-serif;color:#0a1f17;box-sizing:border-box}' +
      '#senGate *{box-sizing:border-box}' +
      '#senGate .sg-top{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:10px;min-height:58px;padding:calc(10px + env(safe-area-inset-top)) 16px 10px;' +
        'background:#fff;border-bottom:1px solid #e5e7eb}' +
      '#senGate .sg-back{display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:50%;background:#f5f5f0;color:#0f6b4e;text-decoration:none;flex-shrink:0}' +
      '#senGate .sg-brand{font-size:16px;font-weight:900;color:#0f6b4e;letter-spacing:.2px}' +
      '#senGate .sg-welcome{display:flex;align-items:center;gap:12px;padding:18px 16px;background:#fff;border-bottom:1px solid #e5e7eb}' +
      '#senGate .sg-avatar{width:56px;height:56px;margin:0;border-radius:50%;background:#f5f5f0;border:1px solid #ece7da;flex-shrink:0;display:flex;align-items:center;justify-content:center}' +
      '#senGate .sg-welcome-txt{flex:1;min-width:0}' +
      '#senGate .sg-welcome-txt h1{font-size:19px;font-weight:900;margin:0 0 2px;color:#0a1f17;line-height:1.2}' +
      '#senGate .sg-welcome-txt p{font-size:12.5px;color:#6b7280;margin:0}' +
      '#senGate .sg-btn{display:block;padding:11px 16px;border-radius:11px;background:#0f6b4e;color:#fff;text-decoration:none;font-size:13px;font-weight:800;text-align:center;flex-shrink:0}' +
      '#senGate .sg-welcome-info{display:flex;gap:10px;align-items:flex-start;margin:16px;padding:14px;background:#fff;border-radius:14px;font-size:12.5px;line-height:1.55;color:#4b5563;box-shadow:0 2px 8px rgba(0,0,0,.04)}' +
      '#senGate .sg-info-ic{flex-shrink:0;width:20px;height:20px;border-radius:50%;background:#0f6b4e;color:#fff;font-size:12px;font-weight:900;display:flex;align-items:center;justify-content:center;font-style:italic}';
    var st = document.createElement('style');
    st.id = 'senGateStyle';
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
    document.documentElement.classList.add('sen-gate');
    function inject() {
      if (document.getElementById('senGate')) return;
      var d = document.createElement('div');
      d.id = 'senGate';
      d.setAttribute('role', 'dialog');
      d.setAttribute('aria-label', 'Connexion requise');
      d.innerHTML = '' +
        '<div class="sg-top">' +
          '<a class="sg-back" href="index.html" aria-label="Retour à l\'accueil">' +
            '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg>' +
          '</a>' +
          '<span class="sg-brand">Mon compte</span>' +
        '</div>' +
        '<div class="sg-welcome">' +
          '<div class="sg-avatar" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="#d4a574" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c0-3.9 3.4-6.8 7.5-6.8s7.5 2.9 7.5 6.8"/></svg>' +
          '</div>' +
          '<div class="sg-welcome-txt">' +
            '<h1>Bienvenue</h1>' +
            '<p>Merci d\'insérer votre compte</p>' +
          '</div>' +
          '<a class="sg-btn" href="' + href + '">Se connecter</a>' +
        '</div>' +
        '<div class="sg-welcome-info">' +
          '<span class="sg-info-ic" aria-hidden="true">i</span>' +
          '<span>Connectez-vous avec votre e-mail ou votre téléphone pour retrouver vos commandes, vos favoris et votre portefeuille.</span>' +
        '</div>';
      document.body.appendChild(d);
    }
    if (document.body) inject();
    else document.addEventListener('DOMContentLoaded', inject);
    document.title = 'Mon compte - SEN TEW';
  }

  var PRIVATE = [
    'profil.html','profil-edit.html','commandes.html','commande-detail.html','notifications.html',
    'messages.html','chat.html','adresses.html','favoris.html','fidelite.html','bons-promo.html',
    'parrainage.html','portefeuille.html','parametres.html','sessions.html','change-password.html',
    'email-change.html','delete-account.html','litige.html','remboursement.html','suivi-commande.html',
    'kyc-pilot-depot.html','kyc-pilot-formulaire.html',
    'kyc-pilot-lecture.html','kyc-pilot-statut.html'
  ];
  var VENDOR = [
    'vendeur.html','produits-vendeur.html','ajouter-produit.html','commandes-vendeur.html',
    'parametres-vendeur.html','parametres-boutique.html','promotions-vendeur.html',
    'stats-vendeur.html','clients-vendeur.html','livraisons-vendeur.html','live-vendeur.html',
    'studio-vendeur.html','retouche-ia.html','config-ia.html'
  ];
  var DRIVER = ['livreur.html','livraisons-en-cours.html','historique-livraisons.html'];
  var PARTNER = ['partenaire-missions.html','partenaire-mission.html','partenaire-profil.html'];
  var ADMIN = ['admin.html','admin-payouts.html','admin-documents.html','logistique.html'];

  var p = pageName();
  if (p === 'etiquette.html') {
    if (!hasAdminSession() && !readUser()) { toDoor(); return; }
    return;
  }
  if (p === 'scan.html') {
    if (hasAdminSession()) return;
    var us = readUser();
    if (!us) { toDoor(); return; }
    if (us.role !== 'vendeur' && us.role !== 'livreur' && us.role !== 'admin') { location.replace('index.html'); return; }
    return;
  }
  if (PARTNER.indexOf(p) >= 0) {
    var up = readUser();
    if (!up) { toDoor(); return; }
    if (up.role !== 'partenaire') { location.replace('index.html'); return; }
    return;
  }
  if (ADMIN.indexOf(p) >= 0) {
    if (!hasAdminSession()) location.replace('login-admin.html');
    return;
  }
  if (VENDOR.indexOf(p) >= 0) {
    var uv = readUser();
    if (!uv) { toDoor(); return; }
    if (uv.role !== 'vendeur' && uv.role !== 'admin') { location.replace('index.html'); return; }
    return;
  }
  if (DRIVER.indexOf(p) >= 0) {
    var ud = readUser();
    if (!ud) { toDoor(); return; }
    if (ud.role !== 'livreur' && ud.role !== 'admin') { location.replace('index.html'); return; }
    return;
  }
  if (PRIVATE.indexOf(p) >= 0) {
    if (!readUser()) {
      if (p === 'profil.html') { clearUser(); showWelcomeGate(); }
      else { toDoor(); }
    }
  }
})();
