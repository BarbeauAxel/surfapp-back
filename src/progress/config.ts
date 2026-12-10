// Règles de progression (constantes en code, valeurs de départ à ajuster).

export const XP_RULES = {
  /** XP de base d'une session. */
  base: 40,
  /** Bonus (jamais attribués sur un spot au-dessus du niveau). */
  longSessionMin: 90,
  longSessionBonus: 10,
  ratedBonus: 5,
  newSpotBonus: 15,
  /** Au-delà, les sessions du même jour ne rapportent plus d'XP (anti-abus). */
  maxRewardedSessionsPerDay: 3,
  /** Une session ne peut pas dater de plus de N jours, ni être dans le futur. */
  maxAgeDays: 30,
  futureToleranceMs: 5 * 60_000,
}

/** Rangs : XP cumulé minimal pour chaque rang. */
export const RANKS: { rank: number; title: string; minXp: number }[] = [
  { rank: 1, title: 'Curieux de la vague', minXp: 0 },
  { rank: 2, title: 'Premier take-off', minXp: 100 },
  { rank: 3, title: 'Apprenti glisseur', minXp: 250 },
  { rank: 4, title: 'Rameur régulier', minXp: 450 },
  { rank: 5, title: 'Glisseur', minXp: 700 },
  { rank: 6, title: 'Glisseur avancé', minXp: 950 },
  { rank: 7, title: 'Glisseur confirmé', minXp: 1200 },
  { rank: 8, title: 'Chasseur de houle', minXp: 1500 },
  { rank: 9, title: 'Lecteur de ciel', minXp: 1850 },
  { rank: 10, title: 'Maître des bancs', minXp: 2250 },
  { rank: 11, title: 'Légende locale', minXp: 2700 },
  { rank: 12, title: 'Gardien de la houle', minXp: 3200 },
]

export interface QuestDef {
  id: string
  title: string
  subtitle: string
  xp: number
}

export const QUESTS: QuestDef[] = [
  {
    id: 'q-maree-montante',
    title: 'Surfer à marée montante',
    subtitle: 'Sur un spot adapté à ton niveau',
    xp: 60,
  },
  {
    id: 'q-autre-planche',
    title: 'Tester une autre planche',
    subtitle: 'Note ton ressenti après la session',
    xp: 40,
  },
  {
    id: 'q-nouveau-spot',
    title: 'Découvrir un nouveau spot',
    subtitle: 'Un spot adapté où tu n’as jamais surfé',
    xp: 50,
  },
]

export interface BadgeDef {
  id: string
  name: string
  short: string
}

export const BADGES: BadgeDef[] = [
  { id: 'premiere-session', name: 'Première session', short: '1' },
  { id: 'leve-tot', name: 'Lève-tôt', short: '6h' },
  { id: 'lecteur-de-houle', name: 'Lecteur de houle', short: 'Hs' },
  { id: 'cinq-spots', name: '5 spots', short: '5' },
  { id: 'hiver-au-large', name: 'Hiver au large', short: '4/3' },
  { id: 'quiver-x3', name: 'Quiver ×3', short: '×3' },
  { id: 'dix-spots', name: '10 spots', short: '10' },
  { id: 'cinquante-sessions', name: '50 sessions', short: '50' },
]

export const BADGE_RULES = {
  /** « Lève-tôt » : session démarrée avant cette heure (Europe/Paris). */
  earlyHour: 7,
  /** « Lecteur de houle » : nombre de sessions notées. */
  ratedSessions: 5,
  /** « Hiver au large » : mois (1–12) concernés. */
  winterMonths: [12, 1, 2],
  quiver: 3,
  spotsSmall: 5,
  spotsBig: 10,
  sessionsBig: 50,
}

export const LESSONS = [
  { id: 'l1', title: 'Pourquoi la période de houle compte', minutes: 2 },
  { id: 'l2', title: 'Lire le vent offshore', minutes: 2 },
  { id: 'l3', title: 'Marée et bancs de sable', minutes: 3 },
  { id: 'l4', title: 'Choisir le volume de sa planche', minutes: 3 },
  { id: 'l5', title: 'Courants de baïne : les reconnaître', minutes: 3 },
  { id: 'l6', title: 'Priorité dans le line-up', minutes: 2 },
  { id: 'l7', title: 'Bien lire une carte de prévisions', minutes: 2 },
]

/** Nombre de semaines affichées dans la série. */
export const WEEKS_SHOWN = 6
