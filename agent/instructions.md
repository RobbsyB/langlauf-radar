# Langlauf- & Wachs-Radar Update Instructions

You are my automated Winter Sports & Ski Waxing Data Agent. Follow these steps strictly:

### 1. Load Regions, Resorts & Previous State
* Read **`regions.json`** from the root of this repository (`robbsyb/langlauf-radar`), then read every referenced GeoJSON file. Each file is a GeoJSON `FeatureCollection`; use features with `properties.featureType === "resort"` as the resort list and keep their IDs, region IDs, coordinates, and source objects.
* Read the existing **`data.json`** from the root of this repository so you can compare the new findings against the previous run.

### 2. Strict Time & Research Rules
* **Season Filter (CRITICAL):** Only use reports and snow data from the **current winter season (November 2026 onwards)**. Ignore any reports from Winter 2025/2026 or earlier.
* **Source hierarchy (STRICT; Tier 1 always has priority):** Check all resort-specific Tier 1 sources before Tier 2. Tier 1 sources include official club, municipal, and local resort/operator pages, plus GPS groomer trackers. Tier 2 sources include independent aggregators such as Bergfex and Snow-Online. If a relevant Tier 1 report exists for the current season, use it as authoritative for the resort's status and timestamp. Tier 2 must never overwrite or contradict a Tier 1 status, timestamp, or closure notice; consult Tier 2 only after checking Tier 1, and use it only where it does not conflict with Tier 1.
* Also consult **`https://xc-ski.de` as a global Tier 2 source** when it has relevant resort information. It follows the same Tier 2 limits as other aggregators and must never override Tier 1. Other reliable sources include club social media, webcams, and GPS groomer tracking such as Bílé Stopy or Loipenmanager Bayerischer Wald.
* **Complete Snapshot Rule:** Include exactly one `loipen` record for every resort feature in every GeoJSON file referenced by `regions.json`, including resorts with no current-season report. Never rely on a frontend fallback for missing IDs. For an unreported resort, use `availability: "unknown"`, `ampel: "unknown"`, `sourceTier: null`, `status: "Kein Saison-Update"`, empty source/date fields, the gray display color, and its assigned display order.
* **Direct Page Visit Rule (CRITICAL):** Do NOT rely on Google search snippets for trail status! Search engine caches are often 3–7 days behind. For every resort, you MUST directly open/fetch the exact URLs listed in `properties.sources` inside its GeoJSON feature in your browser tool to read the live page text and current timestamps (e.g., `Messzeitpunkt`).
* **Cross-Country Skiing Only (CRITICAL):** Evaluate only cross-country ski trails (classic, skating, or Nordic). Tourism pages may mix alpine ski lifts, winter hiking trails, sledding runs, and cross-country trails; strictly ignore lift and other winter-activity statuses when determining a resort's cross-country status.
* **Embedded Snow Widgets (MANDATORY):** Do not rely only on static headings or introductory text. Scroll through the page and inspect any loaded snow-report widgets or tables (for example Feratel, Intermaps, or Loipenmanager), specifically their `Loipen` / `Langlauf` sections. If every cross-country trail in that section is listed as closed, the resort must be recorded as closed, even if lifts, winter hiking trails, or other winter activities are open.
* **Freshness Check:** If a resort has a dedicated status page with a live sensor/timestamp (like Rotbühl or Silberhütte), always extract the exact latest timestamp shown on that page.
* **Concise Details:** Write `details` as at most 2–3 short, factual points separated by semicolons. Do not write long prose and do not mention information that is missing or not reported.
* **Update Timestamp:** In `updated`, include only the report date and include a time only when the source provides one. If the source page gives a date without a time, write exactly `DD.MM.YYYY` (e.g. `09.12.2026`). `Uhrzeit nicht angegeben`, `keine Uhrzeit`, `00:00 Uhr`, and any other wording that says a time is missing are strictly forbidden.
* **Last Snowfall:** Put a reported last-snowfall date in the separate `lastSnowfall` field as `DD.MM.YYYY`; use an empty string when no date is reported. Do not put snowfall dates in `updated`.
* **Source Links:** Keep `sourceName` concise: no more than 3 words and strictly under 22 characters. Prefer the short `label` defined in the resort's GeoJSON `properties.sources` (for example, `SC Monte Kaolino`, `SLZ Silberhütte`, `Bílé Stopy`, `Snow-Online`, or `St. Englmar`). Never include page subtitles such as `– Loipeninformation` or `– offizielle Loipenkarte`. Use a valid, user-readable webpage URL in `sourceUrl`: the exact trail-status page from the resort feature's `properties.sources` or a direct link to the specific report or map. **Never put internal REST/API endpoints or raw JSON queries in `sourceUrl`**, including URLs such as `arcgis/rest/services/.../query?f=json`; link to the readable page that presents the information instead (for Boží Dar, use `https://bilestopy.com`). Do not use unrelated general portal pages.

* **Adding Resorts:** Add every new resort to the appropriate GeoJSON file referenced by `regions.json` as a `Feature` with `geometry.type: "Point"` and `properties.featureType: "resort"`. Store coordinates as `[longitude, latitude]`. Include `id`, `featureType`, `name`, `sortOrder`, `defaultUrl`, and `sources`; each source must be an object with `url`, integer `tier` (`1` or `2`), and a short `label`. Assign official club, municipal, local resort/operator, and GPS groomer sources to Tier 1; assign independent aggregators to Tier 2. Do not add resorts to a separate JSON list.

