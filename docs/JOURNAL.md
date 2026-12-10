# Journal de bord — Houle (surfapp-back)

## Récapitulatif final

**API déployée : https://houle-api.axel-barbeau02.workers.dev** (Worker `houle-api`, D1 `houle-db` en WEUR, cron `*/10 * * * *`). Santé : `/api/health`, contrat : `/api/openapi.json`.

### Fait

- Tout le plan est implémenté : 20 chemins OpenAPI, 97 spots (dont les 44 du front), ingestion Open-Meteo par lots avec marées et scores, moteur v0 (score, niveau, planches, conseil de location), connexion par e-mail (code + lien), connexion Google (PKCE + ticket), sessions glissantes de 30 jours, planches, favoris, sessions de surf, XP / séries / quêtes / badges, erreurs françaises uniformes, CORS, en-têtes de sécurité, limite de corps.
- 149 tests d'intégration (Workers + D1 locale, fixtures Open-Meteo enregistrées) verts, typecheck et oxlint propres. Un test vérifie que `devCode` / `ConsoleMailer` n'existent pas en production.
- Déployé et vérifié en production : lecture de 97 spots avec score, CORS (origine du front autorisée, autres refusées), `POST /api/auth/email/start` → **503 clair** (`RESEND_API_KEY` absent : attendu), routes Google → 503 tant que les identifiants manquent.
- Documentation : `docs/CONTRAT.md`, `docs/ARCHITECTURE.md`, `README.md`, `CLAUDE.md`, `openapi.json`.

### Reste à faire

- Connexion e-mail et Google **non testées en conditions réelles** (secrets absents).
- Moteur v0 provisoire : seuils à calibrer avec un surfeur ; coefficient de marée = `null` ; orientations et fenêtres de houle des 97 spots à valider.
- Aucune connexion Apple. Pas de purge des comptes inactifs, pas de notifications.
- Route `POST /api/admin/ingest` inactive en production (voir « Points bloqués »).

### Mesures de CPU de l'ingestion et conclusion offre gratuite

| Mesure                                                         | Lot                                             | Résultat                                            |
| -------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------- |
| Local, calcul pur (`cpuComputeMs`)                             | 10 spots                                        | 2–5 ms (+ 0–1 ms de construction du SQL)            |
| Local, calcul pur                                              | 3 spots                                         | 1–3 ms                                              |
| **Production, cron de 19:30 UTC (`wrangler tail`, `cpuTime`)** | 3 spots (129 prévisions, 129 scores, 84 marées) | **23 ms CPU total**, 1,39 s de durée, `outcome: ok` |

- Le compteur interne ne couvre que les sections synchrones (hors analyse JSON et E/S D1). Le `cpuTime` de production (23 ms) est le chiffre à retenir : il est **supérieur aux 10 ms annoncés** de l'offre gratuite, mais l'invocation s'est terminée `ok` (un seul échantillon). À surveiller dans le tableau de bord Cloudflare (Workers → houle-api → Metrics → CPU time, et le compteur d'erreurs « Exceeded CPU »).
- Si des exécutions échouent : réduire `INGEST_BATCH_SIZE` à 2 ou 1 dans `wrangler.jsonc` (aucun code à changer ; un lot plus petit rafraîchit chaque spot moins souvent : 1 spot = ~16 h). Le lot de 10 du plan initial est exclu : CPU plus élevé **et** ≈ 200 000 lignes écrites/jour pour 100 000 autorisées.
- Écritures D1 : lot de 3 ≈ 62 000 lignes/jour, sous la limite de 100 000, mais il reste peu de marge pour les écritures utilisateur (sessions, XP, `user_weeks`, limitation de débit).
- Offre payante : 30 s de CPU et 10 M de lignes écrites/mois incluses → `INGEST_BATCH_SIZE=10` et créneaux horaires, uniquement par paramètres.

### Scores réels du moteur v0 (ingestion du 10/12/2026, ~20 h UTC, jour de fort vent de NO onshore)

