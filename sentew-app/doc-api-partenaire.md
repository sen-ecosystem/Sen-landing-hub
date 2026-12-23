# API SEN TEW Logistique — documentation partenaire

Deux accès complémentaires pour les partenaires de livraison SEN TEW :

- **Portail Partenaire Livraison** (`partenaire.html`) : aucune intégration technique, inscription, validation par l'équipe SEN TEW, puis consultation des missions, collecte, livraison, incident.
- **API SEN TEW Logistique** : pour les partenaires équipés qui transmettent automatiquement leurs mises à jour depuis leur propre système.

Les deux utilisent **les mêmes numéros de colis (numéro SEN TEW)** et **le même historique de suivi**. Le portail reste utilisable sans API.

## 1. Principe de sécurité

- Une clé d'API appartient à **un seul partenaire**. Elle ne donne accès qu'aux missions **attribuées à ce partenaire**.
- Connaître le numéro d'un colis attribué à un autre partenaire (ou l'identifiant d'une mission) ne permet ni de le consulter ni de le modifier : la réponse est simplement « Mission introuvable ».
- La clé n'est **affichée en clair qu'une seule fois**, à sa création dans l'admin SEN TEW. Seul son **hash** est stocké en base ; le préfixe (`stwk_xxxxxx`) sert à l'identifier dans la liste des clés.
- Une clé **révoquée**, ou un partenaire **suspendu**, est refusé immédiatement.
- Les clés sont générées par l'équipe SEN TEW dans l'écran Admin → Partenaires → Clés API. Une clé ne doit **jamais** être placée dans du code public (page web, application, dépôt) : restez côté serveur.
- Chaque clé a un **quota d'appels par jour** (jour UTC). Au-delà, la réponse est `quota`.
- L'API ne permet **ni de changer le numéro SEN TEW**, **ni de déclencher un remboursement ou un reversement**.

## 2. Appeler l'API

- URL de base : `https://tjqkruhwmjzgfvtouqza.supabase.co/rest/v1/rpc/`
- Méthode : `POST`
- En-têtes :
  - `apikey: sb_publishable_XCdjFFvg7Wys68uFf4Bs5A_5XHpDz9j`
  - `Authorization: Bearer sb_publishable_XCdjFFvg7Wys68uFf4Bs5A_5XHpDz9j`
  - `Content-Type: application/json`
- La clé partenaire se transmet dans le paramètre JSON `p_key` (pas dans un en-tête).

Exemple avec `curl` :

```bash
curl -s -X POST \
  'https://tjqkruhwmjzgfvtouqza.supabase.co/rest/v1/rpc/sentew_api_missions_list' \
  -H 'apikey: sb_publishable_XCdjFFvg7Wys68uFf4Bs5A_5XHpDz9j' \
  -H 'Authorization: Bearer sb_publishable_XCdjFFvg7Wys68uFf4Bs5A_5XHpDz9j' \
  -H 'Content-Type: application/json' \
  -d '{"p_key":"stwk_a1b2c3_VOTRE_CLE_SECRETE"}'
```

## 3. Missions et statuts

Statuts d'une mission :

| Code | Libellé | Sens |
|------|---------|------|
| `a_collecter` | À collecter | Mission attribuée, colis à récupérer |
| `collecte` | Collecté | Le partenaire a récupéré le colis |
| `en_livraison` | En livraison | Colis en route vers le destinataire |
| `livre` | Livré | Remis au destinataire (terminal ; peut exiger une preuve de remise) |
| `client_absent` | Client absent | Tentative de livraison infructueuse |
| `retourne` | Retourné | Colis retourné au vendeur (terminal) |
| `incident` | Incident signalé | Incident enregistré par le partenaire |

Transitions autorisées (le serveur refuse le reste) :

- `a_collecter` → `collecte`
- `collecte` → `en_livraison`
- `en_livraison` → `livre` ou `client_absent`
- `client_absent` → `en_livraison` (nouvelle tentative) ou `retourne`
- `incident` → `en_livraison` (reprise) ou `retourne`

Le passage à `livre` est refusé (`preuve_requise`) si la mission exige une preuve de remise et qu'aucune preuve n'a été ajoutée (preuve ajoutable via le portail). Un incident se signale uniquement avec l'endpoint dédié (`sentew_api_mission_incident`), pas avec `sentew_api_mission_update`.

Chaque mise à jour est aussi reflétée dans l'historique de référence SEN TEW (suivi de la commande côté client) : statut de commande et événements.

## 4. Endpoints

Toutes les réponses sont un objet JSON. En cas de succès : `{"ok": true, ...}`. En cas de refus : `{"ok": false, "error": "<code>", "message": "<texte>"}`.

### 4.1 `sentew_api_ping` — vérifier la clé

Paramètres : `p_key`.

Réponse : `partner_id`, `partner_name`, `scopes`, `server_time`, liste des `statuses`.

### 4.2 `sentew_api_missions_list` — lister ses missions

Paramètres :
- `p_key` (obligatoire)
- `p_status` (facultatif) : filtre sur un code de statut

Réponse : `partner_id`, `partner_name`, `count`, `missions` (tableau). Chaque mission contient : `id`, `tracking_code` (numéro SEN TEW), `status`, `status_label`, `recipient_name`, `recipient_phone`, `address`, `city`, `notes`, `proof_required`, `proofs_count`, `assigned_at`, `collected_at`, `delivered_at`, `updated_at`.

### 4.3 `sentew_api_mission_get` — lire une mission

Paramètres : `p_key`, `p_ref` (**numéro SEN TEW** ou identifiant de mission).

