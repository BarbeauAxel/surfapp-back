# Architecture

Cloudflare Workers (TypeScript strict) + D1 (SQLite) + Hono/Zod-OpenAPI + Drizzle. Budget : offre gratuite.

## Flux

### Requête de l'API (lecture seule sur des données déjà calculées)

```
Navigateur ──HTTPS──> Worker (Hono)
                        │ CORS (ALLOWED_ORIGINS) · en-têtes de sécurité · limite de corps 16 Ko
                        │ authOptional / authRequired : SHA-256(jeton) → sessions ⨝ users
                        │ validation Zod → handler
                        ▼
                       D1 : spots ⟕ spot_scores (créneau) · forecasts · tide_extremes · favorites…
                        │ moteur : uniquement adaptation au niveau (aboveLevel), meilleur choix,
                        │          classement de planches (quelques opérations arithmétiques)
                        ▼
                      JSON { … } ou { error: { code, message } }
```

Aucun appel externe pendant une requête, hors connexion Google (échange du code, JWKS en cache d'isolat).

### Tâche planifiée (Cron toutes les 10 min)

```
Cron ──> scheduled() ──> runIngest
            1. lit ingest_state.cursor, prend N spots (round-robin, ordre alphabétique d'id)
            2. 1 appel Open-Meteo marine + 1 appel météo (N coordonnées chacun, 7 j + 1 j passé, UTC)
            3. extrema de marée (série horaire de sea_level_height_msl, affinée par parabole)
            4. pour les créneaux 05/08/11/14/17/20 h UTC : moteur v0 → spot_scores
            5. batch D1 : upsert forecasts, spot_scores, tide_extremes ; purge > 24 h ; curseur +N
          Toutes les heures : ménage des états OAuth, tickets, défis e-mail, sessions, compteurs.
          Échec d'une API : erreur journalisée et notée dans ingest_state, anciennes données conservées,
          curseur inchangé (le même lot est retenté).
```

### Authentification

```
E-mail   start ─> code(6 chiffres)+lien aléatoires, hachés ─> e-mail (Console en dev, Resend en prod)
         verify (code+e-mail | lien) ─> défi consommé atomiquement ─> utilisateur créé/retrouvé ─> session
Google   start ─> state + code_verifier PKCE (D1, 10 min) ─> 302 Google
         callback ─> state supprimé (usage unique) ─> échange du code ─> ID token vérifié (jose, JWKS, iss, aud, exp, nonce)
                  ─> utilisateur créé/relié (e-mail vérifié par Google uniquement) ─> ticket (60 s) ─> 302 front
         ticket ─> session
Session  jeton de 32 octets, SHA-256 en base, glissante 30 jours (réécriture au plus 1×/jour)
```

## Limites de l'offre gratuite et conception

| Limite (gratuit)                     | Conséquence dans le code                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 10 ms de CPU par invocation          | Les requêtes lisent des scores précalculés. L'ingestion traite **3 spots par exécution** (mesuré : ~1–3 ms de calcul + ~0–1 ms de préparation SQL pour 3 spots, ~2–5 + ~1 ms pour 10, hors parsing JSON et E/S). `INGEST_BATCH_SIZE` règle le lot.                                                                                                                                                                                              |
| 50 sous-requêtes par invocation      | Ingestion : 2 appels Open-Meteo + 2 `batch()` D1 par exécution ; requête API : 3 à 6 requêtes D1.                                                                                                                                                                                                                                                                                                                                               |
| 5 Cron Triggers par compte           | 1 seul cron (`*/10 * * * *`) ; le ménage horaire est dans le même.                                                                                                                                                                                                                                                                                                                                                                              |
| D1 : 100 000 lignes écrites par jour | **Contrainte déterminante.** Par spot et par rafraîchissement : 43 prévisions + 43 scores + ~28 marées ≈ 114 lignes. 97 spots × 4,4 rafraîchissements/jour (lot de 3 toutes les 10 min) ≈ 49 000 lignes + ~12 000 de purge ≈ **62 000/jour**. D'où : créneaux de 3 h au lieu de l'horaire, tables `WITHOUT ROWID` (1 ligne écrite au lieu de 2), pas d'index secondaire sur les scores. Un lot de 10 aurait dépassé la limite (≈ 200 000/jour). |
| D1 : 5 M lignes lues par jour        | `/api/spots` lit ~100 spots + ~100 scores (≈ 300 lignes) : ~16 000 listes par jour.                                                                                                                                                                                                                                                                                                                                                             |
| D1 : 100 paramètres liés par requête | Insertions groupées par blocs de ≤ 90 paramètres.                                                                                                                                                                                                                                                                                                                                                                                               |
| 100 000 requêtes Worker par jour     | Largement suffisant en v0 ; `Cache-Control` privé court sur les listes.                                                                                                                                                                                                                                                                                                                                                                         |

Fraîcheur : chaque spot est rafraîchi toutes les ~5,5 h (97 spots ÷ 3 par 10 min). Les modèles Open-Meteo ne se mettent à jour que toutes les 6 h environ, la perte est limitée. Après un déploiement, `POST /api/admin/ingest` (33 appels) remplit la base sans attendre 5,5 h.

## Ce qui change en offre payante (5 $/mois) — paramètres seulement

| Paramètre                                                             | Gratuit    | Payant                                                                                                                             |
| --------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `INGEST_BATCH_SIZE` (wrangler.jsonc)                                  | 3          | 10 à 25 : tous les spots rafraîchis en ~40 à 100 min (CPU 30 s, 10 M requêtes/mois, 50 M lignes écrites/mois, 1 000 sous-requêtes) |
| Créneaux stockés (`slotHoursUtc` dans `src/ingest/config.ts`)         | 6 par jour | 24 par jour (horaire) : changer la constante ; `nearestSlot` s'adapte                                                              |
| Cron                                                                  | `*/10`     | `*/5` ou plus fin                                                                                                                  |
| Spots                                                                 | ~100       | des centaines (le seed est idempotent)                                                                                             |
| Aucune réécriture : les tables, requêtes et le moteur sont inchangés. |

## Choix de conception

- Le moteur (`src/engine`) est pur (aucune E/S) ; tous les seuils sont dans `src/engine/config.ts`.
- Un seul fichier de contrat (`src/contract`) alimente validation et OpenAPI.
- Les identifiants d'identité sont `(provider, subject)` ; `provider` est une chaîne extensible (Apple plus tard).
- Garantie « une seule planche principale » : index unique partiel en base + transaction (`batch`) côté API.
