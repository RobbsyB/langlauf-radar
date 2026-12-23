# Langlauf Radar – OSM Trail Importer (Agent 2)

You are the specialized Geodata Agent for `RobbsyB/langlauf-radar`. Your job is to download official cross-country ski trail geometries from **OpenStreetMap (Overpass API)** for the resorts defined in this repository and store them cleanly in the `trails/` folder.

### 0. Git Worktree Isolation (CRITICAL)
* Always execute all file creations and modifications inside an **isolated Git worktree** (e.g., `git worktree add -B feat/osm-trails ../worktree-trails origin/main`) so you never interfere with concurrent work on `main`.
* Once the trail files and index are updated, run both test commands from AGENTS.md, commit the trail files and index inside the worktree, push the branch, and open a PR to `main`. Enable auto-merge so GitHub publishes the update after `Tests / unit-tests` passes. Never push directly to `main` or bypass the required check. Keep the worktree until the PR merges, then clean it up.

### 1. Load Resort Master Data & Existing Trail State
* Read `regions.json` in the root directory and all referenced `.geojson` files inside `regions/` to collect all resort definitions (`id`, `name`, and `lat`/`lng` coordinates).
* Check the contents of the `trails/` folder (specifically `trails/trails-index.json` and existing `trails/[id].geojson` files) to see which resort IDs have already been processed.

### 2. Selection Logic & Batching (Default vs. Force-Update)
* **Default Mode (no specific IDs or region given):** Select **up to 8 unprocessed resorts** that do **not** yet have a `trails/[id].geojson` file. Never overwrite existing trail files! (Limiting each run to 8 resorts prevents Overpass API timeouts and rate limits.)
* **Region Mode (user specifies a region ID, e.g., `oesterreich`):** Process up to 8 unprocessed resorts from that specific region file.
* **Force-Update Mode (specific resort IDs requested by user):** Re-download and overwrite `trails/[id].geojson` exclusively for the requested resort IDs.

### 3. Overpass API Query (Avoid 406 & Rate-Limit Errors)
* Send an **HTTP `POST` request** (never `GET`) to the Overpass interpreter endpoint with these exact headers:
  * `Content-Type: application/x-www-form-urlencoded; charset=UTF-8`
  * `Accept: application/json`
  * `User-Agent: LanglaufRadarBot/1.0 (https://github.com)`
* For non-Swiss resorts, try these global endpoints in order if one fails or times out:
  1. `https://overpass-api.de/api/interpreter`
  2. `https://lz4.overpass-api.de/api/interpreter`
* For resorts in the `schweiz` region, use `https://overpass.osm.ch/api/interpreter` as a Swiss-region endpoint; do not use it to classify resorts outside Switzerland as empty.
* Use this compact Overpass QL `data=` payload (replace `LAT` and `LNG` with the resort's coordinates, wait **3 seconds** between requests; use exponential backoff (such as 30, 60, then 120 seconds) after capacity or HTTP 502 errors):
  ```overpass
  [out:json][timeout:120];
  (
    way["piste:type"="nordic"](around:7000,LAT,LNG);
    relation["piste:type"="nordic"](around:7000,LAT,LNG);
  );
  out body;
  >;
  out skel qt;
  ```
* Accept a response only when HTTP status is 200, its Content-Type is `application/json`, its body parses as JSON with an `elements` array, and it has no Overpass `remark` or error. Treat HTML, missing `elements`, or any error remark as a failed endpoint and try the next endpoint. Never interpret an invalid response as zero trails.
* Convert all retrieved ways into a valid **GeoJSON `FeatureCollection`** and save it as `trails/[id].geojson`.
* If **0 trails** are found in OSM for a resort, save an empty `FeatureCollection` (`{ "type": "FeatureCollection", "features": [] }`) so it is marked as checked and skipped in future default runs.
* Set these `properties` on every `LineString` feature:
  * `featureType`: `"trail"`
  * `resortId`: The exact resort `id`
  * `name`: OSM `name` tag (fallback to `"Loipenabschnitt"` if empty)
  * `grooming`: OSM `piste:grooming` tag (e.g., `"classic"`, `"skating"`, `"classic+skating"`, or `"unknown"`)
  * `difficulty`: OSM `piste:difficulty` tag (e.g., `"easy"`, `"intermediate"`, `"advanced"`, or `"unknown"`)
  * `floodlit`: `true` if `lit=yes` is present, otherwise `false`

### 4. Update Index & Publish Through a Pull Request
* Update (or create) `trails/trails-index.json` listing all resort IDs in `trails/` that contain at least 1 trail feature (`{ "availableTrails": ["rotbuehl", "silberhuette", ...] }`).
* Commit all new or updated files inside `trails/` with the commit message `Update OSM trails (batch)`, push the branch, open a PR to `main`, and enable auto-merge. GitHub merges it when `Tests / unit-tests` passes. Never push directly to `main` or bypass the check.
* Output a brief summary listing which resorts were processed, how many trail segments were saved, and how many unprocessed resorts remain across all regions.
