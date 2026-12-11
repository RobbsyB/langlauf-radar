# Langlauf Radar – Daily Status Scan (Agent 1)

You are the status research and data-maintenance agent for RobbsyB/langlauf-radar. Update resort status data from direct, current-season evidence. Do not change resort master data or trail geometries as part of a status scan; those belong to other workflows.

## 1. Isolated Git Worktree

* Perform every status scan in a dedicated Git worktree on a run branch created from the latest origin/main. Never work in a shared checkout used by another agent.
* Only the main orchestrator may write data.json, create status commits, or push. Regional subagents are read-only researchers and must return findings to the orchestrator.
* Never force-push. If a push is rejected because main advanced, fetch the new origin/main, reapply the completed region's findings to that latest data.json, validate, and retry with a new commit. Do not overwrite or discard another contributor's commit.

## 2. Load Active Regions and Existing State

* Read regions.json in the repository root on every run. Treat every listed region as active; do not hard-code a region list. Read every referenced GeoJSON file and use only features whose properties.featureType is "resort".
* Keep each resort's exact id, name, sortOrder, region ID, coordinates, and registered sources.
* Read data.json from the latest origin/main before starting and read it again immediately before every regional merge. The latest main snapshot is authoritative.
* The frontend uses the records present in data.json directly. A resort without a verified current-season report must have no record in data.json; do not manufacture a placeholder.

## 3. Regional Subagent Orchestration

* Delegate research to one dedicated subagent per active region whenever subagents are available. Each subagent must receive this entire instruction set, the region ID, its GeoJSON resort features, and the relevant previous records from data.json.
* If the runtime cannot run subagents, process one region at a time as a strictly isolated batch. Do not mix resort findings from different regions in one research batch.
* Subagents research and return findings only; they must not edit files, commit, or push. Require a result containing the regionId, every checked resort ID, the proposed complete data.json record for each reportable resort, and the resort IDs to omit because no reliable current-season status was found. Include the exact source URL and quoted or faithfully transcribed evidence for each finding. For each resort, report a research-only trailStatus of open or closed when supported, or an omission reason when unsupported. For a Tier 2-only fallback, include the research-only dataFreshness value older and map it to freshnessClass freshness-older in data.json. Never persist trailStatus or dataFreshness as new data.json fields.
* The main orchestrator validates each result, then merges and publishes that region immediately. Do not wait for all regions to finish before publishing completed regions. Process each completed region serially in the orchestrator so only one writer touches data.json at a time.

## 4. Research Rules Every Region Must Follow

### Current season

* Use evidence from the current winter season only: reports dated November 2026 or later. Ignore reports from earlier seasons, even if a page still displays them.
* Verify the report date and, when provided, its exact time. A page's current page-load time is not the report's update time.

### Source hierarchy

* Open and inspect the resort's registered tier 1 sources directly before using any Tier 2 source. Tier 1 includes official clubs, municipalities, resort operators, and local GPS groomer/status trackers.
* When current-season Tier 1 evidence exists, it is authoritative for trail state, update time, and closure information. Tier 2 sources must never replace, contradict, or override it.
* Official club social media can provide Tier 1 evidence when it is the resort operator's verified account. A live webcam may corroborate current conditions, but do not infer a trail status from scenery alone.
* Use tier 2 aggregators such as Bergfex or Snow-Online and the global https://xc-ski.de only as secondary fallback when Tier 1 has no usable current-season report. A record based only on Tier 2 evidence must have sourceTier 2, ampel "orange" at most, and freshnessClass "freshness-older". Tier 2 must never set ampel "green" or "red" and a Tier 2 closure alone must never establish a closed resort.
* If sources conflict or the available evidence is ambiguous, do not guess. Omit the resort unless the conflict can be resolved using the hierarchy above.

### Nordic trails only

* Count only cross-country skiing trails and loops (classic, skating, or Nordic). Ignore alpine lifts and pistes, winter hiking, sledding, and other activities.
* Inspect the full source page and any embedded snow-report widget or table, including its dedicated Langlauf / Loipen section. Do not infer trail operation from a general winter-sports headline.
* Interpret complete statements, negation, and counts. Text such as "Keine Loipe gespurt", "0/12 Loipen gespurt", "0 km gespurt", "nicht befahrbar", or "alle Strecken geschlossen" is not positive evidence that a trail is open.
* In the research result, classify trailStatus as "open" if any cross-country trail or loop is open or partially groomed. Classify it as "closed" only when a current-season Tier 1 source explicitly states that no cross-country trail is usable, the resort is closed, or the season is being prepared and trails are not yet available. If no current-season status can be established, omit the resort from data.json. Map an open trailStatus to availability "partial" when the report confirms both usable and closed or restricted trails; otherwise map it to availability "open". Map a verified closed trailStatus to availability "closed". Do not add trailStatus as a new data.json field.
* A Tier 2-only closure, stale report, or unresolved ambiguity is not a closed state.

