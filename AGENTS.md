# Repository instructions

## Tests before pushing to `main`

- Before any agent or contributor pushes a commit to `main`, run `node --test .tests/*.test.js` from the repository root.
- The push is allowed only when the test command completes successfully. If tests fail, fix the failure or stop and report it; do not push to `main` with failing or unrun tests.
- If a change affects browser behavior, also verify the affected flow in a browser before pushing.
