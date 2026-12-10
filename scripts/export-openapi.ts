// Écrit openapi.json à la racine (document OpenAPI 3.1 du contrat). Usage : npm run openapi
import { writeFileSync } from 'node:fs'
import { openApiInfo } from '../src/app.ts'
import { buildApp } from '../src/server.ts'

const doc = buildApp().getOpenAPI31Document(openApiInfo)
writeFileSync('openapi.json', JSON.stringify(doc, null, 2) + '\n')
console.log(`openapi.json écrit : ${Object.keys(doc.paths ?? {}).length} chemins`)
