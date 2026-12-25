# Loipen-Meldesystem

## Architektur

Das statische Frontend ruft `GET` und `POST` auf einer separaten Cloudflare-Workers-URL auf; die Website bleibt bei GitHub Pages und die Domain kann bei STRATO bleiben. D1 speichert Community-Hinweise. `functions/_shared/areas.json` ist die serverseitige Allowlist der Gebiets-IDs. CORS ist auf `https://langlauf-radar.de` und `https://www.langlauf-radar.de` beschränkt.

Neue Meldungen fragen standardmäßig keinen Standort ab. Nutzer können optional eine Koordinate freigeben. Der Server kann nicht beweisen, dass eine vom Browser übermittelte Koordinate echt ist oder dass die meldende Person vor Ort ist. Er prüft lediglich, ob die angegebene Koordinate höchstens 3 km vom Gebietsmittelpunkt entfernt ist, verwirft die Koordinate und liefert dafür `reported_near_area`. Die Oberfläche nennt diesen Hinweis „Standortangabe in Loipennähe“ und stellt ihn nicht als verifizierte Anwesenheit dar. Das bisherige API-Feld `is_gps_verified` bleibt aus Kompatibilitätsgründen vorhanden, ist aber für alle Antworten `false`; bestehende D1-Werte werden weiterhin nur als Nähe-Angabe interpretiert. Hinweise ändern weder den redaktionellen Status noch das Datenstands-Badge. Die API liefert die neuesten 20 Meldungen der vergangenen sieben Tage, chronologisch absteigend; jede Meldung bleibt ein eigener Eintrag.

Der gespeicherte Rate-Limit-HMAC besteht aus der IP-Adresse und dem UTC-Tages-Salt. Die rohe IP-Adresse wird von diesem Code nicht gespeichert. Zur Kompatibilität prüft der Server zusätzlich alte HMACs aus IP-Adresse, User-Agent und UTC-Tages-Salt, um vorhandene Einträge während des sechsstündigen Rate-Limit-Fensters zu erkennen. Ein täglicher Bereinigungslauf löscht Meldungen einschließlich Kommentare, Zusatz-Tags und Rate-Limit-HMACs, sobald ihr Erstellungszeitpunkt mehr als 30 Tage zurückliegt. Koordinaten werden nur bei aktivierter optionaler Vor-Ort-Prüfung kurzfristig verarbeitet und nicht gespeichert.

## Cloudflare-Einrichtung

1. Eine D1-Datenbank namens `langlauf-radar-reports` erstellen und deren ID in `wrangler.toml` eintragen.
2. `npx wrangler d1 migrations apply langlauf-radar-reports --remote` ausführen. Für vorhandene Installationen wird Migration 0003 benötigt, damit nicht GPS-verifizierte Meldungen gespeichert werden können.
3. Ein zufälliges Geheimnis als `REPORT_HASH_SECRET` mit `npx wrangler secret put REPORT_HASH_SECRET` setzen.
4. `npx wrangler deploy` ausführen und die angezeigte `workers.dev`-URL kopieren.
5. Diese URL mit dem Pfad `/api/trail-reports` in `scripts/community-reports-config.js` eintragen und die Website über den vorhandenen GitHub-Pages-Prozess veröffentlichen. Die Domain kann bei STRATO registriert bleiben.

Optionale Zusatzinfos werden als erlaubte Tag-Liste in `tags_json` gespeichert. Pro Gebiet gilt für denselben Rate-Limit-HMAC höchstens eine Meldung je sechs Stunden; insgesamt sind höchstens 10 Meldungen je Rate-Limit-HMAC innerhalb von sechs Stunden möglich.

## Lokale GUI-Vorschau

`node scripts/preview-server.js` startet eine loopback-only Vorschau unter `http://127.0.0.1:8000`. Sie zeigt Demo-Meldungen für Rotbühl und St. Englmar und hält lokal abgegebene Vorschau-Meldungen nur im Speicher. Die Vorschau verwendet die produktive D1-Datenbank nicht.
