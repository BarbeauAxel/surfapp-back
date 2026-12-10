export interface SeedRegion {
  id: string
  name: string
  facade: 'manche' | 'atlantique' | 'mediterranee'
  lat: number
  lon: number
}

// Mêmes id, noms et points de référence que ../surfapp-front/src/mocks/regions.ts
export const seedRegions: SeedRegion[] = [
  { id: 'manche', name: 'Manche – Normandie', facade: 'manche', lat: 49.18, lon: -0.37 },
  { id: 'bretagne', name: 'Bretagne', facade: 'atlantique', lat: 47.99, lon: -4.1 },
  {
    id: 'pays-de-la-loire',
    name: 'Pays de la Loire',
    facade: 'atlantique',
    lat: 46.5,
    lon: -1.79,
  },
  {
    id: 'charente',
    name: 'Charente-Maritime',
    facade: 'atlantique',
    lat: 46.16,
    lon: -1.15,
  },
  { id: 'gironde', name: 'Gironde', facade: 'atlantique', lat: 44.66, lon: -1.17 },
  { id: 'landes', name: 'Landes', facade: 'atlantique', lat: 43.64, lon: -1.43 },
  {
    id: 'pays-basque',
    name: 'Pays basque',
    facade: 'atlantique',
    lat: 43.49,
    lon: -1.47,
  },
  {
    id: 'mediterranee',
    name: 'Méditerranée',
    facade: 'mediterranee',
    lat: 43.61,
    lon: 3.88,
  },
]
