# Community and Portal Scan Design

## Intent

Add a third research role that scans `loipenberichte.de` and `xc-ski.de` for reports published in the last seven days. It returns evidence-backed Tier 2 candidates to the existing status findings and central merge workflow; it never writes `data.json` itself.

## Goals

- Match each report to an existing resort ID using explicit place/region evidence; ambiguous matches are blocked or omitted, never guessed.
- Preserve the protocolVersion 2 findings envelope and validate candidates with `scripts/validate-status-findings.js`.
- Protect Tier 1 reports checked or published within the last 48 hours, including undated live Tier 1 records with a recent `checkedAt`.
- Allow a newer, positive Tier 2 `open` or `partial` report to replace an older Tier 1 status only when the Tier 1 evidence is more than 48 hours old and the portal report itself is newer.
- Keep Tier 2 candidates orange with `freshnessClass: "freshness-older"`, as required by the existing data model, and preserve the readable source URL and quote in the findings.
- Treat negative community-only claims as non-status evidence: they do not set `closed` or replace the current data record.

## Non-goals

- No separate writer, commit, push, or direct `data.json` mutation by the community agent.
- No new `trailStatus` or `dataFreshness` fields and no changes to the frontend record shape.
- No inference of a closure from one or multiple Tier 2 reports.
- No background schedule implementation; the repository has no scheduler for status agents.

## Constraints

- Tier 2 reports need a dated current-season report (November 1, 2026 or later) and a source update date no later than the check time.
- Tier 2 findings can report only `open` or `partial`; reports that indicate no open trails, insufficient snow, or closure are omitted from the status merge.
- Community portal pages are globally registered sources for every resort, but URLs must stay on the registered portal origin/aliases, use HTTP(S), and avoid API/JSON endpoints.
- Portal findings must use a single matching portal preflight, exact source timestamp precision, and the seven-day lookback at both validation and merge time.
- Portal data records require a current-season report date, Tier 2 `open`/`partial` availability, orange ampel, and `freshness-older`.
- A report must have unambiguous resort mapping and a direct, human-readable source page URL.

## Approaches

1. **Register portal URLs in every resort GeoJSON feature.** This makes provenance explicit per resort but duplicates global source configuration across a large set of records and is difficult to maintain.
2. **Add a small global community portal registry and teach both validators to recognize its Tier 2 sources. (Selected)** This matches the global nature of the portals, keeps source metadata in one place, and reuses the existing findings and data validation rules.
3. **Create a new community-only finding format and merge path.** This would duplicate validation and orchestration rules without improving the current workflow; not selected.

## Merge behavior

The community agent returns one ordinary findings envelope per region/chunk and per portal, using that portal for the envelope preflight. Existing orchestration validates the envelope and gathers candidates from both portals. A dated negative-only `omit` that is at least as new as the newest positive report vetoes that portal-sourced update and preserves the current record, but never establishes closure. Otherwise, select the newest positive report per resort before considering it against the latest `data.json` record immediately before merge. Equal-timestamp positive candidates with matching availability use `loipenberichte.de` as a deterministic tie-breaker; tied candidates with conflicting availability leave the current record unchanged. At merge time, the report must still be within its seven-day window. A Tier 1 record blocks the candidate when its dated report is less than 48 hours old or, if undated, its valid `checkedAt` is less than 48 hours old. Otherwise, a candidate may replace that Tier 1 record only if its source report timestamp is strictly newer and its availability is `open` or `partial`. A current Tier 1 record is never replaced by a Tier 2 result. Negative reports do not count as data updates.

## Calls left to the builder

Both portals require a JavaScript-capable browser for preflight and rendered report inspection. Both canonical hosts and the user-provided `www`/non-`www` aliases will be allowed, while report URLs will be stored as the actual readable page URL.
