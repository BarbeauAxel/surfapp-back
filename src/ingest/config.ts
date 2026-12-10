// Paramètres d'ingestion. Les valeurs « offre gratuite » sont les défauts ; l'offre payante ne
// demande que de changer les variables d'environnement (voir docs/ARCHITECTURE.md).

export const INGEST_DEFAULTS = {
  /** Spots traités par exécution (cron toutes les 10 min). */
  batchSize: 3,
  timeoutMs: 8000,
  /** Heures UTC conservées chaque jour (créneaux de 3 h ; 6h–21h en heure d'hiver française). */
  slotHoursUtc: [5, 8, 11, 14, 17, 20] as number[],
  forecastDays: 7,
  /** Jours passés demandés (pour retrouver la marée précédant minuit). */
  pastDays: 1,
  /** Les lignes plus anciennes que ça sont purgées. */
  retainPastMs: 24 * 3_600_000,
}

export const OPEN_METEO = {
  marineUrl: 'https://marine-api.open-meteo.com/v1/marine',
  weatherUrl: 'https://api.open-meteo.com/v1/forecast',
  marineVars: [
    'wave_height',
    'swell_wave_height',
    'swell_wave_period',
    'swell_wave_direction',
    'sea_level_height_msl',
    'sea_surface_temperature',
  ],
  weatherVars: ['wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m'],
  attribution: {
    provider: 'Open-Meteo',
    url: 'https://open-meteo.com/',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    text: 'Données météo et marines : Open-Meteo.com (CC BY 4.0)',
  },
}
