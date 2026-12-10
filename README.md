# Houle — API (surfapp-back)

API des prévisions de surf **Houle** (France entière) : score des spots, planche idéale, XP, séries hebdomadaires, quêtes et badges. Cloudflare Workers + D1, offre gratuite.

- API déployée : **https://houle-api.axel-barbeau02.workers.dev** (`/api/health`, `/api/regions`, `/api/spots`, `/api/openapi.json`)
- Front : https://surfapp-front.pages.dev
- Contrat : [docs/CONTRAT.md](docs/CONTRAT.md) · [openapi.json](openapi.json) · Architecture : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · Journal : [docs/JOURNAL.md](docs/JOURNAL.md)

## Démarrage

```bash
nvm use                      # Node 26
npm install
cp .dev.vars.example .dev.vars    # secrets locaux facultatifs (Google, Resend)
npm run db:migrate:local && npm run db:seed:local
npm run dev                  # http://localhost:8787
curl localhost:8787/__scheduled   # lance un lot d'ingestion (3 spots) ; à répéter ~33 fois pour couvrir ~100 spots
npm test                     # tests dans le runtime Workers (D1 locale)
```

En développement, `POST /api/auth/email/start` renvoie `devCode` et l'e-mail s'affiche dans la console. Jamais en production.

## Déploiement (Cloudflare)

Prérequis : `npx wrangler login`.

```bash
npx wrangler d1 create houle-db           # copier database_id dans wrangler.jsonc
npm run db:migrate:remote && npm run db:seed:remote
npm run deploy
npm run ingest:bootstrap                  # génère .secrets/ingest/*.sql
for f in .secrets/ingest/*.sql; do npx wrangler d1 execute houle-db --remote --yes --file=$f; done
# Secrets (facultatifs tant que la fonctionnalité n'est pas utilisée) :
npx wrangler secret put RESEND_API_KEY; npx wrangler secret put MAIL_FROM
npx wrangler secret put GOOGLE_CLIENT_ID; npx wrangler secret put GOOGLE_CLIENT_SECRET
```

Sans `RESEND_API_KEY`/`MAIL_FROM`, la connexion par e-mail répond **503** en production ; sans identifiants Google, les routes Google répondent **503**. C'est attendu.
URL de redirection Google à déclarer : `https://houle-api.axel-barbeau02.workers.dev/api/auth/google/callback` (et `http://localhost:8787/api/auth/google/callback` pour le développement).

## Données et attribution

Prévisions météo et marines : **[Open-Meteo.com](https://open-meteo.com/)** — licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). L'attribution est exposée par `GET /api/health`.
Les spots (`seed/spots.ts`) sont rédigés de mémoire, sans import d'une base tierce ; ils sont tous `verified = false` : voir [docs/spots-a-valider.md](docs/spots-a-valider.md).

## Moteur v0

Provisoire, simple et explicable : `src/engine/` (fonctions pures), seuils dans `src/engine/config.ts`. Score = taille effective (houle × exposition) pondérée par la période, + vent offshore/side/onshore, + marée. Voir `docs/ARCHITECTURE.md`.
