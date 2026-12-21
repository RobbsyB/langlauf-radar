# Repository instructions

## Tests before pushing to `main`

- Every new feature must include automated tests for its important user-visible behavior and relevant failure or boundary cases. Bug fixes should add a regression test that fails before the fix when practical. Choose the closest useful test level: unit tests for isolated logic, integration tests for data/API boundaries, and browser GUI tests for critical end-to-end user flows.
- GUI tests should assert stable user outcomes and interactions using accessible roles, labels, and text. Keep them independent of exact colors, spacing, DOM structure, and pixel-perfect screenshots so visual redesigns remain possible. Add screenshot comparisons only when a specific visual requirement needs protection, and update them intentionally with the design change.
- Routine styling changes do not need new automated tests unless they affect a defined responsive, accessibility, or interaction requirement. If a change cannot reasonably be tested automatically, explain the gap in the change summary and verify the affected flow in a browser.
- Before any agent or contributor pushes a commit to `main`, run `node --test .tests/*.test.js` from the repository root.
- Also run the feature coverage check before pushing: `node --experimental-test-coverage --test --test-coverage-include=scripts/site-logic.js --test-coverage-include=.tests/helpers/weather-runtime.js --test-coverage-lines=90 --test-coverage-branches=90 --test-coverage-functions=90 .tests/*.test.js`.
- The coverage threshold applies to the website logic module and the weather test runtime helper. The validator scripts are exercised by integration tests but are outside this feature coverage measurement.
- The push is allowed only when the test command completes successfully. If tests fail, fix the failure or stop and report it; do not push to `main` with failing or unrun tests.
- If a change affects browser behavior, also verify the affected flow in a browser before pushing.
