# C04 application development and operation

## Setup

Use the existing `frontend/` React/TypeScript/Vite app. Node.js must satisfy
`^20.19.0 || >=22.12.0`. Run `npm ci`, then `npm run dev -- --host 127.0.0.1 --port
5176 --strictPort`. The model and WASM runtime are bundled locally; no Python,
backend, WebGazer, external training dataset or API credential is needed for C04.
Run `npm run verify:gaze-assets`, `npm run typecheck` and `npm run build` before review.
`npm run preview -- --host 127.0.0.1 --port 5177 --strictPort` serves the build.
Chrome is the current development target. Camera permission requires localhost or
HTTPS. Origin/port, screen size, zoom, camera settings and fullscreen affect saved
calibration compatibility. Other group services have separate setup requirements.

## Source map and contracts

- `browser/`, `hooks/`: one camera lease, device selection, late initialization
  cancellation, one decoded-frame inference scheduler and StrictMode-safe cleanup.
- `contracts.ts`, `coordinates/`: immutable native unmirrored observations and
  context/viewport identities; CSS/fullscreen conversions are explicit.
- `geometry/`, `features/`: selected iris/eyelid geometry, native pixel head
  dimensions, neutral-relative head features, same-frame head pose and unified
  10/13/18-feature profiles. Invalid landmarks are not clamped into eligibility.
- `calibration/`: stationary/moving/head-aware collection, accepted spatial
  coverage, reserved independent targets, attention consistency and finite recovery.
- `regression/`: existing Ridge solver, training-only standardization, grouped
  development evaluation and selection. Model A: 10 eyes; B: 13 eye/rotation;
  C: 18 Full; D: 22 selected eye-head interactions. No default changes based on
  final independent validation observations.
- `validation/`: Magic Flowers and independent head/tolerance protocols, common
  observation comparisons, rejected reasons and summary metrics.
- `live/`, `interaction/`: shared prediction delivery, cursor stabilization,
  eligibility, adaptive dwell, personalized eyelid observation/blink confirmation,
  original armed-target actions, exactly-once dispatch and recovery.
- `persistence/`, `research/`: separate saved-model and summary storage, compatible
  model reuse, explicit deletion and summary-only JSON/CSV exports.
- `ui/`, `adventure/`, `activities/`, `localisation/`: existing 3D/SVG butterfly/avatar/
  flower visuals, facial mask, Sinhala child/teacher interfaces, researcher tools
  and picture-selection activity. Shared shell lives under `components/layout/`.

Camera inputs request ideal 1920x1080 at 30 FPS with compatible fallback while
retaining the selected device. Native capture FPS and measured processing FPS
are different. CPU inference is capped at 15 processing frames/s; a slow call can
still block the main thread. Preview mirroring affects presentation only. Source,
frame, reference and viewport compatibility must remain valid for eligible samples
and usable models. React StrictMode remains enabled. Navigation reuses the camera
owner and compatible active engine; it must not create duplicate streams/loops.

## Calibration, recovery and quality

The existing primary learner workflow remains available. Researcher strategy
selection additionally exposes A (existing moving), B (stationary grid16) and C
(attention-aware adaptive hybrid). C uses nine stationary seeds, four smoothed
pursuit routes, repeated noncollinear points under neutral/six-axis/combined head
conditions, then refinement of genuinely missing accepted coverage. Attention
stability/correlation is provisional consistency evidence, not verified cognition
or independently verified fixation. Pursuit-delay/speed settings are assumptions,
not scientifically validated child defaults.

C reserves a 128 CSS px control band with 52 px target clearance. Labels remain
fullscreen coordinates; coverage bins use the declared usable rectangle. The six
independent flower targets remain unchanged. The original eight-frame/500 ms head
reference and five-distinct-frame/500 ms longer-recovery proof remain enforced.
Head conditions retain their existing 5-20 degree rotation, 0.05-0.25 reference-
dimension translation and 0.05-0.20 scale-change pilot bounds; these are calibration
conditions, not universal physical accuracy or live-interaction guarantees.

C presentation recovery is separate from sample eligibility: brief invalid input
is quiet (<400 ms); temporary loss recovers automatically; persistent positioning
uses the existing mask/arrows (from 1,800 ms); unresolved input offers assistance
(from 15 seconds). Persistent input is bounded to 45 seconds per recovery attempt,
two explicit recovery retries, 360 seconds working and 480 seconds total elapsed
training time. Compatible accepted samples survive recoverable interruptions.
Unknown seed signs are not silently confirmed. Explicit Pause stays paused and
Resume is available. These timing values are provisional engineering choices.
They do not weaken Full-profile, landmark, reference or accuracy requirements.

