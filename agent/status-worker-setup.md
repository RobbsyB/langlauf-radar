# Status-Agent: Laufzeit und Rechte

## Zweck

Dieses Dokument trennt die Recherchefähigkeit von den GitHub-Schreibrechten. Subagents sollen die gesamte Quellenarbeit übernehmen können; der Hauptagent kontrolliert die Ergebnisse und ist der einzige Writer für `data.json` und Status-Commits.

## Erforderliche Laufzeit pro Recherche-Subagent

* Jeder Subagent braucht in seiner eigenen Laufzeit einen Webzugriff, der von seinem Parent unabhängig funktioniert.
* Bevorzugt: JavaScript-fähiger Headless-Browser mit Zugriff auf öffentliche Seiten und gerenderte DOM-Inhalte.
* Für interaktive Karten oder Widgets: ein eigener visueller Browser pro Agent ist ausreichend. Ein im Parent geöffneter ChatGPT-Desktop-Tab ist nicht automatisch mit Subagents geteilt.
* Reiner HTTP-/Fetch-Zugriff ist nur dann ausreichend, wenn die konkrete Statusseite samt Zeitstempel vollständig lesbar ist und keine nachgeladene Tabelle/Widget-Interaktion benötigt.
* Der Worker braucht nur Leserechte auf Repository-Dateien und öffentliche Webquellen. Keine GitHub-Schreibrechte, keine Zugangsdaten/Secrets und kein Push-Zugriff.

## Community- und Portal-Agent (Agent 3)

* Agent 3 scannt die in `agent/community-sources.json` registrierten Portale `loipenberichte.de` und `xc-ski.de` nach datierten Meldungen der letzten sieben Tage und liefert ausschließlich strukturierte Kandidaten nach `agent/status-findings.schema.json`.
* Jeder Portal-Worker führt ein eigenes Browser-Preflight aus. Einzelberichte können auf beliebigen öffentlichen Artikelpfaden der registrierten HTTPS-Origins liegen; API- und JSON-Endpunkte sind ausgeschlossen.
* Agent 3 ist ein read-only Research-Worker. Er merged keine Findings selbst und erhält keine Schreibrechte für `data.json`, Status-Commits oder Pushes. Der Hauptorchestrator prüft die Findings gegen den neuesten Datensatz und dieselben Quellen-, Frische- und Validator-Regeln.
* Community-`omit` bedeutet „Kandidat nicht übernehmen“ und erhält den vorhandenen Datenrecord. Es löst nicht die Agent-1-Regel für Unknown-Platzhalter aus. Tier-2-Negativmeldungen dürfen keinen `closed`-Status setzen.
* Dieses Repository definiert keinen Zeitplan. Eine regelmäßige Ausführung von Agent 3 muss durch den aufrufenden Agenten oder eine separate Scheduler-Konfiguration gestartet werden.

## Orchestrator-Rechte

* Der Hauptagent benötigt Repository-Leserechte plus die vom Benutzer autorisierte Möglichkeit, den vereinbarten Schreibpfad auszuführen (Status-Branch/PR oder direkter Push, je nach Repository-Schutz).
* Vor Änderungen an `data.json` muss der Hauptagent die vollständigen Finding-Envelopes validieren und die neueste Ziel-Branch-Version erneut lesen.
* Repository-Instruktionen können keine ChatGPT-/Codex-Desktop-Berechtigung erteilen oder ein Browser-Tool in eine Agent-Laufzeit injizieren. Diese Freigabe muss durch die Host-/Workspace-Konfiguration erfolgen. Wenn die Host-Konfiguration pro Agent keine Browserfreigabe erlaubt, muss ein Worker mit `webAccess: "none"` sofort blockiert melden; der Orchestrator kann die Recherche übernehmen oder einen Browser-fähigen Worker verwenden.

## Geteilte Aufgabenverteilung

- **Hauptagent / Orchestrator:** liest den Run-Scope und den neuesten Ziel-Branch-Stand, lädt Regionen und bestehende Datensätze, teilt Resort-IDs zu, validiert Findings, führt die 10er-Batches seriell zusammen und publiziert sie. Nur dieser Agent darf `data.json` ändern.
- **Regionale Recherche-Subagents:** erhalten disjunkte Resort-ID-Batches und ausschließlich die für Recherche und Rückgabe benötigten Regeln. Sie prüfen Quellen, liefern Findings nach `agent/status-findings.schema.json` und bleiben read-only.
- **Community-/Portal-Agent (Agent 3):** folgt zusätzlich den eigenen engeren Regeln aus `agent/community-instructions.md`; seine Tier-2-Kandidaten werden vom Hauptagenten nach den zentralen Merge-Regeln geprüft.

Der Scheduled Task soll nur Scope und Verweis auf `agent/status-instructions.md` enthalten. Fähigkeiten und Laufzeitrechte (insbesondere Browserzugriff pro Subagent) werden durch die Codex-/Host-Konfiguration bereitgestellt; dieses Dokument kann sie nicht erteilen.

## Prüfung vor dem nächsten Scan

1. Starte einen einzelnen Test-Subagenten mit Leserechten und einem unabhängigen Browser.
2. Lass ihn im Preflight eine eingetragene Quelle öffnen und sichtbaren Loipenstatus samt Quellzeitstempel wiedergeben.
3. Prüfe, dass seine Finding-JSON-Datei gegen `agent/status-findings.schema.json` und `scripts/validate-status-findings.js` validiert.
4. Erst danach die Regionen parallel zuteilen. Die Subagents liefern Ergebnisse; nur der Hauptagent merged und publiziert die 10er-Batches.
