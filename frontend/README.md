# Frontend

Shared React + TypeScript web application. Each owner works inside their allocated feature folder.

## Local development

Use Node.js 20.19+ (20.x) or 22.12+; DEV-001 was verified with Node.js 24.13.1 and npm 11.8.0.
From `frontend/`:

```sh
npm install
npm run dev
npm run typecheck
npm run build
npm run preview
```

On Windows, use `npm.cmd` if PowerShell execution policy blocks `npm.ps1`.
The development URL is printed by Vite (normally `http://localhost:5173`).
Build output goes to `dist/`; both `dist/` and `node_modules/` are ignored by Git.
Use `npm ci` for repeatable installs from the committed lockfile.

## Component 04

Future gaze development belongs in `src/features/gaze-interaction/`.
DEV-001 only prepares the shared frontend tooling. The existing application
starter serves as the smoke test; no gaze runtime or WebGazer dependency is included.