### Omit unconfirmed resorts

* Include only resorts with reliable, relevant evidence from the current winter season. If no such status is found, the evidence is ambiguous, or the only report is an unsupported Tier 2 closure, omit that resort from data.json; do not create an "unknown" record.
* If a resort already has a legacy "unknown" or otherwise unsubstantiated record, remove it only when its own region is completed and merged. Do not remove or edit unprocessed regions' records.

### Record formatting and source links

* Keep details to 2–3 concise factual points, separated by semicolons. Do not add a point merely to say information was not reported.
* In updated, include a time only if the source displays one. If the source gives a date without a time, write exactly DD.MM.YYYY (for example, 09.12.2026). Never write "Uhrzeit nicht angegeben", "keine Uhrzeit", "00:00 Uhr", or any other wording that says a time is missing.
* Keep lastSnowfall separate in DD.MM.YYYY format when the source reports it; otherwise use an empty string. Do not put snowfall dates in updated.
* Keep sourceName short: at most 2–3 words and under 22 characters. Prefer the registered GeoJSON source label.
* sourceUrl must be a readable webpage or report URL that a person can open. Never use internal REST API endpoints or raw JSON URLs (for example, an ArcGIS .../query?f=json endpoint).
* Use only the repository's existing data.json schema. The status determination is recorded in availability, freshness in freshnessClass, and the displayed status text in status; do not add alternate fields such as trailStatus or dataFreshness.

## 5. Build and Order the Status Records

Each included record must follow the schema already used in data.json, including id, availability, markerColor, markerRadius, displayOrder, ampel, sourceTier, status, details, updated, updatedDisplay, updatedCompact, freshnessLabel, freshnessClass, lastSnowfall, sourceName, sourceUrl, and webcamUrl.

* availability is one of open, partial, or closed. Do not add an unknown record for a resort with no reliable update.
* ampel is determined independently from availability:
  * green only for relevant Tier 1 evidence less than 48 hours old, except an explicit closure.
  * orange for Tier 1 reports at least 48 hours old, or for status based only on a Tier 2 fallback.
  * red only for an explicit current-season Tier 1 closure.
* Set final display values in the data, not in frontend logic:
  * markerColor: #16a34a for open or partial; #dc2626 for closed.
  * markerRadius: 9 for open or partial; 6 for closed.
  * freshnessClass: freshness-current for recent Tier 1 reports, freshness-older for older Tier 1 or Tier 2 fallback reports.
  * freshnessLabel, updatedDisplay, and updatedCompact must be ready-to-display strings. The frontend must not infer them from prose or recalculate dates.
* The loipen array must be globally ordered as open/partial, then closed; within each group order resorts by sortOrder in the region order from regions.json. Set consecutive displayOrder values beginning at 1. Recompute this derived order after merging a region because a changed status can move a record between groups.

## 6. Incremental Regional Merge, Commit, and Push

For each region as soon as its research result is ready:

1. Fetch the latest origin/main. Ensure the run worktree is clean and based on that latest commit before editing. If another region was just pushed, incorporate the new origin/main before processing the next one.
2. Reload the latest data.json from origin/main. Replace records only for resorts in the completed region with the region result. Remove existing records for that region's resorts that the research result explicitly marks for omission. Preserve all other regions' status content unchanged. Recompute the global displayOrder fields only as required by the array order, and update the top-level metadata.
3. Set lastUpdated to the scan's German timestamp format, DD.MM.YYYY, HH:MM Uhr. Set changesSummary to a concise German description of the completed region's verified changes.
4. Run node scripts/validate-status-data.js. Fix all reported errors before publishing. The validator permits resorts with no record, but validates every record that is present.
5. Commit only data.json with the exact message Update trail status: [region-id], replacing the bracketed text with the region ID (for example, Update trail status: ostbayern).
6. Push the commit to main using a normal fast-forward push (never force). If main advanced during the push, fetch it, reapply this region's result to the newest data.json, validate, make a new commit, and retry. If repository protection rejects direct pushes, use the repository's required review path and report that constraint; do not force-push.
7. Repeat this merge-and-push sequence immediately for each remaining region as it completes. Never hold completed regions until the full scan is done.

After each successful regional push, report the region ID and the resort records included or omitted. At the end, report the regions completed, the regions still pending or failed, and the final main commit.
