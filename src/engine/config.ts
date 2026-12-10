// Moteur v0 : TOUS les seuils sont ici. Version provisoire, à remplacer par les vraies règles.

export const SCORE_CONFIG = {
  /** Exposition : au-delà de la fenêtre de houle, le facteur décroît jusqu'à 0 à cet écart (°). */
  exposureFalloffDeg: 90,
  /** Fourchette de taille affichée : effective × (1 ± spread). */
  waveRangeSpread: 0.2,
  /** Taille effective (m) → score de base 0–10, interpolé linéairement entre ces points. */
  sizeCurve: [
    [0, 0],
    [0.3, 1],
    [0.6, 3],
    [1.0, 5.5],
    [1.5, 7.5],
    [2.0, 8.5],
    [3.0, 9],
    [4.0, 8],
    [6.0, 5],
  ] as [number, number][],
  /** Période (s) → multiplicateur d'énergie, interpolé linéairement. */
  periodCurve: [
    [4, 0.5],
    [6, 0.65],
    [8, 0.85],
    [10, 1],
    [12, 1.1],
    [15, 1.2],
  ] as [number, number][],
  wind: {
    /** Direction du vent vs orientation du spot : écart ≥ offshoreMinDelta → offshore. */
    offshoreMinDelta: 120,
    /** Écart ≤ onshoreMaxDelta → onshore, entre les deux → side. */
    onshoreMaxDelta: 60,
    /** Sous ce seuil (km/h) le vent a peu d'effet et la surface est lisse. */
    lightKmh: 8,
    lightBonus: 0.5,
    offshoreBonus: 1.5,
    /** Offshore trop fort : bonus décroissant entre strongKmh et veryStrongKmh. */
    offshoreStrongKmh: 30,
    offshoreVeryStrongKmh: 50,
    offshoreVeryStrongPenalty: -0.5,
    sidePenaltyBase: 0.5,
    sidePenaltyPerKmh: 0.05,
    sidePenaltyMax: 2,
    onshorePenaltyPerKmh: 0.12,
    onshorePenaltyMax: 4,
    /** Seuils de libellé (km/h). */
    strongKmh: 25,
  },
  tide: {
    /** Hauteur relative cible (0 = basse, 1 = haute) selon idealTide. */
    targetLevel: { low: 0.15, mid: 0.5, high: 0.85 } as Record<string, number>,
    goodDelta: 0.2,
    okDelta: 0.4,
    goodBonus: 0.7,
    badPenalty: -0.5,
    moveBonus: 0.3,
    movePenalty: -0.2,
  },
  /** Le vent ne peut pas sauver une mer plate : score ≤ base + cette marge. */
  maxBoostOverWaves: 2,
  /** poor < ok ≤ … : bornes inférieures de chaque qualité. */
  qualityThresholds: { ok: 4, good: 6, great: 8 },
  /** Seuils des raisons. */
  reasons: {
    goodExposure: 0.9,
    badExposure: 0.5,
    tinyWaveM: 0.5,
    bigWaveM: 3,
    longPeriodS: 12,
    shortPeriodS: 7,
    maxReasons: 4,
  },
}

/** Limites par niveau : au-dessus, le spot est « au-dessus du niveau ». */
export const LEVEL_CONFIG = {
  maxWaveM: { debutant: 1.0, intermediaire: 1.8, confirme: 2.8, expert: 99 },
  maxDifficulty: { debutant: 2, intermediaire: 2, confirme: 3, expert: 4 },
  /** Un débutant ne surfe que les spots marqués « débutant OK ». */
  beginnerRequiresFlag: true,
}

/** Litres par kg selon le niveau (valeurs de départ). */
export const VOLUME_PER_KG = {
  debutant: 1.0,
  intermediaire: 0.55,
  confirme: 0.42,
  expert: 0.37,
}

export const BOARD_CONFIG = {
  /** Par type : plage de taille effective (m) et d'énergie (m²·s) où la planche fonctionne. */
  profiles: {
    mousse: {
      minWave: 0.2,
      maxWave: 1.0,
      minEnergy: 0.5,
      maxEnergy: 12,
      volumeMult: 1.15,
      label: 'Mousse',
    },
    longboard: {
      minWave: 0.3,
      maxWave: 1.5,
      minEnergy: 1,
      maxEnergy: 25,
      volumeMult: 1.7,
      label: 'Longboard',
    },
    'mid-length': {
      minWave: 0.5,
      maxWave: 1.8,
      minEnergy: 3,
      maxEnergy: 35,
      volumeMult: 1.25,
      label: 'Mid-length',
    },
    fish: {
      minWave: 0.5,
      maxWave: 1.6,
      minEnergy: 3,
      maxEnergy: 30,
      volumeMult: 1.1,
      label: 'Fish',
    },
    shortboard: {
      minWave: 0.8,
      maxWave: 3.0,
      minEnergy: 8,
      maxEnergy: 120,
      volumeMult: 1.0,
      label: 'Shortboard',
    },
    gun: {
      minWave: 2.0,
      maxWave: 8.0,
      minEnergy: 40,
      maxEnergy: 1000,
      volumeMult: 1.0,
      label: 'Gun',
    },
  } as Record<
    string,
    {
      minWave: number
      maxWave: number
      minEnergy: number
      maxEnergy: number
      volumeMult: number
      label: string
    }
  >,
  /** Écart relatif au bord de plage à partir duquel l'adéquation tombe à 0. */
  rangeTolerance: 0.5,
  /** Poids de la taille et de l'énergie dans l'adéquation aux conditions. */
  waveWeight: 0.6,
  /** Volume : pas de pénalité jusqu'à ±volumeOkPct, 0 à ±volumeZeroPct. */
  volumeOkPct: 0.1,
  volumeZeroPct: 0.4,
  /** Pourcentage = conditions × (1 − volumeWeight + volumeWeight × adéquation du volume) : une planche hors conditions ne peut pas être sauvée par son volume. */
  volumeWeight: 0.35,
  /** Plafond du pourcentage si les conditions dépassent le niveau. */
  aboveLevelCap: 30,
  /** Plafonds par niveau et type de planche (inadapté au niveau). */
  levelTypeCap: {
    debutant: { shortboard: 35, gun: 15, fish: 55 },
    intermediaire: { gun: 40, mousse: 60 },
    confirme: { mousse: 40, gun: 70 },
    expert: { mousse: 30 },
  } as Record<string, Record<string, number>>,
  /** Arrondi du volume recommandé à la location (L). */
  rentalVolumeStep: 5,
}

/** Meilleur choix : créneau par défaut = prochaines heures de jour. */
export const BEST_CHOICE_CONFIG = {
  windowHours: 3,
  dayStartHourUtc: 6,
  dayEndHourUtc: 20,
}

/** Libellés d'affichage (seuils, sans logique de score). */
export const LABEL_CONFIG = {
  /** Température de l'eau (°C) → équipement : première ligne dont le seuil est dépassé. */
  wetsuit: [
    [22, 'Shorty ou lycra'],
    [18, 'Combi 3/2 mm'],
    [15, 'Combi 4/3 mm'],
    [12, 'Combi 4/3 mm, chaussons'],
    [-99, 'Combi 5/4 mm, cagoule'],
  ] as [number, string][],
  /** Taille effective moyenne (m) → libellé. */
  waveSize: [
    [2.5, 'Taille surcote et plus'],
    [1.7, 'Taille tête à surcote'],
    [1.1, 'Taille épaule à tête'],
    [0.6, 'Taille genou à taille'],
    [-1, 'Quasi plat'],
  ] as [number, string][],
}
