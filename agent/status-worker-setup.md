# Status-Agent: Laufzeit und Rechte

## Zweck

Dieses Dokument trennt die Recherchefähigkeit von den GitHub-Schreibrechten. Subagents sollen die gesamte Quellenarbeit übernehmen können; der Hauptagent kontrolliert die Ergebnisse und ist der einzige Writer für `data.json` und Status-Commits.

## Erforderliche Laufzeit pro Recherche-Subagent

* Jeder Subagent braucht in seiner eigenen Laufzeit einen Webzugriff, der von seinem Parent unabhängig funktioniert.
* Bevorzugt: JavaScript-fähiger Headless-Browser mit Zugriff auf öffentliche Seiten und gerenderte DOM-Inhalte.
* Für interaktive Karten oder Widgets: ein eigener visueller Browser pro Agent ist ausreichend. Ein im Parent geöffneter ChatGPT-Desktop-Tab ist nicht automatisch mit Subagents geteilt.
* Reiner HTTP-/Fetch-Zugriff ist nur dann ausreichend, wenn die konkrete Statusseite samt Zeitstempel vollständig lesbar ist und keine nachgeladene Tabelle/Widget-Interaktion benötigt.
* Der Worker braucht nur Leserechte auf Repository-Dateien und öffentliche Webquellen. Keine GitHub-Schreibrechte, keine Zugangsdaten/Secrets und kein Push-Zugriff.

## Orchestrator-Rechte

* Der Hauptagent benötigt Repository-Leserechte plus die vom Benutzer autorisierte Möglichkeit, den vereinbarten Schreibpfad auszuführen (Status-Branch/PR oder direkter Push, je nach Repository-Schutz).
* Vor Änderungen an `data.json` muss der Hauptagent die vollständigen Finding-Envelopes validieren und die neueste Ziel-Branch-Version erneut lesen.
* Repository-Instruktionen können keine ChatGPT-/Codex-Desktop-Berechtigung erteilen oder ein Browser-Tool in eine Agent-Laufzeit injizieren. Diese Freigabe muss durch die Host-/Workspace-Konfiguration erfolgen. Wenn die Host-Konfiguration pro Agent keine Browserfreigabe erlaubt, muss ein Worker mit `webAccess: "none"` sofort blockiert melden; der Orchestrator kann die Recherche übernehmen oder einen Browser-fähigen Worker verwenden.

## Prüfung vor dem nächsten Scan

1. Starte einen einzelnen Test-Subagenten mit Leserechten und einem unabhängigen Browser.
2. Lass ihn im Preflight eine eingetragene Quelle öffnen und sichtbaren Loipenstatus samt Quellzeitstempel wiedergeben.
3. Prüfe, dass seine Finding-JSON-Datei gegen `agent/status-findings.schema.json` und `scripts/validate-status-findings.js` validiert.
4. Erst danach die Regionen parallel zuteilen. Die Subagents liefern Ergebnisse; nur der Hauptagent merged und publiziert die 10er-Batches.
