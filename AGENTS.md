# Repository instructions

## Required tests and publishing to `main`

- Every new feature must include automated tests for its important user-visible behavior and relevant failure or boundary cases. Bug fixes should add a regression test that fails before the fix when practical. Choose the closest useful test level: unit tests for isolated logic, integration tests for data/API boundaries, and browser GUI tests for critical end-to-end user flows.
- GUI tests should assert stable user outcomes and interactions using accessible roles, labels, and text. Keep them independent of exact colors, spacing, DOM structure, and pixel-perfect screenshots so visual redesigns remain possible. Add screenshot comparisons only when a specific visual requirement needs protection, and update them intentionally with the design change.
- Routine styling changes do not need new automated tests unless they affect a defined responsive, accessibility, or interaction requirement. If a change cannot reasonably be tested automatically, explain the gap in the change summary.
- `main` requires a pull request; direct pushes are not the publishing path. Run `node --test .tests/*.test.js` from the repository root before opening or updating a PR.
- Also run the full-suite line coverage check: `node --experimental-test-coverage --test --test-coverage-lines=95 .tests/*.test.js`.
- Both commands and the required GitHub Actions check `Tests / unit-tests` must pass before a PR can merge. If tests fail, fix the failure or stop and report it; do not bypass the check.
- Scheduled data runners publish from a run branch through a PR and enable auto-merge. GitHub merges the PR when `Tests / unit-tests` passes. Never push directly to `main` or bypass the required check.
