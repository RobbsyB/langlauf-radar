# Community Portal Scan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a community portal researcher that produces validator-approved Tier 2 candidates for the central status merge.

**Architecture:** A global portal registry defines the approved public origins and lookback window. The existing protocolVersion 2 findings envelope remains the handoff contract; the findings and data validators recognize the global registry, and agent instructions define candidate research and conservative merge precedence.

**Tech Stack:** JSON, Markdown, Node.js validation scripts.

**Spec:** `docs/superpowers/specs/2026-12-12-community-portal-scan-design.md`

## Global Constraints

- Only a Tier 1 source can set `availability: "closed"`.
- Tier 2 findings must use `ampel: "orange"` and `freshnessClass: "freshness-older"`.
- Community portal URLs must match one of the exact registered HTTPS origins, may use any report/article path, and must not point to API/JSON paths or JSON-format query endpoints.
- The current findings envelope remains protocol version 2.
- Reportable portal candidates must be dated November 1, 2026 or later, within the registered seven-day lookback, and no later than `checkedAt`; negative/no-report omissions may have no source date and cannot alter data.
- Agent 3 does not write or commit `data.json`.

## Review Focus

- An unrelated page on an approved portal host must not qualify as a status source: validate its public URL, portal origin, and unsafe API/JSON paths.
- A fresh or recently checked undated Tier 1 record must not be replaced: cover both timestamped and live Tier 1 merge cases in instructions and examples.
- A Tier 2 closure or snow-insufficiency claim must not become closed availability: constrain findings validation and agent instructions to open/partial candidates.
- Aliased `www` and non-`www` portal hosts must resolve to one registered source label: include both aliases in registry validation.
- A dated portal report outside the last seven days or before the current-season cutoff must not be merged: state both date limits in the research and merge instructions.
- The portal preflight and every result in a portal envelope must use the same portal; date precision must match exactly from evidence to data record.
- Community `omit` findings must not be described as applied status updates; duplicates across portal feeds must be reconciled by report timestamp before batching.
- A committed portal record must retain the Tier 2 open/partial, orange, older, and dated-current-season constraints.

---

### Task 1: Register global community portals

**Files:**
- Create: `agent/community-sources.json`
- Modify: `scripts/validate-status-findings.js`
- Modify: `scripts/validate-status-data.js`

**Interfaces:**
- Registry entries provide `id`, `label`, `tier`, `lookbackDays`, `requiresBrowser`, and allowed origins.
- A portal source is valid for Tier 2 only; `sourceName` must equal the registered label.

- [x] Add portal entries for `loipenberichte.de` and `xc-ski.de`, each with a seven-day lookback, Tier 2 classification, browser-required preflight, and canonical plus `www` host aliases.
- [x] Update findings validation to match a candidate URL against the global portal origins, permit any article path including `/berichte/...` and `/loipen/loipenbericht/...`, reject unsafe URL schemes, credentials, API/GraphQL/JSON endpoints, enforce same-portal preflight, source label/tier, exact report date precision, and lookback.
- [x] Update data validation so committed Tier 2 records from a global portal pass registered-source checks while all existing resort-specific source checks remain intact; enforce open/partial, orange, freshness-older, and a current-season report date.
- [x] Verify `www` and non-`www` aliases and report paths are accepted, while API, JSON, JSON-format, and unregistered-origin URLs are rejected.
- [x] Run `node scripts/validate-status-data.js`; expect the current data snapshot to remain valid.

### Task 2: Specify community candidate findings

**Files:**
- Create: `agent/community-instructions.md`
- Modify: `agent/status-instructions.md`

**Interfaces:**
- Agent 3 returns the existing protocolVersion 2 findings envelope in region chunks of at most 10 IDs.
- The orchestrator uses the accepted report record from the findings envelope and applies merge precedence to the latest `data.json`.

- [x] Write instructions for scanning portal listings and linked report pages from the last seven days, preserving the displayed date, exact quote, page URL, checked time, and explicit resort match; each findings envelope contains candidates from one portal because protocol version 2 has one worker preflight field.
- [x] Require an independent browser preflight for each portal; use `blocked` for page/render failures or ambiguous resort mapping, and `omit` for no usable positive Tier 2 report.
- [x] Restrict reportable availability to `open` or `partial`; instruct the agent to omit Tier 2-only closures, insufficient-snow claims, or other negative-only reports without changing existing data.
- [x] Define merge precedence: preserve Tier 1 evidence under 48 hours old, using report timestamp or recent `checkedAt` for undated live Tier 1; allow a strictly newer community report to replace Tier 1 only when that Tier 1 evidence is older than 48 hours.
- [x] State that Tier 1 fresh records are immutable to Agent 3 and only the central orchestrator may merge, commit, and push.

### Task 3: Verify the new findings contract

**Files:**
- Create: `agent/examples/loipenberichte-reportable.json`
- Create: `agent/examples/xc-ski-reportable.json`
- Create: `agent/examples/community-negative-omit.json`
- Create: `scripts/test-community-portal-validation.js`

**Interfaces:**
- Example conforms to `agent/status-findings.schema.json` and demonstrates one reportable positive portal candidate and one omitted negative-only claim.

- [x] Add dated, positive Tier 2 examples for both portal labels, with `orange`, `freshness-older`, source URL, and evidence quote.
- [x] Add an omit example showing that a negative community claim has no `record` and cannot become `closed`.
- [x] Add a Node.js built-in assertion script that validates both nested report URL examples and asserts API/JSON path candidates fail.
- [x] Run `node scripts/test-community-portal-validation.js`; expect each URL, date precision/window, preflight source, omit count, closure, and data-record assertion to pass.
- [x] Validate each example with `node scripts/validate-status-findings.js <example-path>`; expect success.
- [x] Run `node scripts/validate-status-data.js`; expect success.

### Task 4: Document and review the operational handoff

**Files:**
- Modify: `agent/status-worker-setup.md`

- [x] Document that Agent 3 uses its own browser preflight and read-only access, and returns candidate findings for the existing central orchestrator.
- [x] Document that the seven-day cadence is an invocation responsibility outside this repository, since no scheduler is defined here.
- [x] Review all changed instructions against the registry, schema, and validator behavior; confirm they do not authorize a Tier 2 closure or a standalone `data.json` write.
