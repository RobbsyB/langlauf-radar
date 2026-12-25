# OSM Loipen: Marker-Abgleich

> Dieser Bericht zeigt den Stand vor der Markeranpassung. Belegte OSM-Parkplätze und eindeutige Loipenpunkte wurden danach als Marker gesetzt. Die neuen Koordinaten und offenen Fälle stehen in [marker-alignment-audit.md](marker-alignment-audit.md).

Die Marker sind `Point`-Features in `regions/*.geojson`; Trail-Geometrien liegen in `trails/<id>.geojson`. Für jeden Marker wurde der kürzeste Abstand zu einem Liniensegment seiner gleichnamigen Trail-Datei berechnet. Die Tabelle zeigt Prüf-Kandidaten mit mehr als 1 km Abstand. Resort-Pins können ein größeres Gebiet repräsentieren, daher ist der Abstand allein kein Beweis für einen falschen Marker.

## Prüf-Kandidaten (> 1 km)

| Resort-ID | Name | Abstand |
| --- | --- | ---: |
| rosswald | Langlaufgebiet Rosswald | 6,39 km |
| fahrenberg | Skilanglaufzentrum Fahrenberg-Mitterberg | 6,33 km |
| sattel-hochstuckli | Langlaufgebiet Sattel-Hochstuckli | 6,25 km |
| ratschings-jaufental | Langlaufgebiet Ratschings Jaufental | 6,07 km |
| areches-beaufort | Arêches-Beaufort | 6,05 km |
| zermatt | Langlaufgebiet Zermatt | 5,85 km |
| saint-francois-longchamp | Saint-François-Longchamp | 5,77 km |
| arena-paruzzi-tarvisio | Arena Paruzzi Tarvisio | 5,01 km |
| loipe-gadmen | Loipe Gadmen | 4,95 km |
| jaun-dorf | Langlaufgebiet Jaun – Dorf | 4,74 km |
| le-devoluy | Le Dévoluy | 4,54 km |
| caux | Langlaufgebiet Caux | 4,30 km |
| pilatus | Langlaufgebiet Pilatus | 4,25 km |
| ibergeregg | Langlaufgebiet Ibergeregg | 4,19 km |
| saint-maurice-sur-moselle | Saint-Maurice-sur-Moselle | 4,15 km |
| goesmes-walberngruen | Loipengebiet Gösmes-Walberngrün | 4,00 km |
| wipptal | Langlaufregion Wipptal | 3,94 km |
| kiental | Langlaufgebiet Kiental | 3,90 km |
| altenmarkt-zauchensee | Langlaufgebiet Altenmarkt-Zauchensee | 3,70 km |
| cari | Langlaufgebiet Carì | 3,54 km |
| aschauerweiher | Langlaufzentrum Aschauerweiher | 3,39 km |
| lles-de-cerdanya | Lles de Cerdanya | 3,13 km |
| les-paccots | Langlaufgebiet Les Paccots | 2,89 km |
| schangnau-bumbach | Langlaufgebiet Schangnau Bumbach | 2,71 km |
| neuhaus-ahle-hochsolling | Ahle-Loipe 6 Neuhaus | 2,69 km |
| altenau_dammhaus | Langlaufzentrum Altenau-Dammhaus | 2,35 km |
| goldingen-atmaennig | Langlaufgebiet Goldingen Atzmännig | 2,29 km |
| nesselwang_pfronten | Langlaufgebiet Nesselwang-Pfronten | 2,27 km |
| villars-sur-ollon | Langlaufgebiet Villars-sur-Ollon | 2,08 km |
| peisey-vallandry | Peisey-Vallandry | 2,08 km |
| laax | Langlaufgebiet Laax | 1,88 km |
| buttes-la-robella | Langlaufgebiet Buttes La Robella | 1,86 km |
| heimenschwand | Langlaufgebiet Heimenschwand | 1,77 km |
| heubergloipen | Heubergloipen | 1,76 km |
| mauterndorf | Langlaufgebiet Mauterndorf | 1,68 km |
| valberg | Valberg | 1,62 km |
| rigi | Langlaufgebiet Rigi | 1,58 km |
| hohenzollern | Loipengebiet Bayerisch Eisenstein (Hohenzollern Skistadion) | 1,47 km |
| hasliberg | Langlaufgebiet Hasliberg | 1,35 km |
| les-7-laux | Les 7 Laux | 1,28 km |
| bernau_schwarzwald | Loipenzentrum Bernau im Schwarzwald | 1,25 km |
| ventron | Ventron | 1,23 km |
| lac-blanc | Le Lac Blanc | 1,20 km |
| arosa | Langlaufgebiet Arosa | 1,17 km |
| greolieres-les-neiges | Gréolières-les-Neiges | 1,17 km |
| braunwald | Langlaufgebiet Braunwald | 1,15 km |
| st-cergue | Langlaufgebiet St-Cergue | 1,08 km |
| saas-fee | Langlaufgebiet Saas-Fee | 1,07 km |

## Datenabdeckung nach OSM-Abfrage

- 258 Marker und 258 gleichnamige Trail-Dateien.
- 219 Dateien enthalten Linien; 39 Dateien sind leere FeatureCollections.
- Die 72 zuvor fehlenden Dateien wurden über die öffentliche Overpass-API geprüft. 51 enthalten zusammen 1.298 eindeutig zugeordnete OSM-Wege; bei 21 gab es keine eindeutig zum Gebiet zuordenbaren Wege.
- Leere Dateien: `naturland-la-rabassa`, `isola-2000`, `orcieres-merlette`, `passo-rolle-san-martino`, `reisenbach`, `murtalloipe-zederhaus`, `mettmach`, `lappersdorf`, `hemau`, `parsberg`, `riedenburg`, `neumarkt`, `schoensee`, `guils-fontanera`, `viros-vallferrera`, `tavascan`, `llanos-del-hospital`, `puerto-de-la-ragua`, `adelboden`, `airolo`, `amden`, `bosco-gurin`, `champery`, `charmey`, `goeriach`, `grindelwald`, `kuessnacht-am-rigi`, `langis`, `lessach`, `meiringen`, `moleson-sur-gruyeres`, `nendaz`, `reigoldswil-wasserfallen`, `sankt-margarethen-im-lungau`, `sankt-michael-im-lungau`, `schwarzsee`, `tamsweg`, `thomatal`, `unternberg`.
- Von den 219 Markern mit Linien liegen 48 mehr als 1 km und 30 mehr als 2 km von ihrer nächsten Linie entfernt.
- `trails/trails-index.json` enthält genau die 219 Dateien mit Linien.

Die Linien aus den 72 neuen Abfragen wurden nur übernommen, wenn der Resort-Marker die nächstgelegene der 258 Resort-Positionen und höchstens 7 km entfernt war. OSM-Wege ohne eindeutige Gebietszuteilung wurden ausgelassen.
