# Langlauf-Radar Filter Design

## Intent

Make it quick to narrow the resort list and map on desktop and phones, with one shared filter state.

## Goals and constraints

- On phones, follow the approved mockup: visible search field and Filter button, selected filter chips, and a bottom-sheet panel with region, availability, freshness, and OSM-trail controls.
- On desktop, keep the table area compact with one Filter button that opens a single popover containing the same controls and search.
- Apply identical predicates to list rows and resort markers. Use only explicit fields: `regionId`, `availability`, `freshnessClass`, and membership in the available trail ID index. Search resort and region names only.
- Include an `unknown` availability choice for future explicit records. Do not infer or create resort status from missing `data.json` entries.
- Do not change status-agent instructions or the current data-generation contract in this work.

## Non-goals

- Changing the status research pipeline, `data.json`, marker colors, status interpretation, weather, or trail loading.
- Adding filtering by free-text status or details.

## Approaches

- Always-visible desktop controls would reduce clicks but consume table width and repeat the dispersed-control layout the user wants to avoid.
- A single desktop Filter button with an anchored popover is the chosen approach: it keeps the split-screen compact while grouping all filter controls together. Mobile keeps the approved search-plus-button and bottom-sheet presentation for touch use.

## Behavior

- Filters update the visible list and map together and show the matching count.
- Mobile search remains available in either List or Map tab; the bottom sheet provides Reset and Show results actions.
- `Ohne Meldung` matches only records whose explicit `availability` is `unknown`. It becomes populated when the data pipeline later emits such records.
- Reset clears search, region, availability, freshness, and OSM-trail selections.