Réponse : `mission`, `events` (historique de la mission, le plus récent d'abord), `proofs` (preuves de remise). Si la mission n'appartient pas au partenaire de la clé : `{"ok": false, "error": "introuvable"}`.

### 4.4 `sentew_api_mission_update` — mettre à jour le suivi

Paramètres : `p_key`, `p_ref` (numéro SEN TEW ou id mission), `p_status` (voir transitions), `p_note` (facultatif).

Réponse en succès : `mission`, `events`, `proofs` (état à jour de la mission).

Erreurs possibles : `transition`, `statut_invalide`, `statut_requis`, `preuve_requise`, `introuvable`, et les erreurs de clé (`cle_invalide`, `cle_revoquee`, `scope`, `quota`).

### 4.5 `sentew_api_mission_incident` — signaler un incident

Paramètres : `p_key`, `p_ref`, `p_reason` (code libre, ex. `adresse_incomplete`, `client_injoignable`, `colis_refuse`, `colis_endommage`, `autre`), `p_note` (facultatif).

La mission passe au statut `incident` (possible depuis `a_collecter`, `collecte`, `en_livraison`, `client_absent`).

## 5. Exemples

Lister les missions à collecter :

```bash
curl -s -X POST \
  'https://tjqkruhwmjzgfvtouqza.supabase.co/rest/v1/rpc/sentew_api_missions_list' \
  -H 'apikey: sb_publishable_XCdjFFvg7Wys68uFf4Bs5A_5XHpDz9j' \
  -H 'Authorization: Bearer sb_publishable_XCdjFFvg7Wys68uFf4Bs5A_5XHpDz9j' \
  -H 'Content-Type: application/json' \
  -d '{"p_key":"stwk_a1b2c3_VOTRE_CLE_SECRETE","p_status":"a_collecter"}'
```

Confirmer la collecte du colis `STW-AAA001` :

```bash
curl -s -X POST \
  'https://tjqkruhwmjzgfvtouqza.supabase.co/rest/v1/rpc/sentew_api_mission_update' \
  -H 'apikey: sb_publishable_XCdjFFvg7Wys68uFf4Bs5A_5XHpDz9j' \
  -H 'Authorization: Bearer sb_publishable_XCdjFFvg7Wys68uFf4Bs5A_5XHpDz9j' \
  -H 'Content-Type: application/json' \
  -d '{"p_key":"stwk_a1b2c3_VOTRE_CLE_SECRETE","p_ref":"STW-AAA001","p_status":"collecte","p_note":"Colis récupéré au point de départ"}'
```

Réponse (extrait) :

```json
{
  "ok": true,
  "mission": {
    "id": "0f0e2f2e-1111-2222-3333-444455556666",
    "tracking_code": "STW-AAA001",
    "status": "collecte",
    "status_label": "Collecté",
    "recipient_name": "Awa Ndiaye",
    "recipient_phone": "+221771111111",
    "address": "12 rue A",
    "city": "Dakar",
    "proof_required": true,
    "proofs_count": 0
  },
  "events": [],
  "proofs": []
}
```

Signaler un incident :

```bash
curl -s -X POST \
  'https://tjqkruhwmjzgfvtouqza.supabase.co/rest/v1/rpc/sentew_api_mission_incident' \
  -H 'apikey: sb_publishable_XCdjFFvg7Wys68uFf4Bs5A_5XHpDz9j' \
  -H 'Authorization: Bearer sb_publishable_XCdjFFvg7Wys68uFf4Bs5A_5XHpDz9j' \
  -H 'Content-Type: application/json' \
  -d '{"p_key":"stwk_a1b2c3_VOTRE_CLE_SECRETE","p_ref":"STW-AAA001","p_reason":"client_injoignable","p_note":"Deux appels sans réponse"}'
```

## 6. Codes d'erreur

| `error` | Signification |
|---------|---------------|
| `cle_requise` | Aucune clé transmise |
| `cle_invalide` | Clé inconnue |
| `cle_revoquee` | Clé révoquée par l'équipe SEN TEW |
| `suspendu` | Compte partenaire suspendu |
| `en_attente` | Compte partenaire en attente de validation |
| `scope` | La clé n'a pas la permission demandée (`missions:read` / `missions:write`) |
| `quota` | Quota journalier d'appels atteint |
| `introuvable` | Mission inexistante ou attribuée à un autre partenaire |
| `transition` | Transition de statut non autorisée depuis le statut courant |
| `statut_invalide` / `statut_requis` | Statut inconnu ou manquant |
| `preuve_requise` | Preuve de remise obligatoire avant `livre` |

## 7. Bonnes pratiques d'intégration

- Stocker la clé **côté serveur** (variable d'environnement ou coffre de secrets), jamais dans un navigateur ni dans une application distribuée.
- Interroger `sentew_api_missions_list` à intervalle raisonnable (par ex. toutes les 5 à 15 minutes) et respecter le quota journalier.
- Utiliser le numéro SEN TEW (`tracking_code`) comme clé de rapprochement avec vos systèmes : il est identique dans le portail et dans l'API.
- Gérer les codes d'erreur : en cas de `cle_revoquee` ou `suspendu`, contacter l'équipe SEN TEW ; en cas de `introuvable`, ne pas réessayer en boucle.
- Le portail reste disponible en parallèle pour consulter ou corriger une mission à la main.

## 8. Clé IA (moteur d'assistance)

La clé du moteur IA n'est **jamais** fournie en clair dans le code public et ne fait pas partie de cette API partenaire. Aujourd'hui elle est saisie par appareil dans l'écran de réglages IA du navigateur ; cette solution convient à un usage local mais pas à un partenaire équipé. La solution retenue côté serveur est décrite dans le rapport de livraison : la clé reste dans une table privée (accès serveur uniquement) et les appels passent par une fonction serveur dédiée, sans jamais exposer la clé au client.
