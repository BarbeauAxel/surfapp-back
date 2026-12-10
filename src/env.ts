/** Liaisons et variables du Worker (wrangler.jsonc + secrets). */
export interface Bindings {
  DB: D1Database
  ENVIRONMENT: 'development' | 'production'
  FRONT_URL: string
  ALLOWED_ORIGINS: string
  /** Nombre de spots traités par exécution planifiée (défaut 10). */
  INGEST_BATCH_SIZE?: string
  OPEN_METEO_TIMEOUT_MS?: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  RESEND_API_KEY?: string
  /** Secret facultatif : active POST /api/admin/ingest. */
  ADMIN_TOKEN?: string
  MAIL_FROM?: string
}
