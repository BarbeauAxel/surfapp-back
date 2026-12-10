export type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 413 | 429 | 500 | 503

/** Erreur métier : convertie en { error: { code, message } } par le gestionnaire d'erreurs. */
export class ApiError extends Error {
  constructor(
    readonly status: ErrorStatus,
    readonly code: string,
    message: string,
    readonly headers?: Record<string, string>,
  ) {
    super(message)
  }
}

export const badRequest = (message: string, code = 'requete_invalide') =>
  new ApiError(400, code, message)
export const unauthorized = (message = 'Authentification requise.') =>
  new ApiError(401, 'non_authentifie', message)
export const forbidden = (message = 'Accès interdit.') =>
  new ApiError(403, 'interdit', message)
export const notFound = (message = 'Ressource introuvable.') =>
  new ApiError(404, 'introuvable', message)
export const conflict = (message: string) => new ApiError(409, 'conflit', message)
export const unavailable = (message: string) =>
  new ApiError(503, 'service_indisponible', message)