| Spot                                                         | Score      | Détail                                              |
| ------------------------------------------------------------ | ---------- | --------------------------------------------------- |
| Sauveterre                                                   | 1,3 (poor) | houle 1,26 m / 7,9 s ouest, vent 39 km/h NO onshore |
| La Gravière (Hossegor)                                       | 1,6 (poor) | idem, vent onshore                                  |
| La Torche                                                    | 3,0 (poor) |                                                     |
| Lacanau 1,4 · Almanarre 0,8 · Côte des Basques 0 · Étretat 0 | poor       |                                                     |
| Meilleurs : La Baule 5,1 · Port-Blanc 4,5 · Petit Minou 4,2  | ok         | abrités du NO                                       |

Le 11/12 à 11 h UTC : Sauveterre 5,7 (vent de côté), Gravière 0,7 (onshore), Torche 5,9. Le 16/12 à 11 h UTC (production) : Sauveterre 7,9 (good), Gravière 10 (great, 2–3 m, vent faible classé onshore), Torche 7,6 (good) ; **41 spots « great » le même jour** : le v0 sature à 10 pour une grosse houle longue, sans pénaliser la taille excessive au-delà du niveau (c'est le `aboveLevel` qui protège l'utilisateur) → seuils à calibrer en priorité.

### Décisions prises sans vous

Voir la section « Décisions » ci-dessous (outils, contrainte D1, seed, moteur, auth, progression).

### Vos actions

1. **Google OAuth** : créer un client « Application Web » dans Google Cloud Console avec les URI de redirection exactes `https://houle-api.axel-barbeau02.workers.dev/api/auth/google/callback` et `http://localhost:8787/api/auth/google/callback` ; puis `npx wrangler secret put GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` (et les mettre dans `.dev.vars` en local).
2. **E-mail** : choisir le fournisseur (le code attend Resend, API HTTP) ; créer la clé, vérifier le domaine d'envoi, puis `npx wrangler secret put RESEND_API_KEY` et `MAIL_FROM` (ex. `Houle <connexion@votre-domaine>`).
3. Optionnel : `npx wrangler secret put ADMIN_TOKEN` (valeur aléatoire déjà générée dans `.secrets/admin-token`) pour activer `POST /api/admin/ingest`.
4. **Valider `docs/spots-a-valider.md`** (orientation, fenêtre de houle, difficulté, marée idéale, `beginnerFriendly`), puis passer les spots validés à `verified = 1`.
5. Passer le dépôt GitHub en privé si souhaité (il était déjà créé, public).
6. Si l'ingestion échoue pour cause de CPU, voir la mesure ci-dessus.

### Modifications à prévoir côté front (non faites)

- Générer les types depuis `openapi.json` (ex. `openapi-typescript`) pour remplacer/vérifier `src/types` ; le contrat suit les types du front sauf les écarts listés dans `docs/CONTRAT.md`.
- Client HTTP (URL de l'API en variable d'environnement, `Authorization: Bearer <token>`), remplacement des hooks mockés de `src/api/hooks.ts`.
- Écran de connexion : e-mail → saisie du code **ou** lien magique ; bouton Google (`GET /api/auth/google/start?redirect=…` puis lecture de `/connexion?ticket=…|error=…|next=…` et échange du ticket) ; stockage du jeton (localStorage), déconnexion, gestion des 401 (reconnexion) / 429 (attendre) / 503 (service indisponible).
- Nouvelles routes : `/api/spots/best-choice` et `/api/spots/{id}/board-ranking` (à la place de `best` et `boards/ranking`), favoris, `PATCH /api/me`, sessions de surf et progression.
- Gérer les champs nullables (`coefficient`, e-mail) et le nouvel état de semaine `missed`.
- Afficher l'attribution Open-Meteo (renvoyée par `/api/health`).

---

## Décisions

## Décisions prises sans validation

**Dépôt et outils**

