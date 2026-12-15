# Langlauf-Radar

Das Langlauf-Radar bündelt Informationen zu Langlaufgebieten in einer interaktiven Karte und Liste. Diese Roadmap sammelt mögliche nächste Ausbauschritte.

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

### 7. Seitenaufrufe zählen (umgesetzt)
[GoatCounter](https://www.goatcounter.com/) zählt die Aufrufe der Startseite. Ein Testaufruf wurde im GoatCounter-Dashboard bestätigt.

### 8. Loipen nach Präparierungsstand einfärben
Die Karte zeigt anhand der gemeldeten Präparierungsdaten, welche Loipen frisch präpariert wurden oder für welche keine Angaben vorliegen. Eine Legende erklärt die Farben.

### 9. Logo und Favicon (umgesetzt)
Das Website-Logo erscheint im Header, und ein rundes Favicon zeigt das Motiv im Browser-Tab. Das Farbtheme greift das Dunkelblau und Türkis des Logos auf.

## Bekannte Bugs

### Favoritensterne in der mobilen Liste ausrichten
In der mobilen Liste sind die Favoritensterne von Eintrag zu Eintrag horizontal versetzt. Wahrscheinlich beanspruchen die Wetterinfos je nach Inhalt unterschiedlich viel Platz. Die Sterne sollen auch bei unterschiedlich breiten oder fehlenden Wetterinfos in einer festen Spalte senkrecht untereinander stehen.
