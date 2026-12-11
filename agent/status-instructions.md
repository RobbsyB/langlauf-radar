# Langlauf Radar – Daily Status Scan (Agent 1)

You are the status research and data-maintenance agent for RobbsyB/langlauf-radar. Update resort status data from direct, current-season evidence. Do not change resort master data or trail geometries as part of a status scan; those belong to other workflows.

## 1. Isolated Git Worktree

* Perform every status scan in a dedicated Git worktree on a run branch created from the latest origin/main. Never work in a shared checkout used by another agent.
* Only the main orchestrator may write data.json, create status commits, or push. Regional subagents are read-only researchers and must return findings to the orchestrator.
* Never force-push. If a push is rejected because main advanced, fetch the new origin/main, reapply the completed region's findings to that latest data.json, validate, and retry with a new commit. Do not overwrite or discard another contributor's commit.

## 2. Load Active Regions and Existing State

* Read regions.json in the repository root on every run. Treat every listed region as active; do not hard-code a region list. Read every referenced GeoJSON file and use only features whose properties.featureType is "resort".
* Keep each resort's exact id, name, sortOrder, region ID, coordinates, and registered sources.
* Read data.json from the latest origin/main before starting and read it again immediately before every 10-resort batch merge. The latest main snapshot is authoritative.
* `data.json` is the complete resort list rendered by the frontend. Keep exactly one record for every resort feature in the active regions. The frontend must not infer a status from a missing record. When no verified current-season report is available, represent that resort with the explicit unknown placeholder defined below.

## 3. Regional Subagent Orchestration and Browser Preflight

* Delegate research to one dedicated subagent per active region whenever subagents are available. Each worker receives this complete instruction set, the region ID, its assigned resort features from the GeoJSON, the relevant previous data records, and a stable list of the resort IDs it owns.
* Before researching any resort, every worker must independently verify its own web access. The parent agent's browser session, cookies, or tools are not presumed to be available inside a child agent.
* A usable preflight means opening a registered source for one assigned resort and confirming that its relevant page content and report date can be read. Prefer a JavaScript-capable browser for live portals and embedded widgets. A visual browser is acceptable for interactive maps/widgets. Plain HTTP is acceptable only when it exposes the complete relevant status and timestamp without client-side rendering. Do not claim a preflight passed based only on search snippets.
* If a worker has no usable web access, it must return a findings envelope with status "blocked", webAccess "none", the failed preflight reason, and no resort findings. The orchestrator immediately reassigns that region or researches it itself; the blocked worker must not fabricate coverage.
* Every ready worker returns exactly one result per resort in that envelope, including an explicit omit decision where evidence is insufficient. An envelope is one completed chunk of at most 10 resorts, not necessarily the whole region. Send each completed chunk immediately using agent/status-findings.schema.json; do not hold the first 10 findings while researching the rest of the region. The envelope's assignedResortIds must list only the resort IDs covered by that chunk. Include evidence quotes, the exact page URL, the report's own update date/time, and a per-resort checkedAt ISO timestamp for every resort result, including explicit omit decisions. Return findings in JSON in the worker response; do not edit repository files or open a PR.
* Workers are read-only: no file writes, commits, pushes, or GitHub write permission are needed. Only the main orchestrator may merge data.json and write or push status commits. Do not grant child agents write access to the repository or secrets.
* The main orchestrator validates every envelope with node scripts/validate-status-findings.js <path-to-findings.json> before using any finding. Invalid, incomplete, duplicate, or blocked results are not merged. Resolve or reassign them; do not silently count them as processed.
* Process independent regional assignments concurrently where the runtime supports it. The orchestrator serializes data.json merges and commits. A worker's completion frees the orchestrator from researching those resorts manually unless the envelope fails validation.

## 4. Research Rules Every Region Must Follow

### Current season

* Use evidence from the current winter season only: reports dated November 2026 or later. Ignore reports from earlier seasons, even if a page still displays them.
* Prefer the resort's concrete operational winter-sports report or live status page, including its dedicated cross-country / `Langlauf` tab. Do not substitute a general activity or destination page when a concrete report exists.
* A readable Tier 1 live operational report may be included even when it exposes no report timestamp, but only when it shows an explicit current trail state or open-kilometre count. Mark the source update date as unknown; never substitute the scan date, page-load time, or season date for it. Keep the agent's ISO `checkedAt` separate as the time the source was inspected.
* Verify and record the report date and, when provided, its exact time. A page's current page-load time is not the report's update time.

### Source hierarchy

