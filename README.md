# Langlauf-Radar

Das Langlauf-Radar bündelt Informationen zu Langlaufgebieten in einer interaktiven Karte und Liste. Diese Roadmap sammelt geplante und umgesetzte Ausbauschritte.

## Geplante Features

### 1. Änderungen bei Favoriten
Eine Übersicht zeigt, was sich bei gespeicherten Favoriten seit dem letzten Besuch geändert hat, zum Beispiel eine Öffnung, Schließung oder neue Meldung. Jede Änderung enthält Quelle und Prüfzeit; der Status wird vom Status-Scan geliefert und vom Frontend nicht neu interpretiert.

### 2. Gebiete in der Nähe
Nach optionaler Standortfreigabe kann die Liste Gebiete nach Entfernung sortieren und eine Navigation zum Einstiegspunkt anbieten. Die Standortfunktion verändert weder den gemeldeten Status noch die Quellenangaben.

### 3. Zusätzliche Trail-Daten und Pistenraupen
Die Karte zeigt bereits Loipenverläufe und hebt als Nachtloipen markierte Strecken hervor; verfügbare Angaben zu Klassik oder Skating erscheinen im Strecken-Popup. Noch ausstehend sind verlässliche Streckenlängen, aktuelle Präparierungsstände und echte Pistenraupenpositionen. Die App kann optional `groomers.json` einlesen, benötigt für Live-Positionen aber eine geeignete Datenquelle.

### 4. Übersicht zur Datenqualität
Eine interne Übersicht macht fehlende Quellen, lange zurückliegende Prüfungen und fehlerhafte Datensätze sichtbar. Sie unterstützt die Pflege der Daten, ohne im Frontend selbst einen Loipenstatus abzuleiten.

### 5. Loipen nach Präparierungsstand einfärben
Die Karte zeigt anhand der gemeldeten Präparierungsdaten, welche Loipen frisch präpariert wurden oder für welche keine Angaben vorliegen. Eine Legende erklärt die Farben.

### 6. Mehrsprachige Oberfläche
Die Oberfläche soll neben Deutsch auch auf Englisch, Italienisch und Französisch verfügbar sein. Die gewünschte Sprache lässt sich auf der Website auswählen.

## Umgesetzte Features

### Geteilte Ansicht mit Filterparametern (umgesetzt)
Der Teilen-Button erstellt einen Link mit Suche, Region, Status, Datenstand und Loipen- oder Webcamfilter sowie Kartenausschnitt und gegebenenfalls ausgewähltem Gebiet oder Rennen. Favoriten bleiben persönliche Einstellungen im jeweiligen Browser und werden nicht in den Link aufgenommen.

### Spendenbutton (umgesetzt)
Der Unterstützen-Button im Seitenkopf führt zu Langlauf-Radars Ko-fi-Seite. Betrag und verfügbare Zahlungsart wählt die unterstützende Person dort aus.

### GeoJSON-Loipenverläufe und Nachtloipen (umgesetzt)
Die Karte zeigt Loipenlinien aus den GeoJSON-Daten; als Nachtloipen markierte Strecken werden gestrichelt hervorgehoben. Im Strecken-Popup stehen der Name, verfügbare Angaben zum Laufstil und die Quelle.

### Veranstaltungskalender mit Monatsauswahl (umgesetzt)
Eine laufend aktualisierte Übersicht zeigt die Termine des ausgewählten Saisonmonats im Langlauf und verwandten Wintersportarten. Die Karte springt beim Monatswechsel nicht auf einen anderen Ausschnitt. Auf dem Handy bleiben Popups kompakt; die ausführliche Liste der Renntage wird dort ausgeblendet.

- **Langlauf:** Langlauf-Weltcup, Ski Classics und Tour de Ski
- **Nordische Kombination und Biathlon:** Weltcup der Nordischen Kombination, Biathlon-Weltcup und IBU Cup
- **Regionale Langlaufserien:** FESA Alpen Cup, Scandinavian Cup und Norges Cup
- **Volks- und Mastersläufe:** Worldloppet, Euroloppet und Masters World Cups
- **Großereignisse:** Nordische Ski-WM (FIS Nordic World Ski Championships) und bei Austragung Olympische Winterspiele mit den Terminen der relevanten Disziplinen; in der Saison 2026/27 finden keine Winterspiele statt.

Die Veranstaltungen stehen in `events.json`. `seasonStartDate` und `seasonEndDate` begrenzen die verfügbaren Monate; `startDate` und `endDate` bilden den lokalen Veranstaltungstag beziehungsweise Zeitraum ab; `timeZone` bezeichnet die Ortszeitzone. `raceDays` enthält die Renntage mit optionalen Startzeiten und Programmpunkten. Die Datensammlung für 2026/27 ist manuell aus offiziellen Serienkalendern übernommen. Bei Einträgen ohne veröffentlichtes Tagesprogramm wird der Renntag angezeigt, aber keine Disziplin oder Uhrzeit ergänzt. Quellen, Rechercheumfang und offene Punkte sind in [docs/event-calendar-scan-2026-27.md](docs/event-calendar-scan-2026-27.md) festgehalten. Kalendertermine können sich ändern und müssen vor einer produktiven Veröffentlichung regelmäßig mit den Quellen abgeglichen werden.
