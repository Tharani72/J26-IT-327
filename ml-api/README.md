# OmniSign SL Component 03 ML API

Separate FastAPI service for the checked-in Linear Regression artifact. It validates the exact 14-feature order at startup and reads synthetic analytics through a dedicated database reader role. The model was trained on synthetic data; real-world validation has not been performed. Predictions are calculated on demand and are not written to the database.

## Local prototype

1. Create a Python virtual environment and install `requirements.txt`.
2. Copy `.env.example` to `.env` and set `ML_DATABASE_URL` to a dedicated `omnisign_ml_reader` connection. Set `SEED_DATABASE_URL` only when intentionally running the separately reviewed seed utility.
3. Start the API from this directory: `uvicorn app.main:app --reload --port 8000`.
4. Start the Vite app from `frontend/`. Its development proxy forwards `/api` to this service.

The prototype has no login or session flow. `GET /api/student/dashboard?studentId=ST001` is unauthenticated and accepts only the fixed synthetic demo allowlist (`ST001`–`ST005`). The API validates the student and every returned session as synthetic before generating a prediction. This endpoint is for local prototype data only; do not expose it to real student records or deploy it as a production endpoint without shared authentication and role-based authorization.

The service can start without a database URL so `/api/health` can report model-load status. Dashboard requests return a data-unavailable response until a reader connection is configured.

## Database safety

No SQL is applied automatically. `sql/review_before_apply.sql` is a proposal for human review, including the dedicated read-only runtime role and synthetic-only row-level policies. The API must use `omnisign_ml_reader`, never `service_role` or `postgres`. Review effective grants, role memberships, and RLS settings before applying any SQL. The prototype does not write prediction rows.

Running `python seed_demo_data.py` performs a dry run. Only `python seed_demo_data.py --apply` attempts to insert missing synthetic students and sessions using a separately reviewed seed-role connection. It does not update or delete existing data, does not include real student rows, and does not write `analytics_predictions`.

The fixture contains the first five synthetic sessions for ST001–ST005 from the local Component 03 workbook. Feature engineering follows the Day 14 notebook: mistake rate is clipped to `[0,1]`, on-task ratio remains a fraction, deltas use the prior session, and rolling means use up to the current and two preceding sessions. The UI converts fraction units at its data boundary.

## API behavior

- `GET /api/health`: reports service/model load status.
- `GET /api/student/dashboard?studentId=ST001`: reads allowlisted synthetic sessions and returns session metrics plus an on-demand next-session accuracy prediction.

The prediction response includes raw and bounded values, artifact SHA-256 version, generation time, source session, and `persisted=false`. Treat predictions as supportive indicators only; the artifact metadata states real-world validation has not been performed.

## Tests

Run `python -m pytest` from `ml-api/`. Tests load the actual artifact, verify feature order, exercise synthetic-only access and prediction behavior, verify feature formulas and fraction units, and check conflict-safe seed planning. They do not connect to Supabase or perform database writes.