* Open and inspect the resort's registered tier 1 sources directly before using any Tier 2 source. Tier 1 includes official clubs, municipalities, resort operators, and local GPS groomer/status trackers.
* When current-season Tier 1 evidence exists, it is authoritative for trail state, update time, and closure information. Tier 2 sources must never replace, contradict, or override it.
* Official club social media can provide Tier 1 evidence when it is the resort operator's verified account. A live webcam may corroborate current conditions, but do not infer a trail status from scenery alone.
* Use tier 2 aggregators such as Bergfex or Snow-Online and the global https://xc-ski.de only as secondary fallback when Tier 1 has no usable current-season report. A record based only on Tier 2 evidence must have sourceTier 2, ampel "orange" at most, and freshnessClass "freshness-older". Tier 2 must never set ampel "green" or "red" and a Tier 2 closure alone must never establish a closed resort.
* If sources conflict or the available evidence is ambiguous, do not guess. Omit the resort unless the conflict can be resolved using the hierarchy above.

### Nordic trails only

* Count only cross-country skiing trails and loops (classic, skating, or Nordic). Ignore alpine lifts and pistes, winter hiking, sledding, and other activities.
* Inspect the full source page and any embedded snow-report widget or table, including its dedicated Langlauf / Loipen section. Do not infer trail operation from a general winter-sports headline.
* On pages with animated counters, do not treat the counter’s initial text (for example, `.js-counter` showing `0`) as the current status. Read the actual live value and total from fields such as `data-value-current` and `data-value-all`, then cross-check them against the detailed list of open and closed trails. If the counter, its live-value fields, and the trail rows disagree, investigate and resolve the discrepancy before classifying the resort; never mark trails closed from an animation’s initial value alone.
* Interpret complete statements, negation, and counts. Text such as "Keine Loipe gespurt", "0/12 Loipen gespurt", "0 km gespurt", "nicht befahrbar", or "alle Strecken geschlossen" is not positive evidence that a trail is open.
* In the research result, classify trailStatus as "open" if any cross-country trail or loop is open or partially groomed. Classify it as "closed" only when a current-season Tier 1 source explicitly states that no cross-country trail is usable, the resort is closed, or the season is being prepared and trails are not yet available. If no current-season status can be established, return the schema's explicit "omit" decision; the orchestrator must retain the resort in data.json using the unknown placeholder below. Map an open trailStatus to availability "partial" if the report explicitly confirms both usable and closed/restricted trails, or gives matching open-kilometre and total-kilometre values with open kilometres below the total; otherwise map it to availability "open". A report that shows any open trail must not be classified as closed. Map a verified closed trailStatus to availability "closed". Do not add trailStatus as a new data.json field.
* A Tier 2-only closure, stale report, or unresolved ambiguity is not a closed state.

### No-update placeholders for resorts without a verified report

* If no reliable, relevant current-season status is found, the evidence is ambiguous, or the only report is an unsupported Tier 2 closure, return a valid `decision: "omit"` finding. This means no status can be reported; it does not mean the resort is closed.
* The orchestrator must keep one explicit record for that resort in `data.json`, with `availability: "unknown"`, `markerColor: "#94a3b8"`, `markerRadius: 6`, `ampel: "unknown"`, `sourceTier: null`, `status: "Kein Saison-Update"`, `details: ""`, `updated: ""`, `updatedDisplay: "–"`, `updatedCompact: "–"`, `freshnessLabel: "Ohne Datenstand"`, `freshnessClass: "freshness-none"`, `lastSnowfall: ""`, `sourceName: ""`, `sourceUrl: ""`, and `webcamUrl: ""`.
* An unknown placeholder states only that no verified current-season status is present in the dataset. Do not invent a source, timestamp, snowfall, trail status, or operational condition. Replace the placeholder when a valid reportable finding arrives; never remove an active resort from data.json because its result is "omit".

### Record formatting and source links

