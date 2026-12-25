# Offene Feature-Wünsche

Diese Liste enthält geplante Erweiterungen, die noch nicht umgesetzt sind.

## OSM-Daten: nächste Funktionen und Umsetzungskonzept

OpenStreetMap soll das statische Loipennetz und praktische Zugangspunkte liefern. OSM-Daten beschreiben, wo Loipen und Einrichtungen kartiert sind; sie belegen nicht, ob eine Loipe heute gespurt oder geöffnet ist. Aktuelle Präparierungs- und Betriebszustände brauchen weiterhin eine zeitnahe Statusquelle.

### Vorgeschlagene Funktionen

1. **OSM-Herkunft und stabile Referenzen:** Bei jeder übernommenen Linie OSM-Typ und -ID speichern, zum Beispiel `way/123456`, mit direktem OSM-Link und Datenstand. So lassen sich Änderungen, Dubletten und Quellen nachvollziehen.
2. **Loipeneinstiege und Parkplätze:** Kartierte Einstiege, Parkplätze und passende Zugangsinformationen anzeigen. Ein Zugangspunkt kann als Marker vorgeschlagen werden, wenn seine Beziehung zum Gebiet belegt ist; ein OSM-Parkplatz allein verschiebt keinen Gebietsmarker automatisch.
3. **Loipenmerkmale aus OSM:** Verfügbare Angaben zu klassischer Spur, Skating, Schwierigkeit, Beleuchtung und Länge in Popups und Filtern nutzen. Nicht vorhandene Tags bleiben unbekannt.
4. **Abschnittsweise Präparierung:** Präpariert, ausdrücklich nicht präpariert und unbekannt pro Loipenabschnitt darstellen. Unterschiedliche Zustände werden auf getrennten Linienabschnitten gezeigt und mit Quelle und Prüfzeit versehen.
5. **Datenqualität und kontrollierte Aktualisierung:** Fehlende OSM-IDs, Dubletten, unerwartete Geometrieänderungen, fehlende Tags und veraltete Statusdaten sichtbar machen. Neue OSM-Stände werden zunächst als prüfbare Änderungen angeboten und nicht still überschrieben.

### Umsetzungskonzept

#### 1. Identitäten und Datenverantwortung

- Die bestehende `resortId` bleibt die stabile ID eines Langlaufgebiets.
- Die OSM-Quellidentität ist das Paar aus Objekttyp und ID: `osmType` (`node`, `way` oder `relation`) plus `osmId`. Die Kombination ist nötig, weil die Zahlenräume der OSM-Objekttypen getrennt sind. `osmUrl` wird daraus abgeleitet und ist nur eine Komfortangabe, nicht die Identität.
- Jede App-Liniengeometrie bekommt eine unveränderliche, intern vergebene `segmentId`, gespeichert als GeoJSON-`Feature.id`. Sie wird unabhängig von Name, Koordinaten und Resort-Zuordnung gespeichert. Ein geeigneter Namespace ist `trailseg:<UUID>`. Die ID bleibt bei einem Wechsel von präpariert zu nicht präpariert unverändert.
- `segmentId` und OSM-Referenz haben verschiedene Aufgaben: Eine App-Linie kann aus mehreren OSM-Ways zusammengesetzt sein; ein OSM-Way kann bei unterschiedlichen Zuständen in mehrere App-Abschnitte aufgeteilt werden. Dafür speichert jeder Abschnitt eine Liste `osmRefs`, zum Beispiel `[{"type":"way","id":123456}]`.
- OSM-IDs bleiben bei normalen Geometrie- und Tag-Änderungen nachvollziehbar. Wenn OSM Ways teilt oder zusammenführt, wird eine neue Zuordnung als Änderung geprüft. Alte `segmentId`s werden nicht anhand eines Geometrie-Hashes still neu vergeben; bestätigte Nachfolger können mit `supersedes` auf vorherige IDs verweisen.
- Bestehende `osmId`/`osmUrl`-Angaben werden nur dann in `osmRefs` überführt, wenn Typ und ID daraus eindeutig hervorgehen. Datensätze ohne sichere Quellreferenz bleiben als ungeprüft markiert, statt eine OSM-ID zu erraten.

Beispiel für einen Abschnitt in `trails/<resortId>.geojson`:

```json
{
  "type": "Feature",
  "id": "trailseg:2c955a6e-3a77-4f69-8e15-95bfcab6a7c1",
  "geometry": { "type": "LineString", "coordinates": [] },
  "properties": {
    "featureType": "trail",
    "resortId": "wipptal",
    "source": "OpenStreetMap",
    "osmRefs": [{ "type": "way", "id": 123456, "version": 7 }],
    "sourceCheckedAt": "2026-12-25T09:00:00Z",
    "grooming": "classic+skating",
    "difficulty": "intermediate"
  }
}
```

`grooming` bleibt die vorhandene Angabe zur Laufart (klassisch/Skating). Der aktuelle Präparierungszustand kommt in ein getrenntes Statusobjekt, zum Beispiel unter `trail-status/<resortId>.json`:

