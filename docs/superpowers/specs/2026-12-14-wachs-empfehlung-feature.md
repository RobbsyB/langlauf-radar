# Konzept: Wachs-Empfehlung

## Ziel

Langläufer:innen sollen pro Loipengebiet eine kurze, nachvollziehbare Orientierung zur Wachswahl erhalten. Die Empfehlung ist eine Entscheidungshilfe auf Basis der verfügbaren Wetter- und Loipeninformationen, keine Garantie für optimale Bedingungen.

## Vorhandene Datengrundlage

- `data.json` enthält Gebietsstatus, Freitextdetails, Aktualisierungszeitpunkt, Prüfzeitpunkt und Quelle. In Details stehen gelegentlich Schneehöhe, gespurt/klassisch/skating, Neuschnee oder lokale Einschränkungen. Format und Umfang sind uneinheitlich.
- Die Wetterabfrage in `index.html` nutzt Open-Meteo pro Gebiet mit Tagesminimum/-maximum, Wettercode und Niederschlag für vier Tage. Die Gebietskoordinaten werden bereits für diese Abfrage verwendet.
- Es gibt derzeit keine durchgehend strukturierten Angaben dazu, ob eine Loipe aus Kunst- oder Naturschnee besteht, sowie zur Schneeart, Feuchtigkeit oder Schneetemperatur. Angaben in den Freitextdetails sind lückenhaft.
- Die bestehende Wetterabfrage liefert Tageswerte für heute und die kommenden Tage, aber keine stündliche Temperaturhistorie für die Nacht und den Vortag. Lufttemperatur ist nur ein Näherungswert und darf nicht als gemessene Schneetemperatur ausgegeben werden.

## Nutzerfluss

1. In der Gebietskarte bzw. Detailansicht erscheint ein Abschnitt „Wachs-Empfehlung für heute“.
2. Der Abschnitt zeigt eine Reihe von Herstellerlogos bzw. Hersteller-Icons (z. B. TOKO, Swix, Holmenkol, ZIPPS, HWK, RODE, Rex, SkiGo, Maplus, Vauhti).
3. Beim Hover über ein Hersteller-Icon erscheint ein kurzer Vorschlag mit passenden Produkten dieses Herstellers. Die Empfehlung nennt Gleitwachs und – wenn der Hersteller es führt und die Bedingungen passen – Hartwachs oder Klister als Steigwachs. Es gibt keine Rückfrage zu Fell- oder Schuppenski.
4. Die Empfehlung nennt Temperaturbereich, Schneeart, verwendete Daten und deren Aktualität. Bei unzureichender Datenlage zeigt sie eine Unsicherheit statt einer konkreten Wachswahl.

## Empfehlungslogik

### Eingaben

- Gebiet, Koordinaten und Loipenstatus aus dem bestehenden Datensatz.
- Schneetemperatur während der typischen Nutzungszeit, wenn messbar. Andernfalls wird sie vorsichtig aus Lufttemperatur, Verlauf der vergangenen Nacht, Bewölkung/Sonneneinstrahlung und Wetter geschätzt und ausdrücklich als Schätzung markiert.
- Zu jedem Herstellerbereich gehört die Referenzart der Temperaturangabe (Schnee- oder Lufttemperatur); Bereiche verschiedener Hersteller werden nicht ohne Umrechnung/Validierung als deckungsgleich behandelt.
- Temperaturverlauf der vergangenen Nacht einschließlich Minimum und Dauer unter bzw. nahe 0 °C.
- Wetter des Vortags und der vergangenen Nacht: Lufttemperatur, Niederschlag, Wettercode, Bewölkung/Sonneneinstrahlung und Luftfeuchte; dazu letzter Schneefall/Neuschnee.
- Schneegrundlage pro Loipe: Kunstschnee, Naturschnee oder Mischung. Dazu Schneehöhe und Schneecharakter: neu und scharfkantig, alt/rundkörnig, trocken, feucht, nass, vereist oder transformiert.
- Aktuelles Datum am Gebiet sowie Aktualität der Wetter- und Gebietsangaben.

### Gleitwachs