- Le dépôt `BarbeauAxel/surfapp-back` existait déjà (vide, **public**) : conservé. Pour le passer en privé : `gh repo edit BarbeauAxel/surfapp-back --visibility private --accept-visibility-change-consequences`.
- `@cloudflare/vitest-pool-workers` est déprécié (renommé) et exige vitest 4 : j'utilise son successeur officiel `@cloudflare/vitest-plugin` avec vitest 5 (même API). Zod 4 avec `@hono/zod-openapi` 1.x. Dépendances ajoutées : hono, @hono/zod-openapi, zod, drizzle-orm, jose (imposées) ; dev : wrangler, typescript, vitest, @cloudflare/vitest-plugin, drizzle-kit, oxlint, prettier, @cloudflare/workers-types, @types/node. **Aucune autre dépendance** (Resend via `fetch`, pas de SDK ; pas de `tsx` : un petit hook Node `scripts/register.mjs` exécute les scripts TypeScript).
- `wrangler.jsonc` est en **production par défaut** (`ENVIRONMENT=production`) ; `npm run dev` passe `--var ENVIRONMENT:development`. Évite d'exposer `devCode` par erreur lors d'un déploiement.
- L'ordre des commits du plan est respecté à quelques regroupements près : score + niveau + planches + marées dans un seul commit moteur (l'index du module les exporte ensemble) ; connexion e-mail + sessions + `/api/me` ensemble ; tests du profil avec les planches.

**Contrainte découverte : D1 gratuit = 100 000 lignes écrites par jour**

- Le plan initial (10 spots toutes les 10 min, horaire, scores + prévisions sur 7 jours) écrirait ≈ 480 000 lignes/jour, soit 5× la limite. Décisions : créneaux de **3 h** (05, 08, 11, 14, 17, 20 h UTC) au lieu de l'horaire ; tables `forecasts`, `spot_scores`, `tide_extremes` en `WITHOUT ROWID` (migration éditée à la main : 1 ligne écrite au lieu de 2) ; pas d'index secondaire sur `spot_scores` ; **lot de 3 spots** par exécution (≈ 62 000 lignes/jour au lieu de 200 000+ pour un lot de 10). Chaque spot est rafraîchi toutes les ~5,5 h, ce qui reste cohérent avec les mises à jour des modèles (≈ 6 h). Le passage à l'offre payante = `INGEST_BATCH_SIZE` + `slotHoursUtc` (voir ARCHITECTURE.md).
- L'ingestion récupère les séries **horaires** (7 j + 1 j passé) pour détecter les marées, puis ne stocke que les créneaux. Les extrema de marée du jour précédent sont conservés pour reconstituer l'état de marée au petit matin.

**Données de référence**

- 97 spots (≥ « environ 100 »), 11 en Manche-Hauts-de-France, 15 en Bretagne, 16 en Pays de la Loire, 8 en Charente, 10 en Gironde, 14 dans les Landes, 13 au Pays basque, 10 en Méditerranée ; les 44 id du front sont tous présents. Tout est `verified = false`. Les orientations et fenêtres de houle sont des estimations (fenêtre = orientation ± 40–60°), la confiance par spot est dans `docs/spots-a-valider.md`.
- `forecastLat/forecastLon` : point à 0,02° (~2 km) au large dans la direction d'orientation ; vérifié auprès de l'API marine avec `cell_selection=sea`, qui renvoie toujours la cellule marine la plus proche : **0 spot décalé, 0 sans données**. La grille Open-Meteo fait ~0,08° : pour 41 spots la cellule utilisée est à plus de 4 km du point, dont **Malo-les-Bains (15 km), Les Rosaires (18 km), Les Conches (11 km), Lido de Sète (11 km), Bud-Bud (8 km), Hendaye (8 km), Gruissan (7 km)** : les prévisions de ces spots sont donc plus grossières (le modèle ne résout pas leur baie).
- Le point de prévision est stocké dans `seed/forecast-points.json` (généré par `npm run seed:verify-points`).