```json
{
  "segmentId": "trailseg:2c955a6e-3a77-4f69-8e15-95bfcab6a7c1",
  "technique": "classic",
  "groomingStatus": "prepared",
  "sourceTier": 1,
  "sourceUrl": "https://example.org/loipenbericht",
  "observedAt": "2026-12-25T08:30:00Z",
  "validUntil": "2026-12-25T20:00:00Z"
}
```

Pro Kombination aus GeoJSON-`Feature.id` (im Statusobjekt als `segmentId` referenziert) und `technique` (`classic` oder `skating`) gibt es höchstens einen gültigen Statusdatensatz. Dadurch können klassische Spur und Skating auf derselben Geometrie unterschiedliche Zustände haben. Ein Bericht, der ausdrücklich beide Techniken gleich bewertet, kann je Technik einen Datensatz mit denselben Quelldaten liefern. `all` ist nur zulässig, wenn die Quelle den Zustand ausdrücklich für beide Techniken ausweist.

Zulässige Zustände sind `prepared`, `not_prepared` und `unknown`. `not_prepared` darf nur aus einer ausdrücklichen, belastbaren Meldung stammen; fehlende oder abgelaufene Meldungen werden `unknown`. `closed` bleibt ein eigener Betriebszustand und wird nicht aus „nicht präpariert“ abgeleitet.

Bei widersprüchlichen gültigen Meldungen gilt zuerst die für Gebiet und Abschnitt registrierte Quellenpriorität (Tier 1 vor Tier 2); `sourceTier` wird aus dieser Registrierung übernommen und nicht vom importierten Bericht frei gesetzt. Innerhalb derselben Quelle gilt der jüngste Bericht, solange er nicht abgelaufen ist. Widersprechen sich gleichrangige Quellen, wird kein Status nach „letzter Schreibvorgang gewinnt“ ausgewählt: Der betroffene Technikstatus wird `unknown` und der Konflikt erscheint im Prüfbericht. OSM ist keine Quelle für den aktuellen Präparierungszustand.

#### 2. Zustände für einzelne Abschnitte

Wenn ein Loipennetz teilweise präpariert ist, werden die betroffenen Geometrien in dauerhafte Abschnitte zerlegt. Jeder Abschnitt erhält einmalig eine eigene `segmentId`, auch wenn mehrere Abschnitte dieselbe `osmRef` enthalten. Diese Grenzen sollen an stabile OSM-Knoten, bestehende Loipen-Unterabschnitte oder manuell bestätigte Punkte gebunden werden, nicht bei jedem Statuslauf neu entstehen. Ein Statusbericht verweist auf eine oder mehrere `segmentId`s; Statusdaten erzeugen oder löschen keine IDs. Status wird nur den Abschnitten zugeordnet, die der Bericht eindeutig abdeckt; bei unklarer Abdeckung bleibt der Abschnitt `unknown`.

Lässt sich eine Meldung nur auf einen beliebigen Teil einer Linie beziehen, aber nicht verlässlich einer persistenten Abschnittsgeometrie zuordnen, wird keine automatische Teilung vorgenommen. Die Meldung bleibt als ungeklärter Befund für die Datenpflege sichtbar.

Eine Gebietsübersicht darf daraus „teilweise präpariert“ ableiten, wenn gültige Meldungen für verschiedene Abschnitte unterschiedliche Zustände zeigen. Das ist eine abgeleitete Zusammenfassung und überschreibt weder OSM-Geometrien noch den offiziellen Gebietsstatus. Abgelaufene Meldungen fallen wieder auf `unknown` zurück.

#### 3. Lieferbare Ausbauschritte

1. **Schema und Provenienz:** `osmType`, `osmId`, `osmRefs`, `segmentId` und ODbL-Hinweis für neue sowie schrittweise migrierte bestehende OSM-Features vereinheitlichen. Validatoren prüfen eindeutige Segment-IDs, gültige OSM-Referenzen und gültige `resortId`s.
2. **Wiederholbarer OSM-Import:** Den bestehenden Overpass-Ansatz aus `agent/trail-instructions.md` für `piste:type=nordic` als Ausgangspunkt nehmen und passende Langlauf-Relationen gezielt ergänzen. Nicht markierte Wege wie beliebige `highway=path`-Objekte werden nicht allein wegen ihrer Nähe als Loipe importiert. Gleiche Eingabe muss die gleichen Datenänderungen erzeugen; neue, geänderte und entfernte Objekte werden als nachvollziehbarer Diff ausgegeben. OSM-Import darf manuell gepflegte Statusdaten nicht überschreiben.
3. **Merkmale und Zugangspunkte:** Statische OSM-Tags und getrennte Punktobjekte für Einstiege/Parkplätze normalisieren. Popup und Filter zeigen nur vorhandene Werte; Zugangsbeschränkungen werden sichtbar berücksichtigt.
4. **Status je Segment:** Ein separates Statusformat und eine Zuordnung von Statusquellen zu `segmentId`s einführen. Teilzustände werden aufgeteilt; unklare und abgelaufene Zuordnungen bleiben unbekannt.
5. **Qualität und Aktualisierung:** Prüfbericht für fehlende IDs, Dubletten, große Geometrieänderungen, nicht zugeordnete Abschnitte und abgelaufene Statusmeldungen erstellen. OSM-Aktualisierungen werden über einen Review-Diff veröffentlicht.