- Die tatsächliche Schneetemperatur und Schneebeschaffenheit sind die entscheidenden Signale. Temperaturbereiche werden primär in Grad Celsius dargestellt; Farben oder Produktnamen sind nur herstellerabhängige Beispiele.
- Kunst-/Naturschnee, Neuschnee, Alter bzw. Rundung der Körner, Feuchtigkeit, Vereisung und die Veränderung über Nacht/Vortag beeinflussen die Empfehlung. Schneeoberfläche und Lufttemperatur dürfen nicht gleichgesetzt werden.
- Wenn nur Lufttemperatur vorliegt, kann die Schneeoberfläche im Schatten oder nach klarer Nacht mehrere Grad kälter sein; bei direkter Frühjahrssonne kann sie deutlich wärmer werden. Solche Wetterhinweise erlauben nur eine Schätzung, keine sichere Umrechnung.
- Breite Temperaturspannen oder ein Tag mit starkem Temperaturwechsel ergeben eine Übergangsempfehlung oder zwei plausible Optionen statt scheinbarer Genauigkeit.
- Vortäglicher Regen, Neuschnee, hohe Luftfeuchtigkeit/Nebel sowie warme oder kalte Nächte sind Hinweise auf mögliche Veränderung der Schneeoberfläche. Hohe Luftfeuchtigkeit kann ein Bremsverhalten begünstigen; sie ist ein Zusatzsignal und ersetzt keine Schneeprüfung.
- Bei Mischschnee oder unbekannter Schneegrundlage wird die Unsicherheit sichtbar ausgewiesen und die Temperaturangabe entsprechend vorsichtig formuliert.

### Steigwachs: Hartwachs oder Klister

- Steigwachs gilt nur für klassische Ski ohne Fell oder Schuppe. Die Empfehlung wird ohne Auswahlfrage als eigene Zeile angezeigt.
- Neuschnee mit scharfkantigen Kristallen und Schneetemperatur unter etwa −2 °C spricht grundsätzlich für Hartwachs. Als grobe, herstellerabhängige Orientierung: Violett um −2 °C, Blau ab etwa −4 °C und Grün unter etwa −10 °C; maßgeblich sind immer die Temperaturangaben auf dem konkreten Produkt.
- Im Bereich von etwa −1 °C bis +1 °C ist die Schneeart besonders wichtig: trockener Neuschnee kann ein weiches Violett-Spezial- oder rotes Hartwachs erfordern; sobald der Schnee feucht wird, steigt das Risiko von Stollenbildung und Hartwachs kann ungeeignet sein.
- Nasser Schnee, Eis und grobkörniger Altschnee sprechen für Klister. Weicher Klister (beispielsweise rot/gelb) passt eher zu nassem Sulz; bei vereister Spur kann harter Klister (beispielsweise blau/violett) auch bei Minusgraden nötig sein.
- Bei widersprüchlicher oder unbekannter Schneebeschaffenheit wird keine sichere Steigwachswahl behauptet. Klister darf nicht pauschal nur anhand einer Lufttemperatur um 0 °C empfohlen werden.

### Datenqualität und Enthaltung

- Kein Vorschlag, wenn die Wetterabfrage fehlschlägt oder der relevante Skitag außerhalb der Vorhersage liegt.
- Bei veraltetem oder geschlossenem Gebietshinweis keine gebietsspezifische Schneeempfehlung; falls Wetter verfügbar ist, kann eine klar als wetterbasiert markierte Gleitwachs-Orientierung gezeigt werden.
- Freitext darf im MVP Hinweise wie „Neuschnee“ oder „nass“ nur über eine eng begrenzte, überprüfbare Erkennung liefern. Nicht erkannte oder widersprüchliche Texte fließen nicht in die Wachskategorie ein.
- Die UI zeigt „Datenlage: gut / eingeschränkt“ mit kurzer Erklärung (z. B. „Wettervorhersage vorhanden; Schneeart nicht gemeldet“).

## Darstellung

Die Hersteller-Icons stehen als kompakte horizontale Leiste oder in einem schmalen Raster. Ein Icon zeigt das Herstellerlogo bzw. die vom Hersteller erkennbare Bildmarke und einen zugänglichen Herstellernamen. Der Hover-Hinweis erscheint nahe am Icon und bleibt geöffnet, solange der Mauszeiger über Icon oder Hinweis steht. Tastaturfokus zeigt denselben Inhalt; auf Touchgeräten öffnet Antippen den Hinweis. Ein zweites Antippen bzw. Fokuswechsel schließt ihn.

Beispiel für einen Hersteller-Hinweis:

