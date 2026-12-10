// Données de référence rédigées de mémoire (connaissances générales), sans import depuis
// aucune base de spots tierce. Tout est `verified = false` : à valider (docs/spots-a-valider.md).
// Orientation : direction (°) vers laquelle la plage fait face. Fenêtre de houle : plage de
// directions (°) d'où la houle entre sur le spot ; min > max signifie que la fenêtre passe par le nord.
import type { SeedRegion } from './regions'

export type Confidence = 'haute' | 'moyenne' | 'basse'

export interface SeedSpot {
  id: string
  name: string
  town: string
  regionId: SeedRegion['id']
  lat: number
  lon: number
  facingDeg: number
  swellWindowMinDeg: number
  swellWindowMaxDeg: number
  breakType: 'beach' | 'reef' | 'point'
  difficulty: 1 | 2 | 3 | 4
  beginnerFriendly: boolean
  idealTide: 'low' | 'mid' | 'high' | 'all'
  idealTideMove: 'rising' | 'falling' | 'any'
  tideNegligible: boolean
  confidence: Confidence
  notes?: string
}

type B = 'beach' | 'reef' | 'point'
type T = 'low' | 'mid' | 'high' | 'all'
type M = 'rising' | 'falling' | 'any'
type D = 1 | 2 | 3 | 4

const MAN = 'manche'
const BRE = 'bretagne'
const PDL = 'pays-de-la-loire'
const CHA = 'charente'
const GIR = 'gironde'
const LAN = 'landes'
const BAS = 'pays-basque'
const MED = 'mediterranee'

/** Fenêtre de houle : face ± demi-largeur (défaut 50°), normalisée 0–359. */
const win = (face: number, half = 50): [number, number] => [
  (((face - half) % 360) + 360) % 360,
  (face + half) % 360,
]

function s(
  id: string,
  name: string,
  town: string,
  regionId: string,
  lat: number,
  lon: number,
  facingDeg: number,
  breakType: B,
  difficulty: D,
  beginnerFriendly: boolean,
  idealTide: T,
  idealTideMove: M,
  confidence: Confidence,
  opts: { half?: number; window?: [number, number]; notes?: string } = {},
): SeedSpot {
  const [min, max] = opts.window ?? win(facingDeg, opts.half)
  return {
    id,
    name,
    town,
    regionId,
    lat,
    lon,
    facingDeg,
    swellWindowMinDeg: min,
    swellWindowMaxDeg: max,
    breakType,
    difficulty,
    beginnerFriendly,
    idealTide,
    idealTideMove,
    tideNegligible: regionId === MED,
    confidence,
    notes: opts.notes,
  }
}