#### 4. Prüfungen

- Schema- und Integrationstests prüfen, dass Segment-IDs eindeutig und stabil bleiben, OSM-Referenzen valide sind und Importläufe idempotent sind.
- Segmentstatus-Tests prüfen die getrennten Zustände für Klassik und Skating, `prepared`, `not_prepared`, `unknown` und `closed`, Statusablauf sowie Konflikte zwischen Quellen.
- UI-Tests prüfen, dass ein Abschnitt seinen eigenen Zustand samt Quelle und Zeit zeigt, während ein fehlender Status nicht als „nicht präpariert“ erscheint.
- Review-Tests prüfen, dass OSM-Split/Merge oder größere Geometrieänderungen keine Statusdaten still auf neue Segmente übertragen.

## Änderungen bei Favoriten

Eine Übersicht soll seit dem letzten Besuch gemeldete Änderungen an gespeicherten Favoriten zeigen, etwa Öffnungen, Schließungen oder neue Meldungen. Jede Änderung soll Quelle und Prüfzeit enthalten; der Status kommt weiterhin aus dem Status-Scan.

## Gebiete in der Nähe

Die bestehende Live-Standortfunktion soll um eine Entfernungsanzeige und eine Sortierung der Liste nach Nähe ergänzt werden. Die Standortfreigabe bleibt optional und verändert keine Statusmeldung.

## Streckeninformationen und Pistenraupen

OSM-Merkmale und abschnittsweise Präparierungsstände sind im OSM-Konzept oben beschrieben. Verlässliche Streckenlängen können aus bestätigten Liniengeometrien berechnet werden. Echte Pistenraupenpositionen sollen nur ergänzt werden, wenn eine belastbare Quelle aktuelle Standorte veröffentlicht.

## Übersicht zur Datenqualität

Eine interne Übersicht soll fehlende Quellen, überfällige Prüfungen und fehlerhafte Datensätze sichtbar machen. Sie soll bestehende Prüfskripte ergänzen und keine Statuswerte im Frontend ableiten.

## Loipen nach Präparierungsstand einfärben

Die Karte soll gültige, abschnittsweise Präparierungsangaben aus dem OSM-Konzept oben darstellen. Präpariert, ausdrücklich nicht präpariert und unbekannt müssen visuell und in der Legende unterscheidbar sein; eine fehlende oder abgelaufene Meldung darf nicht als „nicht präpariert“ erscheinen.

## Mehrsprachige Oberfläche

Die Website soll neben Deutsch auch Englisch, Italienisch und Französisch anbieten. Die gewählte Sprache soll für Navigation, Filter, Meldungen und Hinweise einheitlich gelten.

## Strava-Verbindung

Eine optionale Strava-Verbindung könnte eigene Langlaufaktivitäten oder ausgewählte Strecken auf der Karte sichtbar machen. Vor einer Umsetzung sind Umfang, benötigte Kontoberechtigungen und Datenschutzverhalten festzulegen.

## Karten-Overlays

Umschaltbare Kartenebenen könnten Wetterinformationen, Niederschlag und Heatmaps ergänzen. Für jede Ebene sollen Datenquelle und Aktualisierungsstand sichtbar sein; die Bedienung soll auch auf Smartphones übersichtlich bleiben.

## GPX-Export

Loipenverläufe sollen als GPX-Datei heruntergeladen und auf GPS-Geräten oder in Navigations-Apps genutzt werden können. Der Export soll nur die im GeoJSON vorhandenen Strecken enthalten und deren Quellenhinweise beibehalten.

## Höhenprofile

Für eine Loipe sollen Höhenprofil, Gesamthöhenmeter und höchster Punkt angezeigt werden. Dafür sind verlässliche Höhenwerte entlang des Streckenverlaufs erforderlich.

## Filter für Loipenmerkmale

Innerhalb eines Gebiets soll sich nach klassischer Spur, Skating, Schwierigkeit und verfügbaren Streckenlängen filtern lassen. Filteroptionen sollen nur für Merkmale erscheinen, die für die jeweiligen Loipen tatsächlich hinterlegt sind.

## Beleuchtungszeiten

Bei Nachtloipen sollen neben der Kennzeichnung auch die Beleuchtungstage und -zeiten angezeigt werden, sofern sie offiziell veröffentlicht sind. Die Angabe soll mit Quelle und Aktualisierungsstand versehen sein.

## Anreise und Ausstattung

Ein Gebietsprofil soll praktische Informationen zu Parkplätzen und Gebühren, ÖPNV, Toiletten, Umkleiden, Verleih und Loipentickets bündeln. Die Angaben sollen auf verlässliche Quellen verweisen und bei Änderungen überprüfbar bleiben.

## Fehler bei einer Meldung melden

Besucher sollen eine möglicherweise falsche oder veraltete Meldung mit Hinweis und Quelllink an die Datenpflege senden können. Eine Meldung ändert den angezeigten Status erst nach Prüfung der Quelle.
