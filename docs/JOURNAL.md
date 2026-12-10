# Journal de développement — Houle back

## Décisions prises sans validation

- Le dépôt `BarbeauAxel/surfapp-back` existait déjà (vide, **public**) : conservé tel quel. À passer en privé si souhaité (`gh repo edit --visibility private --accept-visibility-change-consequences`).
- `@cloudflare/vitest-pool-workers` est déprécié (renommé) et exige vitest 4 : utilisation de son successeur officiel `@cloudflare/vitest-plugin` avec vitest 5 (même API, `cloudflareTest()`).
- Zod 4 (version stable actuelle) avec `@hono/zod-openapi` 1.x.

## Commits
