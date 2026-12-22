/* SEN TEW - Garde de connexion (pages privees et espaces pro)
   Place dans <head>. Verifie la session locale sentew_user avant affichage. */
(function () {
  'use strict';
  function pageName() {
    var p = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    return p || 'index.html';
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
  function goLogin() {
    clearUser();
    var next = pageName() + (location.search || '');
    location.replace('login.html?next=' + encodeURIComponent(next));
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
  var DRIVER = ['livreur.html','livraisons-en-cours.html','logistique.html','historique-livraisons.html'];
  var ADMIN = ['admin.html','admin-payouts.html','admin-documents.html'];

  var p = pageName();
  if (ADMIN.indexOf(p) >= 0) {
    if (!hasAdminSession()) location.replace('login-admin.html');
    return;
  }
  if (VENDOR.indexOf(p) >= 0) {
    var uv = readUser();
    if (!uv) { goLogin(); return; }
    if (uv.role !== 'vendeur' && uv.role !== 'admin') { location.replace('index.html'); return; }
    return;
  }
  if (DRIVER.indexOf(p) >= 0) {
    var ud = readUser();
    if (!ud) { goLogin(); return; }
    if (ud.role !== 'livreur' && ud.role !== 'admin') { location.replace('index.html'); return; }
    return;
  }
  if (PRIVATE.indexOf(p) >= 0) {
    if (!readUser()) goLogin();
  }
})();