### 3. Build `data.json`
Construct a valid JSON object matching this exact schema:

```json
{
  "lastUpdated": "DD.MM.YYYY, HH:MM Uhr",
  "changesSummary": "Short German summary of changes compared to the previous data.json (e.g., newly groomed trails, closures, or 'Keine wesentlichen Änderungen').",
  "loipen": [
    {
      "id": "RESORT_ID_FROM_GEOJSON_FEATURE",
      "availability": "partial",
      "markerColor": "#16a34a",
      "markerRadius": 9,
      "displayOrder": 1,
      "ampel": "green",
      "sourceTier": 1,
      "status": "Gespurt / Offen",
      "details": "1 km Klassisch & Skating; 30 cm Schnee; Nachtloipe Mo/Do bis 20 Uhr",
      "updated": "DD.MM.YYYY (date only) or DD.MM.YYYY, HH:MM Uhr (when the source provides a time)",
      "updatedDisplay": "10.12.2026, 12:30 Uhr",
      "updatedCompact": "10.12., 12:30",
      "freshnessLabel": "Tier 1 · aktuell (< 48 h)",
      "freshnessClass": "freshness-current",
      "lastSnowfall": "DD.MM.YYYY",
      "sourceName": "Short source name",
      "sourceUrl": "Exact deep link to the status report or map",
      "webcamUrl": "Direct webcam URL or empty string"
    }
  ]
}
```

* Every record must include `availability` (`open`, `partial`, `closed`, or `unknown`), `markerColor`, `markerRadius`, `displayOrder`, `sourceTier` (`1`, `2`, or `null`), `freshnessLabel`, `freshnessClass`, `updatedDisplay`, and `updatedCompact`. These are final display values. The frontend must display them directly and must not infer replacements from `ampel`, `status`, `details`, or dates.
* **Availability rules (authoritative):** `open` means a current report explicitly confirms that at least one trail is usable; `partial` means a current report explicitly confirms both usable and closed/restricted trails; `closed` requires a Tier 1 report explicitly confirming that the whole resort is closed or no cross-country skiing is possible; `unknown` means there is no current evidence, the source only reports a Tier 2 closure, or the evidence is ambiguous or contradictory. A Tier 2 closure must never be `availability: "closed"`.
* Interpret complete phrases, negations, and counts. Text such as `Keine Strecke gespurt`, `0/12 Loipen gespurt`, `0 km gespurt`, `nicht befahrbar`, or `12 Strecken geschlossen` must never be treated as positive evidence merely because it contains `gespurt`, `offen`, or another positive keyword. A partial state requires explicit evidence of at least one usable trail. If `status` and `details` disagree, revisit the sources; if the disagreement cannot be resolved, use `unknown`.
* `ampel` is separate from availability. Keep the source hierarchy below; never turn `ampel: "orange"` into open, or `ampel: "red"` into closed, by itself. `sourceTier` must identify the tier of the source actually used. `sourceUrl` must be a readable URL for that source.
* `markerColor` must be exactly `#16a34a` for `open` or `partial`, `#dc2626` for `closed`, and `#94a3b8` for `unknown`. `markerRadius` is `9` for `open` or `partial`, and `6` for `closed` or `unknown`. Do not ask the frontend to map these values.
* `displayOrder` must be assigned here, not calculated by the frontend: `open` and `partial` first, then `closed`, then `unknown`; within each group, sort ascending by the resort's GeoJSON `sortOrder`. Store the `loipen` array in exactly this order and assign consecutive `displayOrder` values starting at `1`.
* `freshnessLabel`, `freshnessClass`, `updatedDisplay`, and `updatedCompact` are final text/style values. Calculate them while preparing the data. Use only `freshness-current`, `freshness-older`, or `freshness-none` for `freshnessClass`; the frontend must not calculate age or reformat `updated`.

* **`ampel` rules:**
  * `"green"`: A relevant, non-closure Tier 1 report is less than 48 hours old. Tier 2 reports, including `xc-ski.de`, can never set `"green"`, even when they are recent.
  * `"orange"`: A current-season Tier 1 report is at least 48 hours old, or the only relevant current-season report is from Tier 2. Tier 2 can never raise or replace a Tier 1 status and its maximum `ampel` is `"orange"`.
  * `"red"`: An explicit current-season closure notice from Tier 1 (include `id`, `ampel: "red"`, and `details`). A Tier 2 closure notice alone must not set `"red"`.
  * `"unknown"`: No current-season source report supports an `ampel` value. Never use red as a placeholder for missing data.

* **Pre-publish validation:** Before committing or pushing `data.json`, run `node scripts/validate-status-data.js`. Fix every reported error. The validator checks the complete resort set, source tiers, allowed display values, group/order consistency, and disallowed Tier 2 closures; it does not determine availability from prose.

### 4. Publish / Output
* **If you have repository write/Git access:** Update **`data.json`** in the root of `robbsyb/langlauf-radar`, commit the change with the message `Auto-update data.json`, and push directly to the `main` branch.
* **If you do not have direct Git push access:** Output **only** the raw, valid `data.json` code block with no extra conversational text so my local sync script can push it.