**Moteur v0**

- Taille effective = hauteur de **houle** (`swell_wave_height`, repli sur `wave_height`) × exposition ; exposition 1 dans la fenêtre, linéaire jusqu'à 0 à 90° hors fenêtre. Courbe taille → score et courbe période → multiplicateur, interpolées linéairement (valeurs dans `config.ts`). Vent : offshore ≥ 120° d'écart avec l'orientation, onshore ≤ 60°. Le vent ne peut ajouter que 2 points à une mer plate. Marée : ±0,7 selon l'écart au niveau idéal, ±0,3 selon le sens.
- Adaptation au niveau : maxima par niveau (vagues 1 / 1,8 / 2,8 m, difficulté 2 / 2 / 3 / 4) ; un débutant ne surfe que les spots `beginnerFriendly`.
- Planches : pourcentage = adéquation aux conditions × (0,65 + 0,35 × adéquation du volume) — une planche inadaptée aux vagues ne peut pas être « sauvée » par son volume ; plafonds par niveau et type (ex. shortboard débutant ≤ 35 %, mousse expert ≤ 30 %), et ≤ 30 % si les conditions dépassent le niveau. Multiplicateurs de volume par type (longboard ×1,7…). Poids par défaut 70 kg et niveau « intermédiaire » si le profil est vide (classement planches seulement).
- Coefficient de marée : **non calculé** (`null`) : sans table de marnage de référence par port, toute valeur serait fausse.
- Heures affichées : créneaux UTC convertis en heure locale Europe/Paris (donc « 6h, 9h… » en hiver, « 7h, 10h… » en été).

**Authentification et comptes**

