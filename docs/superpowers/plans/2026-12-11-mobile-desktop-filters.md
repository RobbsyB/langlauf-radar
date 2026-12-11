# Langlauf-Radar Filters Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add synchronized, compact filters for the resort list and map on desktop and mobile.

**Architecture:** Keep the existing single-page app and implement one filter state inside `initApp`. Desktop opens one anchored popover; mobile shows a persistent search/filter strip and the approved bottom sheet. Both filter existing data fields and toggle the existing rows and Leaflet markers.

**Tech Stack:** HTML, CSS, vanilla JavaScript, Leaflet.

**Spec:** `docs/superpowers/specs/2026-12-11-langlauf-radar-filters-design.md`

## Global Constraints

- Do not derive status from status text or missing records.
- Do not modify status-agent instructions or data files.
- Filters must apply to the list and map together.
- Keep current desktop split-screen and mobile list/map tabs working.
- Do not add or run tests for this task.

## Review Focus

- Explicit `unknown` availability must be selectable without inferring absent resorts.
- A selected or expanded resort must not remain selected if a filter hides it.
- OSM-only filtering must rely on the trail index IDs and update both list and markers.
- Search and filters must remain usable in the mobile Map tab.
- The mobile bottom sheet must close via its close button, backdrop, and Escape.

---

### Task 1: Add filter controls and responsive presentation

**Files:**
- Modify: `index.html`

- [x] Add the desktop Filter trigger and a single accessible popover with search, region, availability, freshness, OSM-trail, reset, and result controls.
- [x] Add the mobile search/filter strip, removable active chips, backdrop, and bottom sheet using the approved mockup's layout.
- [x] Keep mobile controls outside the tab-switched panes so they remain usable in List and Map views.

### Task 2: Wire shared filter state to rows and map

**Files:**
- Modify: `index.html`

- [x] Build predicates from explicit resort fields and `availableTrailIds` only.
- [x] Synchronize desktop and mobile search inputs, active counts, chips, and result counts.
- [x] Hide/show corresponding list rows, detail rows, and map markers; clear a selection if it becomes hidden.
- [x] Refit the map when the selected region changes and keep loaded trails consistent with visible resorts.

### Task 3: Review the patch

**Files:**
- Review: `index.html`

- [x] Inspect the final diff and confirm status instructions and data files are untouched.
- [x] Do not add or run tests, per task constraints.
