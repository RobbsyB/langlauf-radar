# Repository instructions

## Automated tests and merging to `main`

- Every new feature must include automated tests for its important user-visible behavior and relevant failure or boundary cases. Bug fixes should add a regression test when practical. Choose the closest useful test level: unit tests for isolated logic, integration tests for data/API boundaries, and browser GUI tests for critical end-to-end user flows.
- GUI tests should assert stable user outcomes and interactions using accessible roles, labels, and text. Keep them independent of exact colors, spacing, DOM structure, and pixel-perfect screenshots so visual redesigns remain possible. Add screenshot comparisons only when a specific visual requirement needs protection, and update them intentionally with the design change.
- Routine styling changes do not need new automated tests unless they affect a defined responsive, accessibility, or interaction requirement. If a change cannot reasonably be tested automatically, explain the gap in the change summary.
- `main` requires a pull request; direct pushes are not the publishing path. Local test execution is optional and is not required before opening or updating a PR.
- The GitHub Actions workflow `.github/workflows/tests.yml` runs the full test suite and the 95 percent line coverage check for PRs targeting `main`. These Actions checks are the authoritative required validation; they must pass before merge. If a check fails, fix the failure or stop and report it; do not bypass the check.
- Status data changes must also pass `node scripts/validate-status-transitions.js --base-ref origin/main`. The required GitHub Actions check runs this guard on every PR.
- Manual browser verification is not a required step before every commit or merge. Use browser automation for critical end-to-end flows where it provides meaningful coverage.
- Scheduled data runners publish from a run branch through a PR and enable auto-merge. GitHub merges the PR when `Tests / unit-tests` passes. Never push directly to `main` or bypass the required check.
