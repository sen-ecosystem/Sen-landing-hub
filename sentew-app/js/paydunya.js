// ===== SEN TEW - PayDunya (paiement en ligne désactivé tant que les clés ne sont pas configurées) =====
// Aucune donnée bancaire n'est collectée dans l'application : le paiement se fait sur la page
// officielle du prestataire une fois les clés serveur configurées.
window.SEN_PAY = {
  configured: false,
  initiate: function () {
    if (window.toast) toast('📱 Paiement en ligne bientôt disponible. Choisis « À la livraison ».');
    else alert('Paiement en ligne bientôt disponible. Choisis « À la livraison ».');
  }
};
window.PayDunya = {
  showPaymentModal: function () {
    if (window.toast) toast('📱 Paiement en ligne bientôt disponible. Choisis « À la livraison ».');
    else alert('Paiement en ligne bientôt disponible. Choisis « À la livraison ».');
  }
};
