# Loipen-Meldesystem

## Architektur

Das statische Frontend ruft `GET` und `POST` auf einer separaten Cloudflare-Workers-URL auf; die Website bleibt bei GitHub Pages und die Domain kann bei STRATO bleiben. D1 speichert Community-Hinweise und vorhandene GPS-verifizierte Meldungen. `functions/_shared/areas.json` ist die serverseitige Allowlist der Gebiets-IDs. CORS ist auf `https://langlauf-radar.de` und `https://www.langlauf-radar.de` beschränkt.

Neue Meldungen fragen standardmäßig keinen Standort ab und werden als nicht vor Ort bestätigte Community-Hinweise gespeichert. Nutzer können optional ihren Standort einmalig freigeben. Die Function prüft ihn serverseitig innerhalb von 3 km zum Gebietsmittelpunkt, verwirft die Koordinaten und speichert nur `is_gps_verified = 1`, wenn die Prüfung erfolgreich ist. Bestätigte Meldungen erhalten das Badge „Vor Ort geprüft!“; andere Hinweise ändern weder den redaktionellen Status noch das Datenstands-Badge. Die API liefert die neuesten 20 Meldungen der vergangenen sieben Tage, chronologisch absteigend; jede Meldung bleibt ein eigener Eintrag.

Der Rate-Limit-Schlüssel ist ein HMAC aus IP, User-Agent und UTC-Tages-Salt. Die heutige und gestrige Hash-Variante werden geprüft, damit ein Wechsel des Tages-Salts das sechsstündige Limit nicht direkt umgeht. Koordinaten werden nur bei aktivierter optionaler Vor-Ort-Prüfung kurzfristig verarbeitet und nicht gespeichert.

## Cloudflare-Einrichtung

1. Eine D1-Datenbank namens `langlauf-radar-reports` erstellen und deren ID in `wrangler.toml` eintragen.
2. `npx wrangler d1 migrations apply langlauf-radar-reports --remote` ausführen. Für vorhandene Installationen wird Migration 0003 benötigt, damit nicht GPS-verifizierte Meldungen gespeichert werden können.
3. Ein zufälliges Geheimnis als `REPORT_HASH_SECRET` mit `npx wrangler secret put REPORT_HASH_SECRET` setzen.
4. `npx wrangler deploy` ausführen und die angezeigte `workers.dev`-URL kopieren.
5. Diese URL mit dem Pfad `/api/trail-reports` in `scripts/community-reports-config.js` eintragen und die Website über den vorhandenen GitHub-Pages-Prozess veröffentlichen. Die Domain kann bei STRATO registriert bleiben.

Optionale Zusatzinfos werden als erlaubte Tag-Liste in `tags_json` gespeichert. Pro Gebiet und HMAC-Schlüssel gilt weiterhin höchstens eine Meldung je sechs Stunden.

## Lokale GUI-Vorschau

`node scripts/preview-server.js` startet eine loopback-only Vorschau unter `http://127.0.0.1:8000`. Sie zeigt Demo-Meldungen für Rotbühl und St. Englmar und hält lokal abgegebene Vorschau-Meldungen nur im Speicher. Die Vorschau verwendet die produktive D1-Datenbank nicht.