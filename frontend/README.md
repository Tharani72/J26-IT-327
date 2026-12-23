# OmniSign SL frontend

Existing React + TypeScript + Vite group frontend. Component 04 supplies the Sinhala
application shell, camera owner, Smart Calibration, gaze estimation and interaction.
Other group feature directories and pages remain in the shared architecture.

## Install and run

Use Node.js `^20.19.0 || >=22.12.0` with npm. From `frontend/`:

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5176 --strictPort
```

Open http://127.0.0.1:5176/. Camera access requires localhost or HTTPS and browser
permission. Chrome is the current development target; physical device/browser
compatibility and gaze accuracy require evaluation.

```sh
npm run verify:gaze-assets
npm run typecheck
npm run build
npm run preview -- --host 127.0.0.1 --port 5177 --strictPort
```

The build verifies local MediaPipe assets before TypeScript checking and bundling.
No Python, WebGazer, backend service, dataset, API key or external CDN is required
for the current C04 standalone frontend. This does not describe setup requirements
for other group components.

## Application entry points

- Learner dashboard: `/#learner` (also the default route).
- Teacher camera/setup: `/#teacher/camera`.
- Teacher historical results: `/#teacher/results` and `/#teacher/history`.
- Teacher help: `/#teacher/help`.
- Researcher tools and Developer Quick Start: `/#researcher/all`.

Teacher/Researcher navigation is interface organization, not authentication.
Unimplemented learning modules remain unavailable; learner progress is not fabricated.

## Local data and safety

Camera images, native landmark observations and raw training samples are not uploaded
or included in application exports. Research summaries persist in local IndexedDB.
The separate saved-calibration store contains fitted coefficients, camera/viewport
metadata, aggregate reference geometry and a compact alignment mask for requested
reuse. These are sensitive local calibration records, not public research exports.
Saved models require compatibility checks and fresh independent validation for
normal activation. Adult unvalidated developer modes stay explicitly labelled.
Use the existing report and saved-calibration deletion controls to clear local data.
Changing the origin/port uses a different browser storage namespace; do not expect
saved calibration to follow automatically.

See [C04 guide](src/features/gaze-interaction/DEVELOPMENT.md) for architecture,
privacy, licensing, strategy/recovery limits and a physical verification procedure.

## Checkpoint scope

The application checkpoint excludes local automated tests, their runner configuration,
results and historical milestone/debug reports. They remain in the developer's local
workspace/verified backup. No test-only Playwright dependency is needed to install or
build this application snapshot. Previously tracked shared tests are preserved.
