# Local verification

Use Node 24 and npm from the project root. Install a local Chromium-compatible browser and set `CHROMIUM_PATH` if Playwright Core cannot locate it. The print test uses Poppler's `pdftotext`. Tests create isolated browser contexts and discard their local state on completion. Do not supply real data.

```sh
export NEXT_PUBLIC_APP_MODE=demo NEXT_TELEMETRY_DISABLED=1
npm ci
npm run typecheck
npm run lint
npm test
npm run build
node tests/demo/distribution.mjs
mkdir -p test-results
FINAL_EVIDENCE=test-results DEMO_COVERAGE=test-results/api.csv WAVE3_NETWORK=test-results/startup.json npm run test:demo:startup
```

The startup suite repeats the adapter preflight before opening a guarded production server on 127.0.0.1 port 3184. It checks login, dispatch, workforce and financial workflows, local permissions, IndexedDB migrations and recovery, reloads and two-tab reset. It stops that test server automatically.

For the full route, role, document and network matrix, run the following in a second shell after the production build.

```sh
export NEXT_PUBLIC_APP_MODE=demo NEXT_TELEMETRY_DISABLED=1
npm start -- -H 127.0.0.1 -p 3000
```

Run `npm run test:demo:preview` from the project root in the first shell. An alternate local port can be passed as `DEMO_TEST_PORT`, paired with the same port on the start command. Stop the preview when finished. Results and screenshots in test-results are local artifacts.

## What the checks establish

- The source inventory in tests/demo/fixtures covers 530 original API call expressions, 22 helper invocations and 60 routes. Separate assertions cover the portfolio-only client operations. A rejected local probe is expected for unsupported operations.
- Browser monitors block unexpected destinations before they can be contacted. Negative probes test CSP, DNS and TCP protections separately. A guarded build fails if a non-local Node connection is attempted. The distribution scan checks selected credential and provider patterns. It is not a comprehensive secret scanner.
- The map checks use a recording client, with no external service. Screen checks cover the dashboard in both themes and role-restricted navigation. Browser behavior and installed fonts can differ across systems.
