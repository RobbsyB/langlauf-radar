# Veranstaltungskalender 2026/27: Quellen und Abdeckung

Recherche-Stichtag: 17. Dezember 2026. Die Karte enthält die Saisontermine in `../events.json`, sortiert nach lokalem Veranstaltungsdatum. Die Monatsauswahl deckt Juli 2026 bis April 2027 ab. Schon vergangene Saisontermine bleiben enthalten, damit die Datei die ganze Saison abbildet.

## Offizielle Kalender

| Serie | Quelle | Abdeckung und Hinweise |
| --- | --- | --- |
| Langlauf-Weltcup, Tour de Ski und Weltcup Nordische Kombination | [FIS Kalender](https://www.fis-ski.com/DB/cross-country/calendar-results.html?eventselection=&place=&sectorcode=CC&seasoncode=2027&categorycode=WC&disciplinecode=&gendercode=&racedate=&racecodex=&seasonmonth=X-2027&saveselection=-1&seasonselection=); [NK Kalender](https://www.fis-ski.com/DB/nordic-combined/calendar-results.html?seasoncode=2027) | Saisonkalender 2026/27, Veranstaltungsorte und Zeiträume. Tour-de-Ski-Orte sind als Tour-de-Ski-Einträge dargestellt und nicht nochmals als separate Weltcup-Marker angelegt. Wo Tagesprogramme in der FIS-Quelle noch fehlten, sind die einzelnen Renntage ohne erfundene Disziplinen hinterlegt. FIS-Termine können geändert werden. Nutzungsrechte der FIS-Daten für eine automatisierte Weiterverwendung sind vor Live-Betrieb zu klären. |
| Ski Classics | [Events](https://skiclassics.com/events/) | Offizielle Pro-Tour- und Challenger-Übersicht für die Saison; die Liste umfasst auch die schon vergangenen Sommer- und Herbstveranstaltungen. Mehrere Rennen am selben Ort/Tag können in einer Kartenveranstaltung zusammengefasst sein. Nutzungsbedingungen und Abrufstabilität sind zu klären. |
| Biathlon-Weltcup und Biathlon IBU Cup | [IBU Kalender](https://www.biathlonworld.com/calendar) | Saison 2026/27 mit getrennten Wettkampfleveln. Wo der offizielle Kalender Einzeldisziplinen und lokale Startzeiten lieferte, sind sie in `raceDays` erfasst. Der IBU-Kalender wird dynamisch befüllt; für laufenden Datenabruf wären API-Zugang, erlaubte Nutzung und Änderungen am Datenformat zu prüfen. |
| FESA Alpen Cup | [FESA Events](https://www.fesa.ski/en/events) | Verfügbare Langlauf-, Biathlon- und Nordische-Kombination-Termine im mitteleuropäischen Cup. Nicht alle Disziplin-Tagesprogramme waren zum Stichtag veröffentlicht. Die FESA-Terminübersicht ist nach Saison und Disziplin zu kontrollieren; Wiederverwendung automatisierter Datenbedingungen prüfen. |
| Scandinavian Cup | [FIS Langlaufkalender](https://www.fis-ski.com/DB/cross-country/calendar-results.html?seasoncode=2027) | Die drei geplanten Stationen sind enthalten. Tagesprogramme und Klassifikationen können später ergänzt werden. |
| Norges Cup | [Norges Skiforbund: Langrenn](https://www.skiforbundet.no/langrenn/) | Enthält die in den recherchierten Verbandsankündigungen verifizierten Rennen, unter anderem Lygna und zusammengefasste Termine mit anderen Serien. Der Verbandskalender ist dynamisch; weitere lokale Cup-Termine müssen vor Veröffentlichung saisonweise gegengeprüft werden. |
| Worldloppet | [Ski-Marathon-Kalender](https://worldloppet.com/ski-marathon-calendar/) | Saisonkalender mit internationalen Volksläufen. Veranstaltungen, die zugleich Ski-Classics- oder andere Serienrennen sind, teilen sich einen Kartenmarker und erhalten mehrere Serien-IDs. |
| Euroloppet | [CC Ski Archiv](https://www.euroloppet.com/en/event_listing_type/cc-ski-en/) | Archivabgleich am 17. Dezember 2026. Die verlinkten Veranstaltungsseiten bestätigen die Termine und Orte der neun unten aufgeführten Ergänzungen. Das Archiv belegt Zeiträume; nicht veröffentlichte Tagesprogramme bleiben leer. |
| Masters World Cups | [World Masters Cross-Country Skiing](https://world-masters-xc-skiing.com/) | Tromsø, 26. Februar bis 4. März 2027, aus der offiziellen Veranstaltungsankündigung. Tagesprogramm bei Bedarf nach Veröffentlichung ergänzen. |
| Nordische Ski-WM | [Falun 2027](https://falun2027.com/) | Falun, 24. Februar bis 7. März 2027. Die Veranstaltung erscheint als ein Marker für den WM-Zeitraum. Einzelne Disziplintermine können später ergänzt werden. |
| Olympische Winterspiele | — | 2026/27 findet keine Ausgabe der Winterspiele statt; daher gibt es in dieser Saison keinen Terminmarker. |

## Euroloppet-Abgleich

Die folgenden Termine und Orte sind im offiziellen [CC Ski Archiv](https://www.euroloppet.com/en/event_listing_type/cc-ski-en/) und den jeweils verlinkten Veranstaltungsseiten belegt. Kartenpunkte sind als Ort oder Veranstaltungsort gekennzeichnet; die Kartenposition ist kein Startpunkt der Loipe.

| Veranstaltung | Termin 2027 | Ort | Offizielle Veranstaltungsseite | Kartenpunkt |
| --- | --- | --- | --- | --- |
| Dachsteinlauf | 15.–17. Januar | Ramsau am Dachstein, Österreich | [Euroloppet](https://www.euroloppet.com/en/event/dachsteinlauf-2026-en/) | [OpenStreetMap](https://www.openstreetmap.org/?mlat=47.4217532&mlon=13.6531171#map=12/47.4217532/13.6531171) |
| Šumavský skimaraton | 16.–17. Januar | Kvilda, Tschechien | [Euroloppet](https://www.euroloppet.com/en/event/sumavsky-skimarathon-1/) | [OpenStreetMap](https://www.openstreetmap.org/?mlat=49.0192277&mlon=13.5792699#map=12/49.0192277/13.5792699) |
| Planica Ski Marathon | 31. Januar | Nordic Centre Planica, Slowenien | [Euroloppet](https://www.euroloppet.com/en/event/planicaskimarathon_en/) | [OpenStreetMap](https://www.openstreetmap.org/?mlat=46.4770755&mlon=13.7249258#map=15/46.4770755/13.7249258) |
| Biela Stopa | 6.–7. Februar | Kremnica, Slowakei | [Euroloppet](https://www.euroloppet.com/en/event/biela-stopa-1/) | [OpenStreetMap](https://www.openstreetmap.org/?mlat=48.7042133&mlon=18.9174851#map=12/48.7042133/18.9174851) |
| Int. Gommerlauf | 27.–28. Februar | Nordic Center Goms, Schweiz | [Euroloppet](https://www.euroloppet.com/en/event/int-gommerlauf-1/) | [OpenStreetMap](https://www.openstreetmap.org/?mlat=46.5065607&mlon=8.3049713#map=14/46.5065607/8.3049713) |
| Vuokatti Hiihto | 6. März | Vuokatti, Finnland | [Euroloppet](https://www.euroloppet.com/en/event/vuokatti-hiihto-1/) | [OpenStreetMap](https://www.openstreetmap.org/?mlat=64.1474856&mlon=28.2739163#map=12/64.1474856/28.2739163) |
| Int. Ganghoferlauf Leutasch | 6.–7. März | Leutasch-Weidach, Österreich | [Euroloppet](https://www.euroloppet.com/en/event/int-ganghoferlauf-1/) | [OpenStreetMap](https://www.openstreetmap.org/?mlat=47.3762339&mlon=11.1702494#map=14/47.3762339/11.1702494) |
| Jyväskylä Ski Marathon | 13. März | Jyväskylä, Finnland | [Euroloppet](https://www.euroloppet.com/en/event/jyvaeskylae-ski-marathon-1/) | [OpenStreetMap](https://www.openstreetmap.org/?mlat=62.241672&mlon=25.7495806#map=11/62.241672/25.7495806) |
| Ylläs-Levi Hiihto | 2.–3. April | Ylläs–Levi, Finnland | [Euroloppet](https://www.euroloppet.com/en/event/yllaes-levi-hiihto-fin/) | [OpenStreetMap](https://www.openstreetmap.org/?mlat=67.7502205&mlon=24.59293#map=12/67.7502205/24.59293) |

Bei mehrtägigen Wochenenden beschreibt `events[].seriesIds` die Serienzugehörigkeit des Wochenendes; `raceDays[].races[].seriesIds` ordnet Serien einzelnen Rennen zu. Beim Subaru Skadi Loppet ist das Wochenende am 23.–24. Januar als Euroloppet-Veranstaltung erfasst. Ski Classics ist nur dem Klassikrennen am Sonntag, 24. Januar, zugeordnet. Das offizielle [Skadi-Programm](https://www.skadi-loppet.de/de/Programm) führt am Samstag Freistilrennen und am Sonntag Klassikrennen auf. Die [Euroloppet-Seite zu Bessans](https://www.euroloppet.com/en/event/marathon-de-bessans-1/) bestätigt das Klassikprogramm am 9. und das Freistilprogramm am 10. Januar; beim [Gsieser Tal Lauf](https://www.euroloppet.com/en/event/gsieser-tal-lauf-1/) sind Klassik am 20. und freie Technik am 21. Februar angegeben. IDs der vorhandenen Bessans-, Skadi- und Gsiesertal-Einträge bleiben erhalten.

## Datenstand und offene Punkte

- Die Daten sind manuell zusammengestellt, nicht automatisch mit den Verbänden synchronisiert. Die Datei enthält ein redaktionelles Abbild der veröffentlichten Saisonkalender, keine verbindliche Echtzeitquelle.
- Bei nicht veröffentlichten Tagesprogrammen zeigt das Popup den bekannten Veranstaltungszeitraum; Disziplinen und Startzeiten bleiben leer. Zeiten werden nur eingetragen, wenn sie in einer offiziellen Quelle für den Termin angegeben sind.
- Vor einer Veröffentlichung sollten Terminverschiebungen und Absagen mit den Veranstaltern abgeglichen, der Euroloppet-Kalender auf spätere Ergänzungen geprüft und die Bedingungen für automatisierte Nutzung jeder Quelle geklärt werden.
- Saisonübergreifende Volksläufe, lokale Norges-Cup-Termine und kurzfristige Ersatzorte können nach dem Recherche-Stichtag hinzugekommen sein. Monatliche Aktualisierung und ein Änderungsprotokoll sind deshalb sinnvoll.