> **Wachs-Empfehlung · heute**  
> **Swix**  
> Gleitwachs: PS6 Blue (Herstellerbereich −6 bis −12 °C).  
> Steigwachs: V30 Blue Hartwachs (−10 bis −2 °C); Klister nicht empfohlen.  
> Grundlage: Schneetemperatur geschätzt bei −9 bis −6 °C, frischer Naturschnee. Schneetemperatur nicht gemessen.  
> *Orientierung, keine Garantie. Herstellerbereiche unterscheiden sich.*

Die Texte sollen knapp sein. Wenn ein Hersteller für eine Wachskategorie kein aktuelles passendes Produkt führt, zeigt der Hinweis „Keine passende Produktlinie gefunden“ für diese Kategorie und empfiehlt keine Fremdmarke. Eine Detailansicht kann Wetterwerte, Berichtquelle, Prüfzeit und angewandte Produktsignale aufklappen. Die Empfehlung darf den gemeldeten Loipenstatus nicht verändern.

## MVP-Vorschlag

1. Open-Meteo-Abfrage um stündliche Lufttemperatur, Niederschlag, Luftfeuchte und Bewölkung für heute, die vergangene Nacht und den Vortag erweitern; den bestehenden Tagesforecast weiterverwenden. Bei der Abfrage die lokale Zeitzone des Gebiets beachten.
2. Der Skitag ist immer heute; für die erste Version kann die Tageszeit ein einfacher Standard (z. B. vormittags) sein.
3. Hersteller-Icons mit den verifizierten Produktlinien verknüpfen; je Hersteller Temperaturbereiche, Referenztemperatur (Luft/Schnee), Schneearten und Wachskategorie hinterlegen.
4. Beim Hover, Tastaturfokus oder Antippen einen kurzen produktbezogenen Vorschlag für Gleitwachs und Steigwachs anzeigen. Bei fehlender Produktlinie oder ungeeigneten Bedingungen dies pro Kategorie explizit sagen.
5. Quellen, Zeitstempel, Datenlage und Enthaltungsfälle transparent darstellen.
6. Strukturierte Angaben zu Kunst-/Naturschnee, Schneetemperatur, Schneecharakter und Neuschnee in den Statusdaten ergänzen; damit die Steigwachs- und Gleitwachslogik präzisieren.

## Voraussetzungen vor einer konkreten Wachskategorie

- Temperaturintervalle für Hartwachs, Klister und Gleitwachs mit einer fachkundigen Langlauf-Wachsexpertin bzw. einem Experten validieren. Farbcodes nicht als universelle Kategorien behandeln.
- Entscheiden, ob das Feature allgemeine Wachsklassen nennt oder später Hersteller-/Produktdaten unterstützt.
- Festlegen, wie Kunst-/Naturschnee, gemessene/geschätzte Schneetemperatur, „frisch“, „alt/rundkörnig“, „vereist“ und „nass“ als strukturierte, nachvollziehbare Statuswerte erfasst werden.
- Für die stündliche Vorhersage Open-Meteo-Attribution und Datenlizenz in der UI bzw. Projektdokumentation prüfen.

## Abgleich aktueller Herstellerlinien

Öffentliche Produktseiten und Kataloge geprüft am 14.12.2026. Die Beispiele zeigen, dass Produktnamen, Bereiche und sogar die zugrunde gelegte Temperaturart variieren. Die App sollte deshalb Temperaturbereiche und Schneeeignung je Produkt erfassen, statt Farben verschiedener Marken gleichzusetzen. Der Abgleich ist eine Produktlinienübersicht, keine vollständige SKU-Datenbank.

