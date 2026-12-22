// ===== SEN TEW - Stripe (paiement en ligne désactivé tant que les clés ne sont pas configurées) =====
// Aucun numéro de carte n'est saisi ni stocké dans l'application.
window.StripeCheckout = {
  async pay() {
    if (window.toast) toast('💳 Paiement en ligne bientôt disponible. Choisis « À la livraison ».');
    else alert('Paiement en ligne bientôt disponible. Choisis « À la livraison ».');
    return { ok: false, reason: 'not_configured' };
  }
};
window.SplitPayment = {
  options: [
    { label: '1x - Comptant', n: 1, fees: 0 }
  ],
  compute(total) {
    return [{ label: '1x - Comptant', n: 1, fees: 0, perMonth: Math.round(total), totalWithFees: Math.round(total) }];
  },
  render(total, containerId) {
    const el = document.getElementById(containerId);
    if (el) el.textContent = 'Paiement en plusieurs fois bientôt disponible.';
  }
};
