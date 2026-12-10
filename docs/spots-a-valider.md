# Spots à valider

Généré par `scripts/gen-seed.ts` — 97 spots, **tous `verified = false`**.
Données rédigées de mémoire (connaissances générales), sans import depuis une base tierce : coordonnées à ~1 km près, orientations et marées à confirmer sur le terrain.
Colonnes : orientation = direction (°) vers laquelle la plage fait face ; confiance = ma confiance dans les valeurs (haute / moyenne / basse).

Pour valider un spot : `UPDATE spots SET verified = 1 WHERE id = '…'` (le seed n'écrase jamais ce champ).

## Manche – Normandie (11)

| id             | Spot           | Commune                | Lat, lon     | Orientation | Fenêtre de houle | Marée idéale      | Difficulté               | Confiance |
| -------------- | -------------- | ---------------------- | ------------ | ----------- | ---------------- | ----------------- | ------------------------ | --------- |
| siouville      | Siouville      | Siouville-Hague        | 49.56, -1.85 | 270°        | 220°–320°        | mi-marée montante | 2 – modéré (débutant OK) | moyenne   |
| sciotot        | Sciotot        | Les Pieux              | 49.49, -1.86 | 270°        | 220°–320°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| vauville       | Vauville       | Vauville               | 49.62, -1.84 | 275°        | 225°–325°        | mi-marée          | 2 – modéré               | moyenne   |
| surtainville   | Surtainville   | Surtainville           | 49.4, -1.82  | 270°        | 220°–320°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| etretat        | Étretat        | Étretat                | 49.71, 0.2   | 300°        | 260°–340°        | haute             | 3 – difficile            | basse     |
| quiberville    | Quiberville    | Quiberville-sur-Mer    | 49.9, 0.95   | 345°        | 290°–40°         | mi-marée          | 2 – modéré (débutant OK) | basse     |
| le-havre       | Plage du Havre | Le Havre               | 49.49, 0.09  | 250°        | 210°–290°        | mi-marée          | 2 – modéré (débutant OK) | basse     |
| hardelot       | Hardelot       | Neufchâtel-Hardelot    | 50.63, 1.57  | 275°        | 220°–330°        | mi-marée montante | 2 – modéré (débutant OK) | moyenne   |
| le-touquet     | Le Touquet     | Le Touquet-Paris-Plage | 50.52, 1.58  | 270°        | 215°–325°        | mi-marée montante | 1 – facile (débutant OK) | moyenne   |
| wimereux       | Wimereux       | Wimereux               | 50.77, 1.6   | 270°        | 220°–320°        | mi-marée montante | 2 – modéré (débutant OK) | moyenne   |
| malo-les-bains | Malo-les-Bains | Dunkerque              | 51.05, 2.4   | 350°        | 300°–40°         | mi-marée          | 2 – modéré (débutant OK) | basse     |

## Bretagne (15)

| id                  | Spot                 | Commune               | Lat, lon     | Orientation | Fenêtre de houle | Marée idéale      | Difficulté               | Confiance |
| ------------------- | -------------------- | --------------------- | ------------ | ----------- | ---------------- | ----------------- | ------------------------ | --------- |
| la-torche           | La Torche            | Plomeur               | 47.83, -4.35 | 250°        | 190°–310°        | mi-marée montante | 3 – difficile            | haute     |
| tronoen             | Tronoën              | Saint-Jean-Trolimon   | 47.86, -4.36 | 250°        | 190°–310°        | mi-marée          | 3 – difficile            | moyenne   |
| la-palue            | La Palue             | Crozon                | 48.2, -4.54  | 270°        | 215°–325°        | mi-marée          | 3 – difficile            | haute     |
| lostmarc-h          | Lostmarc'h           | Crozon                | 48.22, -4.62 | 270°        | 215°–325°        | mi-marée          | 3 – difficile            | moyenne   |
| petit-minou         | Petit Minou          | Plouzané              | 48.33, -4.62 | 230°        | 180°–280°        | mi-marée          | 4 – expert               | basse     |
| blancs-sablons      | Les Blancs Sablons   | Le Conquet            | 48.36, -4.78 | 270°        | 215°–325°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| le-dossen           | Le Dossen            | Santec                | 48.72, -4.04 | 345°        | 285°–45°         | mi-marée          | 3 – difficile            | moyenne   |
| les-rosaires        | Les Rosaires         | Plérin                | 48.55, -2.77 | 20°         | 320°–80°         | mi-marée          | 2 – modéré (débutant OK) | basse     |
| guidel-plages       | Guidel-Plages        | Guidel                | 47.76, -3.52 | 200°        | 145°–255°        | mi-marée          | 2 – modéré (débutant OK) | haute     |
| gavres              | Gâvres               | Gâvres                | 47.69, -3.35 | 200°        | 145°–255°        | mi-marée          | 3 – difficile            | moyenne   |
| erdeven-kerhillio   | Kerhillio            | Erdeven               | 47.64, -3.2  | 200°        | 145°–255°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| la-guerite          | La Guérite           | Plouharnel            | 47.6, -3.14  | 215°        | 160°–270°        | mi-marée          | 3 – difficile            | moyenne   |
| penthievre          | Penthièvre           | Saint-Pierre-Quiberon | 47.54, -3.13 | 250°        | 195°–305°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| port-blanc-quiberon | Port Blanc           | Quiberon              | 47.48, -3.16 | 230°        | 180°–280°        | mi-marée          | 3 – difficile            | basse     |
| sables-d-or         | Sables-d'Or-les-Pins | Fréhel                | 48.64, -2.41 | 15°         | 320°–70°         | mi-marée          | 2 – modéré (débutant OK) | basse     |

## Pays de la Loire (16)

| id                     | Spot                | Commune                   | Lat, lon     | Orientation | Fenêtre de houle | Marée idéale      | Difficulté               | Confiance |
| ---------------------- | ------------------- | ------------------------- | ------------ | ----------- | ---------------- | ----------------- | ------------------------ | --------- |
| la-sauzaie             | La Sauzaie          | Brétignolles-sur-Mer      | 46.62, -1.87 | 270°        | 215°–325°        | mi-marée montante | 3 – difficile            | haute     |
| sauveterre             | Sauveterre          | Olonne-sur-Mer            | 46.53, -1.84 | 270°        | 215°–325°        | mi-marée montante | 2 – modéré (débutant OK) | haute     |
| l-aubraie              | L'Aubraie           | Les Sables-d'Olonne       | 46.5, -1.78  | 255°        | 200°–310°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| les-dunes              | Les Dunes           | Brétignolles-sur-Mer      | 46.63, -1.86 | 270°        | 215°–325°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| tanchet                | Tanchet             | Les Sables-d'Olonne       | 46.48, -1.75 | 215°        | 160°–270°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| les-conches            | Les Conches         | Longeville-sur-Mer        | 46.4, -1.5   | 225°        | 170°–280°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| grande-plage-st-gilles | Grande Plage        | Saint-Gilles-Croix-de-Vie | 46.69, -1.93 | 255°        | 200°–310°        | mi-marée          | 1 – facile (débutant OK) | moyenne   |
| bud-bud                | Bud-Bud             | Longeville-sur-Mer        | 46.38, -1.52 | 215°        | 160°–270°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| la-terriere            | La Terrière         | La Tranche-sur-Mer        | 46.34, -1.44 | 200°        | 145°–255°        | mi-marée          | 1 – facile (débutant OK) | moyenne   |
| grande-plage-sables    | Grande Plage        | Les Sables-d'Olonne       | 46.49, -1.79 | 200°        | 145°–255°        | mi-marée          | 1 – facile (débutant OK) | moyenne   |
| saint-jean-de-monts    | Saint-Jean-de-Monts | Saint-Jean-de-Monts       | 46.79, -2.06 | 265°        | 210°–320°        | mi-marée          | 1 – facile (débutant OK) | moyenne   |
| notre-dame-de-monts    | Notre-Dame-de-Monts | Notre-Dame-de-Monts       | 46.84, -2.14 | 270°        | 215°–325°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| jard-sur-mer           | Jard-sur-Mer        | Jard-sur-Mer              | 46.41, -1.58 | 225°        | 170°–280°        | mi-marée          | 2 – modéré (débutant OK) | basse     |
| noirmoutier-sableaux   | Les Sableaux        | L'Épine (Noirmoutier)     | 47, -2.27    | 300°        | 245°–355°        | mi-marée          | 2 – modéré (débutant OK) | basse     |
| la-baule               | La Baule            | La Baule-Escoublac        | 47.28, -2.39 | 165°        | 195°–255°        | mi-marée          | 1 – facile (débutant OK) | moyenne   |
| pornic-la-source       | La Source           | Pornic                    | 47.1, -2.1   | 235°        | 180°–290°        | mi-marée          | 2 – modéré (débutant OK) | basse     |

## Charente-Maritime (8)

| id                  | Spot                           | Commune                    | Lat, lon     | Orientation | Fenêtre de houle | Marée idéale | Difficulté               | Confiance |
| ------------------- | ------------------------------ | -------------------------- | ------------ | ----------- | ---------------- | ------------ | ------------------------ | --------- |
| conche-des-baleines | La Conche des Baleines         | Saint-Clément-des-Baleines | 46.24, -1.56 | 280°        | 225°–335°        | mi-marée     | 3 – difficile            | moyenne   |
| la-couarde          | La Couarde-sur-Mer             | La Couarde-sur-Mer         | 46.2, -1.43  | 260°        | 205°–315°        | mi-marée     | 2 – modéré (débutant OK) | basse     |
| chassiron           | Chassiron                      | Saint-Denis-d'Oléron       | 46.04, -1.4  | 300°        | 245°–355°        | mi-marée     | 3 – difficile            | basse     |
| le-platin           | Le Platin                      | Saint-Georges-d'Oléron     | 45.97, -1.38 | 270°        | 215°–325°        | mi-marée     | 2 – modéré (débutant OK) | moyenne   |
| gatseau             | Gatseau                        | Saint-Trojan-les-Bains     | 45.83, -1.24 | 260°        | 205°–315°        | mi-marée     | 3 – difficile            | moyenne   |
| la-palmyre          | Côte Sauvage                   | La Palmyre                 | 45.7, -1.19  | 270°        | 215°–325°        | mi-marée     | 3 – difficile            | moyenne   |
| ronce-les-bains     | Ronce-les-Bains (Côte Sauvage) | La Tremblade               | 45.79, -1.22 | 270°        | 215°–325°        | mi-marée     | 3 – difficile            | basse     |
| pontaillac          | Pontaillac                     | Royan                      | 45.62, -1.05 | 245°        | 200°–290°        | mi-marée     | 1 – facile (débutant OK) | basse     |

## Gironde (10)

| id              | Spot                 | Commune             | Lat, lon     | Orientation | Fenêtre de houle | Marée idéale      | Difficulté               | Confiance |
| --------------- | -------------------- | ------------------- | ------------ | ----------- | ---------------- | ----------------- | ------------------------ | --------- |
| lacanau-ocean   | Lacanau Océan        | Lacanau             | 45, -1.2     | 275°        | 220°–330°        | mi-marée montante | 3 – difficile            | haute     |
| carcans-plage   | Carcans-Plage        | Carcans             | 45.1, -1.2   | 275°        | 220°–330°        | mi-marée          | 3 – difficile            | moyenne   |
| montalivet      | Montalivet           | Vendays-Montalivet  | 45.37, -1.16 | 275°        | 220°–330°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| le-porge-ocean  | Le Porge-Océan       | Le Porge            | 44.89, -1.22 | 275°        | 220°–330°        | mi-marée          | 3 – difficile            | moyenne   |
| soulac-l-amelie | L'Amélie             | Soulac-sur-Mer      | 45.49, -1.15 | 275°        | 220°–330°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| cap-ferret      | Cap Ferret Océan     | Lège-Cap-Ferret     | 44.64, -1.26 | 275°        | 220°–330°        | mi-marée          | 3 – difficile            | moyenne   |
| le-grand-crohot | Le Grand Crohot      | Lège-Cap-Ferret     | 44.78, -1.25 | 275°        | 220°–330°        | mi-marée          | 3 – difficile            | moyenne   |
| hourtin-plage   | Hourtin-Plage        | Hourtin             | 45.23, -1.17 | 275°        | 220°–330°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| le-gurp         | Le Gurp              | Grayan-et-l'Hôpital | 45.42, -1.17 | 275°        | 220°–330°        | mi-marée          | 2 – modéré (débutant OK) | basse     |
| pyla-sur-mer    | Pyla-sur-Mer (océan) | La Teste-de-Buch    | 44.58, -1.24 | 270°        | 215°–325°        | mi-marée          | 3 – difficile            | basse     |

## Landes (14)

| id                | Spot              | Commune                | Lat, lon     | Orientation | Fenêtre de houle | Marée idéale      | Difficulté               | Confiance |
| ----------------- | ----------------- | ---------------------- | ------------ | ----------- | ---------------- | ----------------- | ------------------------ | --------- |
| la-graviere       | La Gravière       | Hossegor               | 43.67, -1.44 | 275°        | 220°–330°        | mi-marée montante | 4 – expert               | haute     |
| les-estagnots     | Les Estagnots     | Seignosse              | 43.69, -1.44 | 275°        | 220°–330°        | mi-marée          | 3 – difficile            | haute     |
| les-bourdaines    | Les Bourdaines    | Seignosse              | 43.7, -1.44  | 275°        | 220°–330°        | mi-marée          | 3 – difficile            | moyenne   |
| les-casernes      | Les Casernes      | Hossegor               | 43.66, -1.44 | 275°        | 220°–330°        | mi-marée          | 3 – difficile            | moyenne   |
| la-centrale       | La Centrale       | Hossegor               | 43.67, -1.44 | 275°        | 220°–330°        | mi-marée          | 3 – difficile            | moyenne   |
| santocha          | Santocha          | Capbreton              | 43.65, -1.44 | 275°        | 220°–330°        | mi-marée          | 3 – difficile            | moyenne   |
| le-prevent        | Le Prévent        | Capbreton              | 43.64, -1.44 | 275°        | 220°–330°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| ondres-plage      | Ondres-Plage      | Ondres                 | 43.57, -1.46 | 280°        | 225°–335°        | mi-marée          | 2 – modéré (débutant OK) | basse     |
| vieux-boucau      | Vieux-Boucau      | Vieux-Boucau-les-Bains | 43.79, -1.4  | 275°        | 220°–330°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| moliets-plage     | Moliets-Plage     | Moliets-et-Maa         | 43.85, -1.39 | 275°        | 220°–330°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| lit-et-mixe       | Lit-et-Mixe       | Lit-et-Mixe            | 44.03, -1.33 | 275°        | 220°–330°        | mi-marée          | 2 – modéré (débutant OK) | basse     |
| contis-plage      | Contis-Plage      | Saint-Julien-en-Born   | 44.09, -1.32 | 275°        | 220°–330°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| mimizan-plage     | Mimizan-Plage     | Mimizan                | 44.21, -1.29 | 275°        | 220°–330°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| biscarrosse-plage | Biscarrosse-Plage | Biscarrosse            | 44.44, -1.25 | 275°        | 220°–330°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |

## Pays basque (13)

| id                    | Spot                     | Commune           | Lat, lon       | Orientation | Fenêtre de houle | Marée idéale      | Difficulté               | Confiance |
| --------------------- | ------------------------ | ----------------- | -------------- | ----------- | ---------------- | ----------------- | ------------------------ | --------- |
| cote-des-basques      | Côte des Basques         | Biarritz          | 43.47, -1.57   | 285°        | 240°–330°        | mi-marée montante | 2 – modéré (débutant OK) | haute     |
| grande-plage-biarritz | Grande Plage             | Biarritz          | 43.484, -1.559 | 300°        | 255°–345°        | mi-marée          | 2 – modéré (débutant OK) | moyenne   |
| la-barre              | La Barre                 | Anglet            | 43.52, -1.54   | 295°        | 245°–345°        | mi-marée          | 3 – difficile            | haute     |
| les-cavaliers         | Les Cavaliers            | Anglet            | 43.51, -1.55   | 280°        | 230°–330°        | mi-marée          | 3 – difficile            | moyenne   |
| chambre-d-amour       | Chambre d'Amour          | Anglet            | 43.5, -1.55    | 280°        | 230°–330°        | mi-marée          | 3 – difficile            | moyenne   |
| marinella             | Marinella                | Anglet            | 43.505, -1.553 | 280°        | 230°–330°        | mi-marée          | 3 – difficile            | moyenne   |
| milady                | Milady                   | Biarritz          | 43.465, -1.568 | 285°        | 240°–330°        | mi-marée          | 2 – modéré (débutant OK) | basse     |
| parlementia           | Parlementia              | Guéthary          | 43.43, -1.61   | 305°        | 265°–345°        | haute             | 4 – expert               | moyenne   |
| avalanche-guethary    | Les Alcyons              | Guéthary          | 43.425, -1.61  | 305°        | 265°–345°        | haute             | 4 – expert               | moyenne   |
| erretegia             | Erretegia                | Bidart            | 43.44, -1.6    | 300°        | 255°–345°        | mi-marée          | 3 – difficile            | moyenne   |
| bidart-plage          | Plage centrale de Bidart | Bidart            | 43.438, -1.592 | 290°        | 245°–335°        | mi-marée          | 3 – difficile            | basse     |
| lafitenia             | Lafiténia                | Saint-Jean-de-Luz | 43.4, -1.65    | 310°        | 270°–350°        | mi-marée          | 3 – difficile            | basse     |
| hendaye               | Hendaye                  | Hendaye           | 43.37, -1.78   | 330°        | 290°–10°         | mi-marée          | 2 – modéré (débutant OK) | basse     |

## Méditerranée (10)

| id              | Spot                     | Commune                  | Lat, lon    | Orientation | Fenêtre de houle | Marée idéale | Difficulté               | Confiance |
| --------------- | ------------------------ | ------------------------ | ----------- | ----------- | ---------------- | ------------ | ------------------------ | --------- |
| almanarre       | L'Almanarre              | Hyères                   | 43.04, 6.13 | 200°        | 130°–250°        | négligeable  | 2 – modéré (débutant OK) | moyenne   |
| lido-sete       | Plage du Lido            | Sète                     | 43.4, 3.65  | 150°        | 90°–210°         | négligeable  | 2 – modéré (débutant OK) | moyenne   |
| la-franqui      | La Franqui               | Leucate                  | 42.93, 3.04 | 110°        | 60°–180°         | négligeable  | 2 – modéré (débutant OK) | moyenne   |
| prado-marseille | Plage du Prado           | Marseille                | 43.26, 5.37 | 230°        | 170°–290°        | négligeable  | 2 – modéré (débutant OK) | moyenne   |
| carro           | Carro                    | Martigues                | 43.33, 5.03 | 210°        | 150°–270°        | négligeable  | 3 – difficile            | basse     |
| espiguette      | L'Espiguette             | Le Grau-du-Roi           | 43.5, 4.14  | 170°        | 100°–230°        | négligeable  | 2 – modéré (débutant OK) | basse     |
| palavas         | Palavas-les-Flots        | Palavas-les-Flots        | 43.52, 3.93 | 165°        | 100°–225°        | négligeable  | 2 – modéré (débutant OK) | basse     |
| gruissan        | Gruissan Plage           | Gruissan                 | 43.1, 3.1   | 100°        | 50°–170°         | négligeable  | 2 – modéré (débutant OK) | basse     |
| portiragnes     | Portiragnes-Plage        | Portiragnes              | 43.28, 3.35 | 140°        | 80°–200°         | négligeable  | 2 – modéré (débutant OK) | basse     |
| saintes-maries  | Saintes-Maries-de-la-Mer | Saintes-Maries-de-la-Mer | 43.45, 4.43 | 170°        | 100°–230°        | négligeable  | 2 – modéré (débutant OK) | basse     |