| Marke | Aktuell sichtbare Langlauf-Linien und Beispiele | Konsequenz für die Empfehlungslogik |
|---|---|---|
| TOKO | Nordic GripWax: Yellow 0 bis −2 °C, Red −2 bis −10 °C, Blue −7 bis −30 °C, X-Cold −12 bis −30 °C. Nordic Klister: Yellow 0 bis −2 °C, Red −1 bis −8 °C, Blue −7 bis −30 °C, plus Base Klister. Der Wax Tuning Guide 2026/27 ist verlinkt. | Getrennte Gripwax- und Klister-Sortimente mit überlappenden Temperaturbereichen und Schneebedingungen. |
| Swix | Kickwax V- und VP-Linien; Beispiele V20 Green −15 bis −8 °C, V30 Blue −10 bis −2 °C, V45 Violet Special −3 bis 0 °C, V60 Red/Silver 0 bis +3 °C. Klister KX/KN/K-Linien von kaltem Eis-Klister bis warmem Nassschnee-Klister; z. B. KX30 Blue −12 bis 0 °C, KX75 Red Extra Wet +2 bis +15 °C. Separates Gleitwachs-Sortiment. | Temperaturspannen überlappen; die Herstellerseite sagt ausdrücklich, dass bei Kickwax Schneetemperatur und bei Klister Schneeart plus Schneetemperatur zählen. |
| Holmenkol | Nordic Racing Grip: Green −6 bis −20 °C, Blue Extra −2 bis −6 °C, Blue Spezial −1 bis −6 °C, Violet Spezial 0 bis −2 °C, Red +2 bis −1 °C, Yellow +4 bis −1 °C. Klister u. a. Universal +4 bis −4 °C, Violet +2 bis −4 °C, Blue Base −3 bis −20 °C und Gold +10 bis −2 °C. | Die Produktseite filtert die Bereiche nach **Lufttemperatur** und zusätzlich nach Schneeart (u. a. Kunstschnee, feucht, grobkörnig, vereist). Referenzart muss pro Marke/Produkt gespeichert werden. |
| ZIPPS | Offizieller Shop zeigt Gleitwachse für Langlauf in Flüssig- und Heißwachsform, fluorfreie und fluorierte Produktgruppen sowie temperatur-/anwendungsbezogene Wachsübersichten. In der geprüften Übersicht war keine eigene Klister-/Steigwachslinie eindeutig ausgewiesen. | Als Gleitwachs-Datenquelle berücksichtigen; Steigwachs/Klister nur ergänzen, wenn ein konkreter aktueller Herstellerartikel bestätigt ist. |
| HWK Skiwax | Offizieller Tiroler Shop führt Skiwachs, Fellwachs und Werkzeuge für Langlauf. Die öffentliche Produktübersicht, die geprüft werden konnte, machte keine vollständige eigene Klister-/Hartwachs-Reihe mit konsistenten Temperaturbereichen sichtbar; der Shop führt auch Fremdmarken. | Anbieter- und Herstellerprodukte im Katalog trennen; keine Fremdmarkenartikel als HWK-Produkt trainieren. |
| RODE | Breite klassische Steigwachs-Auswahl mit Sticks/Hartwachsen und vielen Klistern. Produktbeschreibungen unterscheiden frischen, untransformierten, alten, nassen, feinen/grobkörnigen und eisigen Schnee. Beispiele: Klister Universal für nassen Schnee um 0 °C, Silver/Silver Extra für sehr nassen bzw. schmutzigen Schnee, Blue Special für kalten Schnee. | Schneezustand ist Teil des Produktprofils; einzelne Klister reichen in Minusgrade und lassen sich nicht allein mit einer 0-Grad-Regel auswählen. |
| Rex | Original-, Racing-Service- und PowerGrip-Gripwaxe sowie mehrere feste und flüssige Klister. Beispiele: Original Blue −2 bis −8 °C, Violet Special 0 bis −2 °C, Red +1 bis −1 °C; PowerGrip Violet +3 bis −5 °C für eisige/harte/grobe Spuren, Blue −4 bis −10 °C, Green −10 bis −20 °C. | Die Produktfamilien unterscheiden Schnee-/Spurtyp; PowerGrip überbrückt laut Hersteller klassische Dosenwachs- und Klisterbedingungen. |
| SkiGo | Aktuelle offizielle Wettkampf-Wachstipps enthalten saisonnahe Empfehlungen nach Disziplin, Temperatur, Schneeart und Feuchte. Beispiele nennen Xc Blue Klister als Basis, Violet/Red Klister-Mischung, Zero-Deckschicht sowie bei Kunstschnee andere Kombinationen. | SkiGo veröffentlicht praxisbezogene Bedingungen und Schichtaufbauten; diese nicht auf einen einzelnen Temperaturbereich reduzieren. |
| Maplus | Aktuelle Herstellerseiten heben Gleitwachs-/Präparationsfamilien wie Xcelerate, GM, BP10 und Racing Base hervor. In den geprüften öffentlichen Produktseiten wurde keine klassische Gripwax-/Klisterlinie bestätigt. | Im MVP nur als Gleitwachsquelle führen, bis Steigwachs-Produkte in einem aktuellen Herstellerkatalog nachgewiesen sind. |
| Vauhti | Offizielle Kategorien zeigen Gleitwachs- und Gripwax-/Klisterfamilien; aktuelle KLAEBO SPEED-Serie umfasst Speed Grip Base, Blue, Pink und Universal sowie Speed Klister Base, Pink und Universal. | Produktfamilien sind getrennt nach Gripwax und Klister; für belastbare Temperaturwerte müssen die jeweiligen Einzelproduktdaten geladen werden. |

