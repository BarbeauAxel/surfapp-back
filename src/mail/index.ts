import type { Bindings } from '../env'
import { unavailable } from '../lib/errors'

export interface MailMessage {
  to: string
  subject: string
  text: string
  html: string
}

export interface Mailer {
  send(message: MailMessage): Promise<void>
}

/** Développement : affiche l'e-mail dans les logs, n'envoie rien. */
export class ConsoleMailer implements Mailer {
  async send(m: MailMessage) {
    console.log(
      `\n--- E-mail (ConsoleMailer, développement) ---\nÀ : ${m.to}\nObjet : ${m.subject}\n\n${m.text}\n---\n`,
    )
  }
}

/** Production : API Resend via fetch (aucune dépendance). */
export class ResendMailer implements Mailer {
  private readonly apiKey: string
  private readonly from: string
  private readonly fetcher: typeof fetch

  constructor(apiKey: string, from: string, fetcher: typeof fetch = fetch) {
    this.apiKey = apiKey
    this.from = from
    this.fetcher = fetcher
  }

  async send(m: MailMessage) {
    const res = await this.fetcher('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.from,
        to: [m.to],
        subject: m.subject,
        text: m.text,
        html: m.html,
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) throw new Error(`Resend a répondu ${res.status}`)
  }
}

/**
 * Développement → ConsoleMailer. Production → ResendMailer, ou 503 clair si la clé manque.
 * `override` sert aux tests.
 */
export function getMailer(env: Bindings, override?: Mailer): Mailer {
  if (override) return override
  if (env.ENVIRONMENT === 'development') return new ConsoleMailer()
  if (!env.RESEND_API_KEY || !env.MAIL_FROM)
    throw unavailable(
      "La connexion par e-mail n'est pas encore configurée. Réessaie plus tard.",
    )
  return new ResendMailer(env.RESEND_API_KEY, env.MAIL_FROM)
}

export function loginEmail(
  code: string,
  link: string,
): Pick<MailMessage, 'subject' | 'text' | 'html'> {
  return {
    subject: `Ton code de connexion Houle : ${code}`,
    text: `Bonjour,\n\nTon code de connexion Houle : ${code}\n\nOu connecte-toi en un clic :\n${link}\n\nCe code est valable 10 minutes et ne sert qu'une fois. Si tu n'as pas demandé cet e-mail, ignore-le.\n\n— Houle`,
    html: `<p>Bonjour,</p><p>Ton code de connexion Houle :</p><p style="font-size:28px;font-weight:700;letter-spacing:4px">${code}</p><p>Ou <a href="${link}">connecte-toi en un clic</a>.</p><p style="color:#5B6B7C">Ce code est valable 10 minutes et ne sert qu'une fois. Si tu n'as pas demandé cet e-mail, ignore-le.</p><p>— Houle</p>`,
  }
}
