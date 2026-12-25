# Langlauf-Radar

[![CI](https://github.com/RobbsyB/langlauf-radar/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/RobbsyB/langlauf-radar/actions/workflows/tests.yml)

[Visit langlauf-radar.de](https://langlauf-radar.de)

Langlauf-Radar is a browser-based overview of cross-country skiing conditions in Germany and neighboring regions. It combines published trail reports with a searchable, filterable list and an interactive map, plus weather forecasts, webcams, trail geometry, favorites and Nordic event dates. The frontend displays reported status values and their sources; it does not derive or reinterpret trail status.

## Repository Contents

- `index.html`, `page.css`, `scripts/` — Responsive website with list and map views, search and filters, favorites, weather, webcam previews, trail and event overlays, and a recent-changes dialog.
- `regions.json`, `regions/*.geojson`, `trails/` — Region index, resort locations and GeoJSON trail routes.
- `data.json`, `changes.json`, `events.json` — Published resort reports, recent status-change history and event data.
- `functions/`, `worker.js`, `wrangler.toml` — Community-report API code and Cloudflare Worker configuration.
- `agent/` — Research instructions and schemas for status, trail, webcam and community-report workflows.
- `docs/` — Project documentation and the feature roadmap.
- `assets/` — Branding and event artwork.
- `.tests/`, `.github/workflows/` — Automated tests and GitHub Actions checks.
- `LICENSE` — Project usage terms.

## License

The original project code is proprietary and is not released under an open-source license. See [LICENSE](LICENSE). Third-party software, data, maps, images and trademarks remain subject to their own licenses and terms.
