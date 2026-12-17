# Langlauf-Radar

Das Langlauf-Radar bündelt Informationen zu Langlaufgebieten in einer interaktiven Karte und Liste. Diese Roadmap sammelt geplante und umgesetzte Ausbauschritte.

## Geplante Features

### 1. Änderungen bei Favoriten
Eine Übersicht zeigt, was sich bei gespeicherten Favoriten seit dem letzten Besuch geändert hat, zum Beispiel eine Öffnung, Schließung oder neue Meldung. Jede Änderung enthält Quelle und Prüfzeit; der Status wird vom Status-Scan geliefert und vom Frontend nicht neu interpretiert.

### 2. Teilbare Filteransicht
Ein Link kann ausgewählte Filter wie Suche, Region, Status und Loipenverlauf enthalten. Favoriten bleiben persönliche Einstellungen im jeweiligen Browser und werden nicht in den Link aufgenommen.

### 3. Gebiete in der Nähe
Nach optionaler Standortfreigabe kann die Liste Gebiete nach Entfernung sortieren und eine Navigation zum Einstiegspunkt anbieten. Die Standortfunktion verändert weder den gemeldeten Status noch die Quellenangaben.

### 4. Mehr Loipen-Details
Loipenverläufe können um Streckenlänge, Nachtloipen und Präparierungsinformationen ergänzt werden, sobald diese Daten verlässlich verfügbar sind. Pistenraupen-Positionen sind eine mögliche spätere Erweiterung, sofern es dafür geeignete Live-Datenquellen gibt.

### 5. Übersicht zur Datenqualität
Eine interne Übersicht macht fehlende Quellen, lange zurückliegende Prüfungen und fehlerhafte Datensätze sichtbar. Sie unterstützt die Pflege der Daten, ohne im Frontend selbst einen Loipenstatus abzuleiten.

### 6. Spendenbutton
Ein Spendenbutton gibt Besucherinnen und Besuchern die Möglichkeit, den Betrieb und die Weiterentwicklung von Langlauf-Radar freiwillig zu unterstützen.

### 7. Loipen nach Präparierungsstand einfärben
Die Karte zeigt anhand der gemeldeten Präparierungsdaten, welche Loipen frisch präpariert wurden oder für welche keine Angaben vorliegen. Eine Legende erklärt die Farben.

### 8. Mehrsprachige Oberfläche
Die Oberfläche soll neben Deutsch auch auf Englisch, Italienisch und Französisch verfügbar sein. Die gewünschte Sprache lässt sich auf der Website auswählen.

## Umgesetzte Features

### Veranstaltungskalender mit Monatsauswahl (umgesetzt)
Eine laufend aktualisierte Übersicht zeigt die Termine des ausgewählten Saisonmonats im Langlauf und verwandten Wintersportarten. Die Karte springt beim Monatswechsel nicht auf einen anderen Ausschnitt. Auf dem Handy bleiben Popups kompakt; die ausführliche Liste der Renntage wird dort ausgeblendet.

- **Langlauf:** Langlauf-Weltcup, Ski Classics und Tour de Ski
- **Nordische Kombination und Biathlon:** Weltcup der Nordischen Kombination, Biathlon-Weltcup und IBU Cup
- **Regionale Langlaufserien:** FESA Alpen Cup, Scandinavian Cup und Norges Cup
- **Volks- und Mastersläufe:** Worldloppet, Euroloppet und Masters World Cups
- **Großereignisse:** Nordische Ski-WM (FIS Nordic World Ski Championships) und bei Austragung Olympische Winterspiele mit den Terminen der relevanten Disziplinen; in der Saison 2026/27 finden keine Winterspiele statt.

Die Veranstaltungen stehen in `events.json`. `seasonStartDate` und `seasonEndDate` begrenzen die verfügbaren Monate; `startDate` und `endDate` bilden den lokalen Veranstaltungstag beziehungsweise Zeitraum ab; `timeZone` bezeichnet die Ortszeitzone. `raceDays` enthält die Renntage mit optionalen Startzeiten und Programmpunkten. Die Datensammlung für 2026/27 ist manuell aus offiziellen Serienkalendern übernommen. Bei Einträgen ohne veröffentlichtes Tagesprogramm wird der Renntag angezeigt, aber keine Disziplin oder Uhrzeit ergänzt. Quellen, Rechercheumfang und offene Punkte sind in [docs/event-calendar-scan-2026-27.md](docs/event-calendar-scan-2026-27.md) festgehalten. Kalendertermine können sich ändern und müssen vor einer produktiven Veröffentlichung regelmäßig mit den Quellen abgeglichen werden.