### Herstellerquellen

- [TOKO Nordic Classic Produktübersicht](https://www.toko.ch/wachs-tools/sportarten/produkte-wax-tuning/?tx_product_productlist%5Bfilter%5D%5Bsport%5D=2) und [Wax Tuning Guide 2026/27](https://www.toko.ch/fileadmin/Dateiliste/WaxTuningGuide_2026_27_DE-EN.pdf)
- [Swix Kick Wax](https://swixsport.com/eu/category/ski-wax/kick-wax), [Klister](https://swixsport.com/eu/category/ski-wax/klister) und [Glide Wax](https://swixsport.com/eu/category/ski-wax/glide-wax)
- [Holmenkol Klister/Grip Wax](https://www.holmenkol.com/en/Products/SNOW/Klister-Grip-Wax/)
- [ZIPPS Wachsübersicht](https://www.skiwachs.com/en/zipps/overview-waxes)
- [HWK Skiwax](https://www.skiwax.tirol/en/)
- [RODE Kick Wax](https://rodewax.com/en/products/kick-wax-grip-ski-sciolina-tenuta-klister-stick-fondo-classico-nordico-tecnica-qualita-velocita-durata-resistente-prestazione-risultati-top)
- [Rex Gripwachs](https://www.rex.fi/product-cat/pito) und [PowerGrip](https://www.rex.fi/product-cat/pito/powergrip-purkkivoiteet)
- [SkiGo Fästvallning](https://www.skigo.se/vallatips/fastvallning/) und [aktuelle Wachstipps](https://www.skigo.se/dagens-vallatips/)
- [Maplus Produkte](https://www.maplus.it/en/pages/prodotti)
- [Vauhti KLAEBO Gripwax/Klister](https://vauhti.fi/tuote-osasto/suksivoiteet/pitovoiteet/pitovoiteet-klaebo_collection/)

## Abnahmekriterien

- Pro Gebiet werden Gleitwachs und die passende Steigwachsart für den aktuellen Tag aus Schneetemperatur, Schneebeschaffenheit und Wetterhistorie abgeleitet.
- „Heute“ und die Wetterdaten richten sich nach dem lokalen Datum am Gebiet; falls keine Ortszeitzone verfügbar ist, wird die verwendete Zeitzone konsistent angezeigt.
- Die Empfehlung zeigt Datenquelle und Aktualität und kennzeichnet fehlende Schneeinformationen.
- Jedes Hersteller-Icon öffnet per Hover und Tastaturfokus denselben passenden Produktvorschlag; auf Touchgeräten ist er per Antippen erreichbar.
- Der Vorschlag verwendet nur Produkte des angezeigten Herstellers und nennt Kategorie, Produkt/Produktlinie, Temperaturreferenz sowie relevante Schneeart.
- Gibt es beim ausgewählten Hersteller keine passende Produktlinie für Gleit- oder Steigwachs, wird dies im Hinweis klar angezeigt und nicht durch eine andere Marke ersetzt.
- Schneetemperatur und Schneeart sind vorrangig; Lufttemperatur bleibt eine erkennbare Schätzung. Kunst-/Naturschnee, Nachtverlauf und Vortagswetter fließen ein, wenn verfügbar; fehlende Werte werden als Unsicherheit kenntlich gemacht.
- Bei fehlenden, veralteten oder widersprüchlichen Angaben wird die Ausgabe eingeschränkt oder unterlassen.
- Gleitwachs und Steigwachs werden immer getrennt dargestellt; Steigwachs empfiehlt abhängig von Bedingungen Hartwachs, Klister oder weist eine unzureichende Datenlage aus.
- Eine Empfehlung ändert weder Verfügbarkeit noch Status eines Gebiets.
- Die UI behauptet keine exakte oder garantierte Wachswahl.