export const seedSpots: SeedSpot[] = [
  // ───────── Manche – Normandie / Hauts-de-France ─────────
  s('siouville', 'Siouville', 'Siouville-Hague', MAN, 49.56, -1.85, 270, 'beach', 2, true, 'mid', 'rising', 'moyenne'),
  s('sciotot', 'Sciotot', 'Les Pieux', MAN, 49.49, -1.86, 270, 'beach', 2, true, 'mid', 'any', 'moyenne'),
  s('vauville', 'Vauville', 'Vauville', MAN, 49.62, -1.84, 275, 'beach', 2, false, 'mid', 'any', 'moyenne'),
  s('surtainville', 'Surtainville', 'Surtainville', MAN, 49.4, -1.82, 270, 'beach', 2, true, 'mid', 'any', 'moyenne'),
  s('etretat', 'Étretat', 'Étretat', MAN, 49.71, 0.2, 300, 'beach', 3, false, 'high', 'any', 'basse', { half: 40, notes: 'Plage de galets, vague sensible à la marée.' }),
  s('quiberville', 'Quiberville', 'Quiberville-sur-Mer', MAN, 49.9, 0.95, 345, 'beach', 2, true, 'mid', 'any', 'basse', { window: [290, 40] }),
  s('le-havre', 'Plage du Havre', 'Le Havre', MAN, 49.49, 0.09, 250, 'beach', 2, true, 'mid', 'any', 'basse', { half: 40 }),
  s('hardelot', 'Hardelot', 'Neufchâtel-Hardelot', MAN, 50.63, 1.57, 275, 'beach', 2, true, 'mid', 'rising', 'moyenne', { half: 55, notes: 'Mer du Nord / Manche : houles de nord-ouest.' }),
  s('le-touquet', 'Le Touquet', 'Le Touquet-Paris-Plage', MAN, 50.52, 1.58, 270, 'beach', 1, true, 'mid', 'rising', 'moyenne', { half: 55 }),
  s('wimereux', 'Wimereux', 'Wimereux', MAN, 50.77, 1.6, 270, 'beach', 2, true, 'mid', 'rising', 'moyenne', { half: 50 }),
  s('malo-les-bains', 'Malo-les-Bains', 'Dunkerque', MAN, 51.05, 2.4, 350, 'beach', 2, true, 'mid', 'any', 'basse', { half: 50, notes: 'Mer du Nord : houles de nord, petites tailles.' }),

  // ───────── Bretagne ─────────
  s('la-torche', 'La Torche', 'Plomeur', BRE, 47.83, -4.35, 250, 'beach', 3, false, 'mid', 'rising', 'haute', { half: 60, notes: 'Spot de compétition, baie de Tronoën.' }),
  s('tronoen', 'Tronoën', 'Saint-Jean-Trolimon', BRE, 47.86, -4.36, 250, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 60 }),
  s('la-palue', 'La Palue', 'Crozon', BRE, 48.2, -4.54, 270, 'beach', 3, false, 'mid', 'any', 'haute', { half: 55, notes: 'Plage exposée, courants.' }),
  s('lostmarc-h', "Lostmarc'h", 'Crozon', BRE, 48.22, -4.62, 270, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 55 }),
  s('petit-minou', 'Petit Minou', 'Plouzané', BRE, 48.33, -4.62, 230, 'reef', 4, false, 'mid', 'any', 'basse', { half: 50 }),
  s('blancs-sablons', 'Les Blancs Sablons', 'Le Conquet', BRE, 48.36, -4.78, 270, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('le-dossen', 'Le Dossen', 'Santec', BRE, 48.72, -4.04, 345, 'beach', 3, false, 'mid', 'any', 'moyenne', { window: [285, 45], notes: 'Baie ouverte au nord.' }),
  s('les-rosaires', 'Les Rosaires', 'Plérin', BRE, 48.55, -2.77, 20, 'beach', 2, true, 'mid', 'any', 'basse', { window: [320, 80], notes: 'Baie de Saint-Brieuc, rare houle.' }),
  s('guidel-plages', 'Guidel-Plages', 'Guidel', BRE, 47.76, -3.52, 200, 'beach', 2, true, 'mid', 'any', 'haute', { half: 55 }),
  s('gavres', 'Gâvres', 'Gâvres', BRE, 47.69, -3.35, 200, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 55 }),
  s('erdeven-kerhillio', 'Kerhillio', 'Erdeven', BRE, 47.64, -3.2, 200, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('la-guerite', 'La Guérite', 'Plouharnel', BRE, 47.6, -3.14, 215, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 55 }),
  s('penthievre', 'Penthièvre', 'Saint-Pierre-Quiberon', BRE, 47.54, -3.13, 250, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('port-blanc-quiberon', 'Port Blanc', 'Quiberon', BRE, 47.48, -3.16, 230, 'beach', 3, false, 'mid', 'any', 'basse', { half: 50 }),
  s('sables-d-or', "Sables-d'Or-les-Pins", 'Fréhel', BRE, 48.64, -2.41, 15, 'beach', 2, true, 'mid', 'any', 'basse', { window: [320, 70] }),

  // ───────── Pays de la Loire ─────────
  s('la-sauzaie', 'La Sauzaie', 'Brétignolles-sur-Mer', PDL, 46.62, -1.87, 270, 'beach', 3, false, 'mid', 'rising', 'haute', { half: 55, notes: 'Spot de référence de Vendée, vague de sable puissante.' }),
  s('sauveterre', 'Sauveterre', 'Olonne-sur-Mer', PDL, 46.53, -1.84, 270, 'beach', 2, true, 'mid', 'rising', 'haute', { half: 55 }),
  s('l-aubraie', "L'Aubraie", "Les Sables-d'Olonne", PDL, 46.5, -1.78, 255, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('les-dunes', 'Les Dunes', 'Brétignolles-sur-Mer', PDL, 46.63, -1.86, 270, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('tanchet', 'Tanchet', "Les Sables-d'Olonne", PDL, 46.48, -1.75, 215, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('les-conches', 'Les Conches', 'Longeville-sur-Mer', PDL, 46.4, -1.5, 225, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('grande-plage-st-gilles', 'Grande Plage', 'Saint-Gilles-Croix-de-Vie', PDL, 46.69, -1.93, 255, 'beach', 1, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('bud-bud', 'Bud-Bud', 'Longeville-sur-Mer', PDL, 46.38, -1.52, 215, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('la-terriere', 'La Terrière', 'La Tranche-sur-Mer', PDL, 46.34, -1.44, 200, 'beach', 1, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('grande-plage-sables', 'Grande Plage', "Les Sables-d'Olonne", PDL, 46.49, -1.79, 200, 'beach', 1, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('saint-jean-de-monts', 'Saint-Jean-de-Monts', 'Saint-Jean-de-Monts', PDL, 46.79, -2.06, 265, 'beach', 1, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('notre-dame-de-monts', 'Notre-Dame-de-Monts', 'Notre-Dame-de-Monts', PDL, 46.84, -2.14, 270, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('jard-sur-mer', 'Jard-sur-Mer', 'Jard-sur-Mer', PDL, 46.41, -1.58, 225, 'beach', 2, true, 'mid', 'any', 'basse', { half: 55 }),
  s('noirmoutier-sableaux', 'Les Sableaux', "L'Épine (Noirmoutier)", PDL, 47.0, -2.27, 300, 'beach', 2, true, 'mid', 'any', 'basse', { half: 55 }),
  s('la-baule', 'La Baule', 'La Baule-Escoublac', PDL, 47.28, -2.39, 165, 'beach', 1, true, 'mid', 'any', 'moyenne', { window: [195, 255], notes: 'Baie abritée, houles d\'ouest atténuées.' }),
  s('pornic-la-source', 'La Source', 'Pornic', PDL, 47.1, -2.1, 235, 'beach', 2, true, 'mid', 'any', 'basse', { half: 55 }),

  // ───────── Charente-Maritime ─────────
  s('conche-des-baleines', 'La Conche des Baleines', 'Saint-Clément-des-Baleines', CHA, 46.24, -1.56, 280, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 55, notes: 'Île de Ré, pointe ouest.' }),
  s('la-couarde', 'La Couarde-sur-Mer', 'La Couarde-sur-Mer', CHA, 46.2, -1.43, 260, 'beach', 2, true, 'mid', 'any', 'basse', { half: 55 }),
  s('chassiron', 'Chassiron', "Saint-Denis-d'Oléron", CHA, 46.04, -1.4, 300, 'reef', 3, false, 'mid', 'any', 'basse', { half: 55 }),
  s('le-platin', 'Le Platin', "Saint-Georges-d'Oléron", CHA, 45.97, -1.38, 270, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('gatseau', 'Gatseau', 'Saint-Trojan-les-Bains', CHA, 45.83, -1.24, 260, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 55 }),
  s('la-palmyre', 'Côte Sauvage', 'La Palmyre', CHA, 45.7, -1.19, 270, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 55 }),
  s('ronce-les-bains', 'Ronce-les-Bains (Côte Sauvage)', 'La Tremblade', CHA, 45.79, -1.22, 270, 'beach', 3, false, 'mid', 'any', 'basse', { half: 55 }),
  s('pontaillac', 'Pontaillac', 'Royan', CHA, 45.62, -1.05, 245, 'beach', 1, true, 'mid', 'any', 'basse', { half: 45 }),

  // ───────── Gironde ─────────
  s('lacanau-ocean', 'Lacanau Océan', 'Lacanau', GIR, 45.0, -1.2, 275, 'beach', 3, false, 'mid', 'rising', 'haute', { half: 55, notes: 'Plusieurs bancs de sable, spot de compétition.' }),
  s('carcans-plage', 'Carcans-Plage', 'Carcans', GIR, 45.1, -1.2, 275, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 55 }),
  s('montalivet', 'Montalivet', 'Vendays-Montalivet', GIR, 45.37, -1.16, 275, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('le-porge-ocean', 'Le Porge-Océan', 'Le Porge', GIR, 44.89, -1.22, 275, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 55 }),
  s('soulac-l-amelie', "L'Amélie", 'Soulac-sur-Mer', GIR, 45.49, -1.15, 275, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('cap-ferret', 'Cap Ferret Océan', 'Lège-Cap-Ferret', GIR, 44.64, -1.26, 275, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 55 }),
  s('le-grand-crohot', 'Le Grand Crohot', 'Lège-Cap-Ferret', GIR, 44.78, -1.25, 275, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 55 }),
  s('hourtin-plage', 'Hourtin-Plage', 'Hourtin', GIR, 45.23, -1.17, 275, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('le-gurp', 'Le Gurp', 'Grayan-et-l\'Hôpital', GIR, 45.42, -1.17, 275, 'beach', 2, true, 'mid', 'any', 'basse', { half: 55 }),
  s('pyla-sur-mer', 'Pyla-sur-Mer (océan)', 'La Teste-de-Buch', GIR, 44.58, -1.24, 270, 'beach', 3, false, 'mid', 'any', 'basse', { half: 55 }),

  // ───────── Landes ─────────
  s('la-graviere', 'La Gravière', 'Hossegor', LAN, 43.67, -1.44, 275, 'beach', 4, false, 'mid', 'rising', 'haute', { half: 55, notes: 'Beach break tubulaire, niveau avancé.' }),
  s('les-estagnots', 'Les Estagnots', 'Seignosse', LAN, 43.69, -1.44, 275, 'beach', 3, false, 'mid', 'any', 'haute', { half: 55 }),
  s('les-bourdaines', 'Les Bourdaines', 'Seignosse', LAN, 43.7, -1.44, 275, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 55 }),
  s('les-casernes', 'Les Casernes', 'Hossegor', LAN, 43.66, -1.44, 275, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 55 }),
  s('la-centrale', 'La Centrale', 'Hossegor', LAN, 43.67, -1.44, 275, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 55 }),
  s('santocha', 'Santocha', 'Capbreton', LAN, 43.65, -1.44, 275, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 55 }),
  s('le-prevent', 'Le Prévent', 'Capbreton', LAN, 43.64, -1.44, 275, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('ondres-plage', 'Ondres-Plage', 'Ondres', LAN, 43.57, -1.46, 280, 'beach', 2, true, 'mid', 'any', 'basse', { half: 55 }),
  s('vieux-boucau', 'Vieux-Boucau', 'Vieux-Boucau-les-Bains', LAN, 43.79, -1.4, 275, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('moliets-plage', 'Moliets-Plage', 'Moliets-et-Maa', LAN, 43.85, -1.39, 275, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('lit-et-mixe', 'Lit-et-Mixe', 'Lit-et-Mixe', LAN, 44.03, -1.33, 275, 'beach', 2, true, 'mid', 'any', 'basse', { half: 55 }),
  s('contis-plage', 'Contis-Plage', 'Saint-Julien-en-Born', LAN, 44.09, -1.32, 275, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('mimizan-plage', 'Mimizan-Plage', 'Mimizan', LAN, 44.21, -1.29, 275, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),
  s('biscarrosse-plage', 'Biscarrosse-Plage', 'Biscarrosse', LAN, 44.44, -1.25, 275, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 55 }),

  // ───────── Pays basque ─────────
  s('cote-des-basques', 'Côte des Basques', 'Biarritz', BAS, 43.47, -1.57, 285, 'beach', 2, true, 'mid', 'rising', 'haute', { half: 45, notes: 'Longboard, vague longue, marée basse à mi-marée.' }),
  s('grande-plage-biarritz', 'Grande Plage', 'Biarritz', BAS, 43.484, -1.559, 300, 'beach', 2, true, 'mid', 'any', 'moyenne', { half: 45 }),
  s('la-barre', 'La Barre', 'Anglet', BAS, 43.52, -1.54, 295, 'beach', 3, false, 'mid', 'any', 'haute', { half: 50, notes: 'Entre jetée et épis, bancs de sable.' }),
  s('les-cavaliers', 'Les Cavaliers', 'Anglet', BAS, 43.51, -1.55, 280, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 50 }),
  s('chambre-d-amour', "Chambre d'Amour", 'Anglet', BAS, 43.5, -1.55, 280, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 50 }),
  s('marinella', 'Marinella', 'Anglet', BAS, 43.505, -1.553, 280, 'beach', 3, false, 'mid', 'any', 'moyenne', { half: 50 }),
  s('milady', 'Milady', 'Biarritz', BAS, 43.465, -1.568, 285, 'beach', 2, true, 'mid', 'any', 'basse', { half: 45 }),
  s('parlementia', 'Parlementia', 'Guéthary', BAS, 43.43, -1.61, 305, 'reef', 4, false, 'high', 'any', 'moyenne', { half: 40, notes: 'Vague de gros, nécessite une grosse houle.' }),
  s('avalanche-guethary', 'Les Alcyons', 'Guéthary', BAS, 43.425, -1.61, 305, 'reef', 4, false, 'high', 'any', 'moyenne', { half: 40 }),
  s('erretegia', 'Erretegia', 'Bidart', BAS, 43.44, -1.6, 300, 'reef', 3, false, 'mid', 'any', 'moyenne', { half: 45 }),
  s('bidart-plage', 'Plage centrale de Bidart', 'Bidart', BAS, 43.438, -1.592, 290, 'beach', 3, false, 'mid', 'any', 'basse', { half: 45 }),
  s('lafitenia', 'Lafiténia', 'Saint-Jean-de-Luz', BAS, 43.4, -1.65, 310, 'reef', 3, false, 'mid', 'any', 'basse', { half: 40 }),
  s('hendaye', 'Hendaye', 'Hendaye', BAS, 43.37, -1.78, 330, 'beach', 2, true, 'mid', 'any', 'basse', { half: 40 }),

  // ───────── Méditerranée (marée négligeable) ─────────
  s('almanarre', "L'Almanarre", 'Hyères', MED, 43.04, 6.13, 200, 'beach', 2, true, 'all', 'any', 'moyenne', { window: [130, 250], notes: 'Spot de kite et planche, houle de sud-ouest à sud-est.' }),
  s('lido-sete', 'Plage du Lido', 'Sète', MED, 43.4, 3.65, 150, 'beach', 2, true, 'all', 'any', 'moyenne', { window: [90, 210] }),
  s('la-franqui', 'La Franqui', 'Leucate', MED, 42.93, 3.04, 110, 'beach', 2, true, 'all', 'any', 'moyenne', { window: [60, 180], notes: 'Exposée aux houles d\'est (marinade).' }),
  s('prado-marseille', 'Plage du Prado', 'Marseille', MED, 43.26, 5.37, 230, 'beach', 2, true, 'all', 'any', 'moyenne', { window: [170, 290] }),
  s('carro', 'Carro', 'Martigues', MED, 43.33, 5.03, 210, 'reef', 3, false, 'all', 'any', 'basse', { window: [150, 270] }),
  s('espiguette', "L'Espiguette", 'Le Grau-du-Roi', MED, 43.5, 4.14, 170, 'beach', 2, true, 'all', 'any', 'basse', { window: [100, 230] }),
  s('palavas', 'Palavas-les-Flots', 'Palavas-les-Flots', MED, 43.52, 3.93, 165, 'beach', 2, true, 'all', 'any', 'basse', { window: [100, 225] }),
  s('gruissan', 'Gruissan Plage', 'Gruissan', MED, 43.1, 3.1, 100, 'beach', 2, true, 'all', 'any', 'basse', { window: [50, 170] }),
  s('portiragnes', 'Portiragnes-Plage', 'Portiragnes', MED, 43.28, 3.35, 140, 'beach', 2, true, 'all', 'any', 'basse', { window: [80, 200] }),
  s('saintes-maries', 'Saintes-Maries-de-la-Mer', 'Saintes-Maries-de-la-Mer', MED, 43.45, 4.43, 170, 'beach', 2, true, 'all', 'any', 'basse', { window: [100, 230] }),
]