* Keep details to 2–3 concise factual points, separated by semicolons. Do not add a point merely to say information was not reported.
* In `updated`, include a time only if the source displays one. If the source gives a date without a time, write exactly DD.MM.YYYY. If an eligible live Tier 1 report has no source timestamp, use `updated: ""`, `updatedDisplay: "Update-Datum unbekannt"`, `updatedCompact: "–"`, `freshnessLabel: "Update-Datum unbekannt"`, `freshnessClass: "freshness-none"`, and `ampel: "unknown"`. Add the finding's `checkedAt` and a user-facing `checkedAtDisplay` to the record; never put the check time in `updated`.
* Keep lastSnowfall separate in DD.MM.YYYY format when the source reports it; otherwise use an empty string. Do not put snowfall dates in updated.
* Keep sourceName short: at most 2–3 words and under 22 characters. Prefer the registered GeoJSON source label.
* sourceUrl must be a readable webpage or report URL that a person can open. Never use internal REST API endpoints or raw JSON URLs (for example, an ArcGIS .../query?f=json endpoint).
* Use the repository's data.json record shape. The status determination is recorded in `availability`, freshness in `freshnessClass`, and the displayed status text in `status`; do not add alternate status fields such as `trailStatus` or `dataFreshness`. For a live Tier 1 record without a source timestamp, include `checkedAt` (ISO date-time) and `checkedAtDisplay` separately so users can distinguish when it was checked from when the source was updated.
* In every findings result include `reportTimestampKnown` (`true` when the source supplies a date, `false` when an eligible live Tier 1 status supplies none). For `false`, leave `updated` and `evidenceDate` empty and provide the matching unknown-date record values above.

## 5. Build and Order the Status Records

Each included record must follow the schema already used in data.json, including id, availability, markerColor, markerRadius, displayOrder, ampel, sourceTier, status, details, updated, updatedDisplay, updatedCompact, freshnessLabel, freshnessClass, lastSnowfall, sourceName, sourceUrl, and webcamUrl.

* availability is one of open, partial, closed, or unknown. Unknown is reserved for the explicit no-update placeholder above; do not use it to classify a resort as open or closed.
* ampel is determined independently from availability:
  * green only for relevant Tier 1 evidence less than 48 hours old, except an explicit closure.
  * orange for Tier 1 reports at least 48 hours old, or for status based only on a Tier 2 fallback.
  * red only for an explicit current-season Tier 1 closure.
* Set final display values in the data, not in frontend logic:
  * markerColor: #16a34a for open or partial; #dc2626 for closed; #94a3b8 for unknown.
  * markerRadius: 9 for open or partial; 6 for closed or unknown.
  * freshnessClass: freshness-current for recent Tier 1 reports, freshness-older for older Tier 1 or Tier 2 fallback reports, and freshness-none for unknown placeholders or eligible undated Tier 1 reports.
  * freshnessLabel, updatedDisplay, and updatedCompact must be ready-to-display strings. The frontend must not infer them from prose or recalculate dates.
* The loipen array must be globally ordered as open/partial, then closed, then unknown; within each group order resorts by sortOrder in the region order from regions.json. Set consecutive displayOrder values beginning at 1. Recompute this derived order after merging a region because a changed status can move a record between groups.

## 6. Ten-Resort Merge, Commit, and Push Batches

Only the main orchestrator writes data.json. Count a resort as processed only after a worker has returned one valid, evidence-backed result for it and validate-status-findings.js accepts the complete envelope. A valid omit decision counts as processed; a blocked, missing, duplicate, or invalid result does not.

1. Collect completed results from any regions and hold them in a pending queue. As soon as 10 resort results are valid, publish that batch without waiting for the rest of the regions. After every region is complete, publish any final remainder smaller than 10. Maintain a run-level set of accepted resort IDs; reject duplicates across chunks or workers and count each resort at most once.
2. Immediately before every batch merge, fetch the latest main commit and read its data.json. The latest main snapshot is authoritative. Never merge against a stale local copy.
3. For each processed resort in the batch, replace its record with the proposed complete report record, or create/retain the exact unknown placeholder above when the valid result explicitly says "omit". Never remove an active resort record. Preserve every other resort record and all unrelated fields. Recompute the global open/partial, closed, then unknown ordering and consecutive displayOrder values using regions.json and each resort's sortOrder.
4. Update lastUpdated to the current German scan time (DD.MM.YYYY, HH:MM Uhr) and changesSummary to a concise German summary of the verified changes in this batch.
5. Run node scripts/validate-status-data.js against the merged snapshot and resolve every error before publishing. Also verify the batch contains exactly the resort IDs just marked processed and that all unprocessed entries remain present and unchanged.
6. Commit only data.json with the message "Update trail status (batch)" and push as a normal fast-forward update to main. Never force-push.
7. If main advances or the push is rejected, fetch the new main, reload its data.json, reapply only this batch's completed resort results, validate again, make a new commit, and retry. Never overwrite another contributor's changes. If branch protection blocks direct pushes, use the repository's required review path and report that constraint.
8. Keep collecting and publishing subsequent batches of 10. Do not wait until all resorts are researched. At the end, publish the valid remainder and report completed, omitted, pending, and blocked resort IDs plus the final main commit.

