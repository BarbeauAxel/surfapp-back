// Permet à Node d'exécuter les .ts du projet (imports sans extension, comme avec le bundler).
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !/\.[cm]?[jt]s$|\.json$/.test(specifier) &&
      context.parentURL
    ) {
      const base = new URL(specifier, context.parentURL)
      for (const ext of ['.ts', '/index.ts']) {
        const candidate = new URL(base.href + ext)
        if (existsSync(fileURLToPath(candidate)))
          return nextResolve(candidate.href, context)
      }
    }
    return nextResolve(specifier, context)
  },
})