- Hachage du code e-mail = SHA-256 de `email:code` (le code n'a que 10⁶ valeurs : la protection repose sur les 5 essais et les 10 minutes, pas sur le hachage). Un nouveau code invalide les précédents. Épuisement des 5 essais → 429.
- Google : le nonce est dérivé du `state` (aucune colonne de plus) ; `redirect_uri` = origine de la requête + `/api/auth/google/callback` ; le paramètre `redirect` n'accepte qu'un chemin relatif (pas de redirection ouverte) et revient au front en `?next=…`. Erreurs du retour Google = redirection vers `FRONT_URL/connexion?error=…` (le navigateur ne peut pas lire du JSON). Les trois routes Google répondent 503 sans `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET`.
- Un compte Google dont l'e-mail n'est pas vérifié par Google n'est jamais relié à un compte existant et est créé sans e-mail.
- Accès à la ressource d'un autre utilisateur : **403** (planches, sessions) ; ressource inconnue : 404.
- Jeton `Authorization` invalide ou expiré sur une route publique personnalisée : 401 (le front doit se reconnecter) plutôt que de ressembler à un visiteur anonyme.
- La première planche créée devient automatiquement principale ; supprimer la principale promeut la plus ancienne ; on ne peut pas retirer le statut de la seule principale (409). Garantie en base par un index unique partiel.
- Ajouts hors liste : `GET /api/sessions/{id}` (pour tester l'accès refusé), table `oauth_states` (state + PKCE), table `user_weeks` (voir ci-dessous), route d'exploitation `POST /api/admin/ingest` (inactive sans secret `ADMIN_TOKEN`, hors OpenAPI).

**Progression**

- XP, quêtes (3 : marée montante, autre planche notée, nouveau spot — la « leçon » du mock n'est pas une quête), badges (8, ceux du mock avec des critères que j'ai définis) et rangs (12) sont des constantes (`src/progress/config.ts`). Anti-abus : plus d'XP au-delà de 3 sessions par jour, sessions limitées à 30 jours dans le passé, pas de futur, doublon (même spot, même début) refusé.
- Un spot `aboveLevel` : XP de base seulement, aucune quête, et la semaine **ne valide pas** la série (on ne récompense pas la prise de risque). Le niveau est jugé d'après le score stocké au créneau de la session (sinon seulement la difficulté du spot).
- Série « gelée » : les prévisions étant purgées après 24 h, on ne peut pas savoir a posteriori si des conditions adaptées existaient. La table `user_weeks` enregistre, à chaque consultation de `/api/progress` ou à chaque session, s'il existait des conditions adaptées dans la zone ; une semaine sans session et sans relevé est **manquée** (nouvel état `missed`, écart de contrat) ; sans session mais avec relevé « rien d'adapté », elle est **gelée**. Une panne de prévisions ne gèle rien.
- Badge « Quiver ×3 » : évalué à l'enregistrement d'une session (pas à la création de la 3ᵉ planche).

**Sécurité**

- CORS limité à `ALLOWED_ORIGINS`, en-têtes de `hono/secure-headers`, corps limité à 16 Ko (413), validation Zod partout, logs d'erreur sans message d'exception utilisateur.

## Points bloqués / non faits

- **Secret `ADMIN_TOKEN` non posé en production** : l'action a été refusée par le classificateur de permissions (création d'un secret non demandée explicitement). La route `POST /api/admin/ingest` reste donc désactivée (404) en production. Contournement légitime utilisé : `npm run ingest:bootstrap` + `wrangler d1 execute --remote --file` (même code d'ingestion, SQL généré localement) pour remplir la base immédiatement. Pour activer la route : `npx wrangler secret put ADMIN_TOKEN` (une valeur aléatoire est dans `.secrets/admin-token`, ignoré par git).
- Aucune vérification sur navigateur ou appareil réel ; pas de test de charge.
- Mode sombre, notifications push : hors périmètre.
- Un push n'a jamais échoué.

## Problèmes rencontrés

- Node strict ne résout pas les imports sans extension et refuse les propriétés de paramètre TypeScript : ajout d'un hook de résolution (`scripts/register.mjs`) et retrait des propriétés de paramètre (`ApiError`, `ResendMailer`).
- `wrangler dev` en arrière-plan ne recharge pas le code : redémarrage manuel pour mesurer le CPU.
- L'horloge du bac à sable est au 10/12/2026 (hiver) : le badge « Hiver au large » se débloque donc dans les tests ; les assertions n'en dépendent pas.

## Commits

- c5a8558 chore: initialisation du Worker Hono TypeScript
- fe87059 chore: lint, formatage, tests et configuration de l'éditeur
- ec0ca42 feat(db): schéma Drizzle et première migration
- 8191904 feat(seed): régions et spots de référence + docs/spots-a-valider.md
- 1a878f4 feat(engine): score de spot, niveau, marées et recommandation de planche v0 avec tests
- 6114f49 feat(ingest): client Open-Meteo multi-spots, tâche planifiée par lots, marées et scores
- b8e0a39 feat(api): socle Hono (erreurs, CORS, OpenAPI), health et régions
- dd90578 feat(api): liste et détail des spots
- 6592bc7 feat(auth): connexion par code et lien e-mail, sessions, profil (/api/me)
- 9343269 feat(auth): connexion Google (code d'autorisation, PKCE, ID token via JWKS, ticket)
- 85916cf feat(api): planches et planche principale, tests du profil
- ea29b7f feat(api): favoris
- 170aad0 feat(api): meilleur choix et classement des planches
- 8c6a57e feat(api): sessions de surf, XP, séries, quêtes et badges
- 990db56 feat(ingest): mesure CPU, lot par défaut de 3 spots (offre gratuite), route d'exploitation et ménage horaire
- 715550a test: parcours d'intégration complet et export openapi.json
- 0424d2a chore(deploy): déploiement Cloudflare (D1, cron, production par défaut) et script d'ingestion initiale
- d3e661e docs: contrat, architecture, README et CLAUDE.md
- (dernier) docs: journal et récapitulatif

## Mesure complémentaire

- Cellules marines éloignées : voir « Données de référence » ci-dessus.
