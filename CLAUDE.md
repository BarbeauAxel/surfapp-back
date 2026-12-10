# Houle — back (surfapp-back)

API d'une PWA de prévisions de surf pour toute la France : score des spots, recommandation de planche, gamification (XP, séries hebdomadaires, quêtes, badges). Le front (`../surfapp-front`, https://surfapp-front.pages.dev) est une maquette qui consommera cette API ; son contrat de départ est dans `../surfapp-front/src/types`. **Ne jamais modifier le repo front depuis ici.**

## Stack

Cloudflare Workers (TypeScript strict) · Hono + `@hono/zod-openapi` (Zod 4) · D1 (SQLite) + Drizzle ORM · jose (JWKS Google) · Vitest + `@cloudflare/vitest-plugin` (successeur de vitest-pool-workers) · oxlint + Prettier · Node 26 (`.nvmrc`).
Aucune autre dépendance sans justification écrite dans `docs/JOURNAL.md`.

## Commandes

| Commande                                     | Effet                                                                                                                            |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                | `wrangler dev --test-scheduled` en mode développement (ConsoleMailer, `devCode`) ; ingestion : `curl localhost:8787/__scheduled` |
| `npm test` / `typecheck` / `lint` / `format` | tests Workers + D1 locale, `tsc`, oxlint, Prettier                                                                               |
| `npm run check`                              | typecheck + lint + test (à passer avant chaque commit)                                                                           |
| `npm run db:generate`                        | nouvelle migration Drizzle après un changement de `src/db/schema.ts`                                                             |
| `npm run db:migrate:local` / `:remote`       | applique `migrations/` (wrangler d1 migrations)                                                                                  |
| `npm run seed:generate`                      | régénère `seed/seed.sql` et `docs/spots-a-valider.md` depuis `seed/*.ts`                                                         |
| `npm run db:seed:local` / `:remote`          | insère régions et spots (upsert, ne touche pas `verified`)                                                                       |
| `npm run seed:verify-points`                 | vérifie les points de prévision auprès d'Open-Meteo (`seed/forecast-points.json`)                                                |
| `npm run ingest:bootstrap`                   | génère du SQL d'ingestion (`.secrets/ingest/*.sql`) pour remplir une base distante sans attendre le cron                         |
| `npm run openapi`                            | écrit `openapi.json` (à committer quand le contrat change)                                                                       |
| `npm run deploy`                             | `wrangler deploy`                                                                                                                |

## Structure

```
src/index.ts      fetch + scheduled          src/app.ts     Hono : CORS, erreurs, OpenAPI
src/server.ts     assemblage des routes      src/routes/    une route par domaine
src/contract/     schémas Zod partagés (source de vérité du contrat)
src/db/           schéma Drizzle, requêtes   src/engine/    score, niveau, planches, marées (fonctions pures)
src/ingest/       Open-Meteo + tâche planifiée   src/auth/  sessions, Google    src/mail/  Console/Resend
src/progress/     XP, quêtes, badges, séries     src/lib/   géo, dates, hachage, rate limit, viewer
seed/             régions et ~100 spots      migrations/    SQL versionné    scripts/  outils Node
test/             Vitest dans le Worker (D1 locale, fixtures Open-Meteo enregistrées)
```

## Conventions

- Erreurs : toujours `{ error: { code, message } }` en français via `ApiError` (`src/lib/errors.ts`). Codes HTTP exacts (400, 401, 403, 404, 409, 413, 429, 503).
- Toute entrée passe par un schéma Zod ; SQL uniquement via Drizzle ou requêtes paramétrées ; aucun secret, code ou jeton dans les logs.
- Tous les seuils du moteur sont dans `src/engine/config.ts` (moteur v0 provisoire) ; règles de progression dans `src/progress/config.ts`.
- Dates en ms epoch UTC en base. Créneaux de prévision de 3 h (UTC 5, 8, 11, 14, 17, 20), voir `src/ingest/config.ts`.
- Les routes de collection avec `{id}` s'enregistrent **après** les routes statiques (`best-choice`).
- Scripts Node : exécutés avec `--import ./scripts/register.mjs` (résout les imports sans extension) ; pas de syntaxe TS hors « strip-only » (pas de propriétés de paramètre, d'enum).
- Commits : Conventional Commits en français, petits ; typecheck + lint + tests verts avant chaque commit ; pas de rebase ni de force push. Journal : une ligne par commit dans `docs/JOURNAL.md`.
- Un changement de contrat = mettre à jour `src/contract`, `docs/CONTRAT.md` et `openapi.json`.

## Limites de l'offre gratuite Workers (à respecter)

10 ms de CPU par invocation · 50 sous-requêtes · 5 Cron Triggers · D1 : **100 000 lignes écrites/jour**, 5 M lues, 100 paramètres par requête. Conséquences : requêtes de lecture seule sur données précalculées ; ingestion par lots de 3 spots toutes les 10 min, créneaux de 3 h, tables `WITHOUT ROWID`. Détails et passage à l'offre payante (paramètres seulement) : `docs/ARCHITECTURE.md`.

## Configuration

`wrangler.jsonc` = production par défaut (`ENVIRONMENT=production`) ; `npm run dev` passe `--var ENVIRONMENT:development`. Secrets (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY`, `MAIL_FROM`, `ADMIN_TOKEN`) : `.dev.vars` en local (ignoré par git, modèle `.dev.vars.example`), `wrangler secret put` en production. Ne jamais committer de secret.
