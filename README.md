# Langlauf-Radar

Langlauf-Radar ist eine browserbasierte Informationsseite für Langläufer. Sie bündelt gemeldete Loipenstatus aus Vereinen, Gemeinden und weiteren Quellen mit einer interaktiven Karte und einer durchsuchbaren Liste. Die Website ergänzt die Meldungen um Wetter, Webcams, Loipenverläufe und einen Kalender für Langlauf- und Wintersportveranstaltungen.

## Inhalt dieses Repositories

- `index.html` enthält die responsive Weboberfläche mit Desktop- und Smartphone-Ansicht, Filtern, Favoriten, Karte und Veranstaltungskalender.
- `regions.json` und `regions/*.geojson` beschreiben die Regionen und Langlaufgebiete. `trails/*.geojson` enthält Loipenverläufe, einschließlich vorhandener Angaben zu Laufstil und Nachtloipen.
- `data.json` enthält die veröffentlichten Statusmeldungen. Das Frontend zeigt diese Angaben an und leitet daraus keinen eigenen Loipenstatus ab.
- `events.json` enthält die Veranstaltungstermine. Die Dateien in `agent/` beschreiben Recherche und Datenpflege.
- Offene Ausbauschritte stehen in [docs/features.md](docs/features.md).

Die Website nutzt unter anderem Leaflet, OpenStreetMap und Open-Meteo. Zuordnung, Datenstand und Quellen sind in der Website ausgewiesen; für Drittsoftware und externe Daten gelten deren eigene Lizenzen und Nutzungsbedingungen.

## Lokal ansehen

Da die Seite JSON-Dateien lädt, sollte sie über einen lokalen Webserver geöffnet werden. Im Repository-Ordner kannst du zum Beispiel `python -m http.server 8000` starten und anschließend `http://localhost:8000` im Browser aufrufen.

## Tests

Änderungen an `main` laufen über Pull Requests. Vor dem PR müssen beide Testbefehle aus [AGENTS.md](AGENTS.md) erfolgreich laufen; GitHub Actions führt sie zusätzlich aus. Der erforderliche Check `Tests / unit-tests` muss vor dem Merge bestehen.

```sh
node --test .tests/*.test.js
```

## Lizenz

Der originale Projektcode ist proprietär und steht nicht unter einer Open-Source-Lizenz. Es gelten die Hinweise in [LICENSE](LICENSE); Drittsoftware und externe Daten bleiben ihren jeweiligen Lizenzen unterworfen.