Normal learner activation requires compatible models and the existing independent
quality gates (selected-model P90 <=20% of screen diagonal, out-of-bounds <=15%,
plus all existing validity/coverage requirements). A completed report is not
necessarily an accuracy pass. Adult unvalidated Developer Quick Start remains
labelled, limited to harmless practice, and unavailable as a learner bypass.
Independent observations are not training/model-selection input. Frozen-model
error is not jitter, and intended fixation is not independently verified truth.

## Privacy, storage and exports

Frames, raw landmarks, eye-feature vectors, training samples and trajectories stay
in browser memory and are not uploaded. Summary reports use IndexedDB
`omnisign-research-summaries`. Requested calibration reuse separately stores fitted
model parameters, selected profile/version, aggregate reference/compact alignment
mask, camera/display metadata and quality metadata in `omnisign-local-calibrations`.
That store is sensitive and local to the browser profile/origin. It is not exported
by the summary-report pipeline and does not authorize incompatible or expired models.
Camera device IDs can be stored in saved calibration; no learner names are required.
Explicit deletion controls exist for both stores. Browser profiles/IndexedDB are
outside the repository: do not commit their files or exported calibration records.

Camera/model starts require explicit user action. Model and selected WASM assets
load from the same origin. There is no C04 recording/upload/CDN pipeline. Browser
camera permissions, ordinary browser cache and local summary/calibration records
can persist. Teacher/Researcher navigation is not an authentication/security boundary.

## Runtime assets and redistribution

Runtime dependencies: React/React DOM, MediaPipe Tasks Vision 0.10.32 and Three.js
0.187.0. TypeScript, Vite/plugin-react and type declarations are build dependencies.
The lockfile pins the resolved graph. Test-only Playwright packages/configuration
are excluded from this application checkpoint, along with local tests/results.
Previously tracked shared tests are not removed.

`public/gaze-assets/manifest.json` pins SHA-256 hashes, lengths and SDK version.
The unmodified generic Face Landmarker float16 v1 bundle is from:
https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task

Retain the matching SIMD and non-SIMD JS/WASM files: the SDK selects an appropriate
runtime. All are required compatibility assets, not participant datasets or saved
personal gaze models. `verify-gaze-assets` verifies hashes and byte identity against
the installed SDK. Keep `public/gaze-assets/LICENSE` and `NOTICE.md` with them.
The model card states Apache-2.0 and the MediaPipe team confirms model licensing:
https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Face%20Mesh%20V2.pdf
https://github.com/google-ai-edge/mediapipe-samples/issues/407
https://github.com/google-ai-edge/mediapipe/blob/v0.10.32/LICENSE

Keep Three.js and @types/three MIT notices under `public/licenses/`. Procedural
3D assets are locally generated geometry; approved reference images are not used
as flattened backgrounds. Sinhala uses system Unicode-font fallbacks; no font
file is redistributed. This guide does not grant a license over the group's code.

Landmark facts follow the pinned MediaPipe definitions:
https://github.com/google-ai-edge/mediapipe/blob/v0.10.32/mediapipe/tasks/web/vision/face_landmarker/face_landmarks_connections.ts

Anatomical left eye corners are 362/263, lids 386/374, iris centre 473 with boundary
474-477; right eye corners are 33/133, lids 159/145, iris centre 468 with boundary
469-472. Selected head anchors are 234/454, 10/152 and nose 1. These are topology
facts; eye/head schemas and source validators define ordering and eligibility.

## One physical verification procedure

1. Open `/#researcher/all`, select BRIO 100 (or the intended camera) and Start.
   Check negotiated settings and processing FPS; grant browser permission.
2. Open the existing Smart/selected calibration surface, enter fullscreen and
   follow automatic facial-mask/reference preparation. Do not manually replace
   a reference midway through compatible collection.
3. Follow the butterfly and the condition demonstrations. Blink normally. Check
   that brief loss stays quiet and a longer loss shows useful mask/arrows, then
   automatically resumes without losing compatible completed progress. Check Pause,
   Resume and exceptional assistance/retry using facilitator fallback controls.
4. Complete fitting and all independent flowers. Inspect actual measured quality,
   availability and rejected reasons. Poor quality must not silently activate gaze.
5. If allowed, enter Practice/Picture Selection: focus, dwell, intentional blink,
   reliable reopening, actual action once. Repeat on another target and verify
   compatible navigation, supported head movement and temporary-loss recovery.
6. Review/export summaries, refresh and verify saved-calibration compatibility/
   independent recheck; delete local saved data explicitly if no longer needed.
   Stop and confirm tracks/inference/preview are released; restart without duplicates.

Automated/synthetic verification is not physical BRIO accuracy, scientific head
compensation or independent child usability evidence. Landmark-152 estimation,
viewing distance/pose, low light, hardware performance and blink recognition still
require physical evaluation. The substantial experimental C protocol may reach its
finite limit honestly. Large build chunks remain a performance consideration.
Local tests and historical diagnostic reports remain on the developer machine and
in its verified backup; they are not necessary to install/build this snapshot.
