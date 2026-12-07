# OmniSign SL – Phase 1 Database Inspection Report

**Inspection date:** 2026-12-06  
**Mode:** Read-only PostgreSQL catalog inspection  
**Database changes:** None  
**Application source changes:** None

## Executive Summary

The database was independently reached using the project’s `ml-api/.venv313` environment and the existing `ML_DATABASE_URL` configuration. The repository health check succeeded as `omnisign_ml_reader`; its read-only count query found five visible synthetic demo students (ST001–ST005).

The live database is PostgreSQL 17.11, database `postgres`, current schema `public`. Catalog inspection found 21 tables in `public`. The ML reader has effective `SELECT` only on `analytics_students` and `analytics_sessions`; it has no `SELECT`, `INSERT`, `UPDATE`, or `DELETE` on the other inspected public tables, including `profiles`, `practice_attempts`, `learning_progress`, and `analytics_predictions`. The reader cannot create objects in `public`.

The database already contains related Component 03 structures—`signs`, `practice_attempts`, `practice_session_logs`, `learning_progress`, `student_sign_progress`, and `analytics_predictions`—so a blanket creation of the roadmap tables would risk duplication. However, the current student identity models do not have a verified link to one another or to Supabase Auth.

**Critical access finding:** `anon` and `authenticated` have effective table-level SELECT/INSERT/UPDATE/DELETE privileges on most public tables. Several tables also have permissive RLS `ALL` policies for the `public` role with an unconditional predicate. Since `profiles` includes a `password_hash` column and `email_otps` includes an `otp_code` column, these policy/grant combinations need urgent review by the database owner. No table rows or credential values were queried.

**Migration recommendation:** Do not apply Component 03 migrations yet. First resolve the broad public-role grants/policies, verify the intended authentication mapping, and reconcile the existing practice/progress models.

## 1. Inspection Method and Safety

- Activated the project environment at `ml-api/.venv313`.
- Ran `python -m app.check_database`; it reported successful `SELECT 1` as `omnisign_ml_reader` and five visible synthetic demo students.
- Queried PostgreSQL catalogs and privilege functions inside a transaction explicitly set to `READ ONLY`.
- No learner/profile/auth rows were selected. The only record-derived aggregate was the health check’s count of visible synthetic students.
- Did not run seed scripts, write SQL, or any create/update/delete/migration statement.
- Did not print or include database URLs, passwords, tokens, or credential values.
- String literal defaults and string literals inside constraint/policy expressions are redacted in this report.

## 2. PostgreSQL and Schema Context

| Property | Live finding |
|---|---|
| Server version | PostgreSQL 17.11, 64-bit |
| Current database | `postgres` |
| Current schema | `public` |
| Search path | `"$user", public` |
| Current/session user | `omnisign_ml_reader` |
| Active role setting | `none` |
| Current-schema usage | `public` is usable; `public` CREATE privilege is false |

Nine non-system schemas were catalog-visible: `auth`, `extensions`, `graphql`, `graphql_public`, `pgbouncer`, `public`, `realtime`, `storage`, and `vault`. The reader has schema `USAGE` only on `public`; it has no `USAGE` on the other eight. Catalog visibility does not grant data access.

The catalog query found 71 non-system relations across these schemas. In `public`, it found 21 relations, all tables and no views. The two `extensions` views visible in catalog metadata are not usable by this role because it lacks schema `USAGE` there. Supabase-managed `auth` relations, including `auth.users`, are likewise not accessible for direct queries by this role.

## 3. Public Tables, Columns, Types, Nullability, and Defaults

All 21 public relations below were verified as tables. Column notation: `!` = `NOT NULL`; `?` = nullable. `—` means no explicit default. Text literal defaults are redacted; non-literal defaults such as `now()`, `gen_random_uuid()`, sequences, booleans, and numeric defaults are shown.

| Table | Live columns (`name type!/? [default]`) |
|---|---|
| `analytics_predictions` | `id uuid! [gen_random_uuid()]`; `student_code text!`; `session_id uuid!`; `predicted_next_session_accuracy double precision!`; `model_name text! [text literal redacted]`; `model_version text?`; `created_at timestamptz! [now()]` |
| `analytics_sessions` | `id uuid! [gen_random_uuid()]`; `student_code text!`; `session_number integer!`; `recorded_at timestamptz! [now()]`; `gesture_accuracy double precision!`; `attention_score double precision!`; `response_time double precision!`; `mistake_rate double precision!`; `looking_away_count integer! [0]`; `on_task_ratio double precision!`; `completion_rate double precision!`; `attempt_count integer!`; `accuracy_change double precision! [0]`; `attention_change double precision! [0]`; `response_time_change double precision! [0]`; `accuracy_rolling_3 double precision!`; `attention_rolling_3 double precision!`; `response_time_rolling_3 double precision!`; `data_source text! [text literal redacted]`; `created_at timestamptz! [now()]` |
| `analytics_students` | `id uuid! [gen_random_uuid()]`; `student_code text!`; `full_name text!`; `email text?`; `grade text?`; `data_source text! [text literal redacted]`; `created_at timestamptz! [now()]` |
| `email_otps` | `id bigint! [sequence]`; `email text!`; `otp_code varchar(6)!`; `purpose varchar(30)? [text literal redacted]`; `expires_at timestamptz!`; `is_used boolean? [false]`; `created_at timestamptz? [now()]` |
| `gaze_calibration_results` | `id uuid! [gen_random_uuid()]`; `session_id uuid!`; `model_name text!`; `calibration_type text!`; `accuracy double precision?`; `results_json jsonb?`; `created_at timestamptz? [now()]` |
| `gaze_images` | `id uuid! [gen_random_uuid()]`; `session_id uuid!`; `gaze_label text!`; `eye_side text!`; `storage_path text!`; `frame_number integer?`; `created_at timestamptz? [now()]` |
| `gaze_participants` | `id uuid! [gen_random_uuid()]`; `participant_code text!`; `created_at timestamptz? [now()]` |
| `gaze_sessions` | `id uuid! [gen_random_uuid()]`; `participant_id uuid!`; `session_type text!`; `session_date timestamptz? [now()]`; `status text? [text literal redacted]`; `created_at timestamptz? [now()]` |
| `glove_device_status` | `device_id text! [text literal redacted]`; `is_connected boolean? [false]`; `battery_level integer? [100]`; `current_mode text? [text literal redacted]`; `last_ping timestamptz? [now()]` |
| `glove_status` | `id bigint! [identity by default]`; `student_id text?`; `sign_id text?`; `accuracy numeric?`; `assistance_duration_ms numeric?`; `resistance_detected boolean? [false]`; `created_at timestamptz! [UTC timestamp expression]` |
| `learning_progress` | `id uuid! [gen_random_uuid()]`; `student_id uuid!`; `sign_id uuid!`; `status text! [text literal redacted]`; `best_score numeric(5,2)?`; `last_practiced_at timestamptz?` |
| `parent_students` | `id bigint! [sequence]`; `parent_unique_id varchar(50)!`; `student_unique_id varchar(50)!`; `created_at timestamptz? [now()]` |
| `practice_attempts` | `id uuid! [gen_random_uuid()]`; `student_id uuid!`; `sign_id uuid!`; `score numeric(5,2)?`; `feedback text?`; `hand_landmarks jsonb?`; `glove_data jsonb?`; `gaze_data jsonb?`; `recording_path text?`; `created_at timestamptz! [now()]` |
| `practice_session_logs` | `id integer! [sequence]`; `student_id text? [text literal redacted]`; `letter_id text!`; `letter_char text!`; `accuracy double precision!`; `session_duration_seconds integer!`; `assistance_time_ms integer!`; `muscle_state text? [text literal redacted]`; `created_at timestamptz? [now()]` |
| `profiles` | `id bigint! [sequence]`; `unique_id varchar(50)!`; `role varchar(20)!`; `full_name text!`; `email text?`; `mobile varchar(25)?`; `age integer?`; `school_code varchar(50)?`; `password_hash text?`; `is_verified boolean? [false]`; `created_at timestamptz? [now()]`; `updated_at timestamptz? [now()]` |
| `schools` | `id integer! [sequence]`; `school_code varchar(50)!`; `school_name text!`; `address text?`; `province text?`; `district text?`; `education_zone text?`; `educational_division text?`; `principal_name text?`; `phone varchar(50)?`; `created_at timestamptz? [now()]` |
| `sign_attempts` | `id bigint! [identity by default]`; `letter text!`; `predicted_letter text?`; `status text?`; `confidence numeric?`; `created_at timestamptz? [now()]` |
| `sign_reference_angles` | `id uuid! [gen_random_uuid()]`; `sign_id text!`; `sign_letter text!`; `thumb numeric!`; `index_finger numeric!`; `middle numeric!`; `ring numeric!`; `little numeric!`; `created_at timestamptz? [now()]` |
| `signs` | `id uuid! [gen_random_uuid()]`; `title text!`; `sinhala_label text?`; `category text?`; `difficulty text! [text literal redacted]`; `instruction_text text?`; `image_path text?`; `video_path text?`; `is_published boolean! [false]`; `created_at timestamptz! [now()]` |
| `student_profiles` | `student_id text! [text literal redacted]`; `student_name text? [text literal redacted]`; `grade text? [text literal redacted]`; `total_practice_seconds integer? [0]`; `total_stars integer? [0]`; `completed_letters_count integer? [0]`; `last_active timestamptz? [now()]` |
| `student_sign_progress` | `id integer! [sequence]`; `student_id text? [text literal redacted]`; `letter_id text!`; `letter_char text!`; `progress integer? [0]`; `stars integer? [0]`; `accuracy double precision? [0.0]`; `assistance_time_ms integer? [0]`; `updated_at timestamptz? [now()]` |

The ML reader can query rows only from `analytics_students` and `analytics_sessions`. The above definitions for other public tables are catalog metadata; their row contents were not accessed.

## 4. Primary Keys, Foreign Keys, Constraints, and Indexes

The public schema has **63 constraints**: 21 primary keys, 11 foreign keys, 11 unique constraints, and 20 check constraints. All listed constraints were validated in the catalog.

### Primary keys and notable unique constraints

- Every public table has a primary key.
- `analytics_students`: unique `student_code` and unique `email`.
- `analytics_sessions`: unique `(student_code, session_number)`.
- `profiles`: unique `unique_id` and `email`.
- `schools`: unique `school_code`.
- `learning_progress`: unique `(student_id, sign_id)`.
- `student_sign_progress`: unique `(student_id, letter_id)`.
- `parent_students`: unique `(parent_unique_id, student_unique_id)`.
- `gaze_participants`: unique `participant_code`.
- `gaze_images`: unique `storage_path`.

### Verified public foreign keys

- `analytics_sessions.student_code → analytics_students.student_code` (`ON DELETE CASCADE`).
- `analytics_predictions.student_code → analytics_students.student_code` (`ON DELETE CASCADE`).
- `analytics_predictions.session_id → analytics_sessions.id` (`ON DELETE CASCADE`).
- `learning_progress.sign_id → signs.id` (`ON DELETE CASCADE`).
- `practice_attempts.sign_id → signs.id` (`ON DELETE CASCADE`).
- `gaze_sessions.participant_id → gaze_participants.id`.
- `gaze_calibration_results.session_id → gaze_sessions.id`.
- `gaze_images.session_id → gaze_sessions.id`.
- `parent_students.parent_unique_id → profiles.unique_id` (`ON DELETE CASCADE`).
- `parent_students.student_unique_id → profiles.unique_id` (`ON DELETE CASCADE`).
- `profiles.school_code → schools.school_code` (`ON UPDATE CASCADE ON DELETE SET NULL`).

There is **no public foreign key** linking `profiles`, `student_profiles`, `analytics_students`, `practice_attempts.student_id`, `learning_progress.student_id`, `practice_session_logs.student_id`, or `student_sign_progress.student_id` to `auth.users`. There is also no FK from the analytics student records to the profile/student profile records.

Notable validated checks include analytics metric bounds, positive analytics session numbers, nonnegative attempts/response time, allowed data-source values, the profile role check, gaze score/calibration bounds, and gaze/session state checks. Literal values within checks are not reproduced here.

### Indexes

The catalog lists 34 public indexes. In addition to primary-key/unique indexes, notable lookup indexes are:

- `idx_analytics_sessions_student_time (student_code, session_number DESC)`
- `idx_analytics_predictions_student_time (student_code, created_at DESC)`

Other verified indexes correspond to the unique constraints listed above. No sign-level attempt-history index was found on `practice_attempts` or `student_sign_progress` beyond their primary/unique indexes.

## 5. RLS Policies and Permissions

### Current reader role

Live effective privilege checks for `omnisign_ml_reader` show:

| Tables | SELECT | INSERT | UPDATE | DELETE |
|---|---:|---:|---:|---:|
| `analytics_students`, `analytics_sessions` | Yes | No | No | No |
| Other 19 public tables, including `analytics_predictions`, `profiles`, `signs`, practice and progress tables | No | No | No | No |

The reader is a login role, is not a superuser, cannot create roles or databases, has no replication or `BYPASSRLS` privilege, and has no schema `CREATE` privilege. No membership in another role was reported by the membership query. The role’s non-inheriting configuration and effective privileges were checked separately; the effective SELECT grants above are the relevant result.

For `analytics_students` and `analytics_sessions`, catalog policies allow the reader/seed roles to read only synthetic rows for the five demo codes. The seed role has separate INSERT privileges; the reader does not. `analytics_predictions` has RLS enabled but no reader privilege, so the ML reader cannot inspect it.

### RLS state

- All 21 public tables have RLS enabled **except `sign_reference_angles`**.
- `FORCE ROW LEVEL SECURITY` is false for all inspected public tables.
- Sixteen public RLS policies were present.
- Current `omnisign_ml_reader` is not a superuser and does not have `BYPASSRLS`.

Notable policies:

| Table | Policy behavior observed |
|---|---|
| `analytics_students`, `analytics_sessions` | Reader/seed SELECT is limited to synthetic demo records; seed INSERT policies are also present. |
| `learning_progress` | Authenticated INSERT/SELECT/UPDATE policies compare `student_id` to `auth.uid()`. No DELETE policy was listed. |
| `practice_attempts` | Authenticated INSERT/SELECT policies compare `student_id` to `auth.uid()`. No UPDATE/DELETE policy was listed. |
| `signs` | Authenticated SELECT policy limits rows to published signs. |
| `sign_attempts` | Anon INSERT and SELECT policies have unconditional predicates. |
| `profiles`, `email_otps`, `parent_students`, `schools` | `ALL` policies apply to role `public` with an unconditional `USING` predicate. |

### High-priority grant and policy risk

Effective privilege checks for the Supabase client roles `anon` and `authenticated` returned SELECT, INSERT, UPDATE, and DELETE privileges on the inspected public tables other than the synthetic analytics tables and `analytics_predictions`. On those analytics tables, the client roles have no such privileges.

The broad client-role grants combine with unconditional `public`-role `ALL` policies on `profiles`, `email_otps`, `parent_students`, and `schools`. This is a serious access-control concern if those tables are exposed through the Supabase Data API. `profiles` contains columns named `password_hash` and contact/profile fields; `email_otps` contains `otp_code`. **No values from either table were read.**

`sign_reference_angles` is more concerning: RLS is disabled while `anon` and `authenticated` have effective CRUD table privileges. The catalog also shows broad client-role grants on other public tables; where RLS is enabled, actual row operations depend on matching policies. This report does not test the Supabase HTTP API or attempt any access.

**Action:** Have the database owner urgently review the Data API exposure, effective grants, and RLS policies. Do not apply changes as part of this inspection. This finding is separate from the Component 03 schema migration work.

## 6. Student Authentication and Identity Mapping

### Verified database structures

- `auth.users` and `auth.identities` are present in catalog metadata. The `auth.users.id` column is UUID; `auth.identities.user_id` is UUID and has an internal FK to `auth.users(id)`.
- The reader has no `USAGE` on schema `auth` and no effective SELECT on `auth.users`. No authentication rows were read.
- `public.profiles.id` is a `bigint` sequence-backed primary key. `profiles.unique_id` is a unique `varchar(50)`. The table has `role`, contact/profile fields, and a nullable `password_hash` column. It has a school FK but no FK to `auth.users`.
- `public.student_profiles.student_id` is a text primary key, with no FK to `profiles`, `auth.users`, or `analytics_students`.
- `public.analytics_students.id` is UUID primary key; `student_code` is unique text. It has no FK to `profiles`, `student_profiles`, or `auth.users`.
- `practice_attempts.student_id` is UUID and `learning_progress.student_id` is UUID. Their RLS policies compare these fields with `auth.uid()`, suggesting an intended UUID identity convention, but neither column has an FK to `auth.users`.
- `practice_session_logs.student_id`, `student_sign_progress.student_id`, and `glove_status.student_id` are text fields with no verified FK to a canonical student record. `parent_students` links parent/student `unique_id` values to `profiles.unique_id`.

### Mapping conclusion

There is **no verified database-enforced mapping** from authenticated `auth.users.id` to `profiles`, `student_profiles`, or `analytics_students.student_code`. The RLS policies suggest that `practice_attempts.student_id` and `learning_progress.student_id` are intended to equal `auth.uid()`, but this is not enforced by a foreign key and row values were not inspected.

Therefore:

- Do not assume `student_code` is an authentication ID.
- Do not join Component 03 analytics to profiles by email or name without a verified, approved mapping.
- Confirm with the authentication owner which login flow is authoritative. The live schema contains both Supabase Auth structures and a separate `profiles` table with a password-hash column, while the repository UI/API still hardcodes `ST001` and does not implement a verified auth flow.
- The repository migration comment describing `profiles` as `auth.users`-linked conflicts with the live catalog: no FK from `profiles` to `auth.users` was found, and `profiles.id` is `bigint`, not UUID.

## 7. Existing Component 03-Related Structures

| Proposed concept | Live finding | Assessment |
|---|---|---|
| `students` | No table with this exact name. Related tables: `profiles`, `student_profiles`, `analytics_students`. They use distinct ID types and have no common FK path. | **Partially represented; identity conflict unresolved.** |
| `sign_catalog` | No table with this exact name. `signs` contains sign-like lesson metadata; `sign_reference_angles` stores reference finger values. | **Partially represented by `signs`; role and data quality require review.** |
| `lesson_catalog` | No table with this exact name. `signs` includes title, Sinhala label, category, difficulty, instructions and publication status. | **Partially represented by `signs`.** |
| `lesson_media` | No table with this exact name. `signs.image_path` and `signs.video_path` exist. | **Partially represented as path columns; no normalized media mapping.** |
| `practice_sessions` | No table with this exact name. `practice_session_logs` and `gaze_sessions` exist, but have different semantics and no common student-session FK contract. | **No canonical practice-session table.** |
| `sign_practice_results` | No table with this exact name. Related data exists in `practice_attempts`, `practice_session_logs`, and `sign_attempts`. | **Partially represented, but split across incompatible models.** |
| `learning_progress` | Exact table exists, with UUID `student_id`, UUID `sign_id`, status, best score and last-practiced time. `student_sign_progress` also exists for text letter IDs and score/progress fields. | **Verified existing, but duplicate progress models need reconciliation.** |
| `lesson_recommendations` | No table found in public relation inventory. | **Not present.** |
| `ml_prediction_history` | No table with this name. `analytics_predictions` exists and stores the next-session accuracy prediction. | **Partially represented by `analytics_predictions`.** |

The current FastAPI implementation still reads only `analytics_students` and `analytics_sessions`; live existence of other tables does not mean Component 03 frontend/API flows use them.

## 8. Analytics and Practice Table Details

### `analytics_students`

- Columns: `id uuid`, `student_code text`, `full_name text`, `email text?`, `grade text?`, `data_source text`, `created_at timestamptz`.
- PK: `id`.
- Unique: `student_code`, `email`.
- RLS enabled; reader SELECT only; synthetic-only policy for the five demo codes.

### `analytics_sessions`

- Columns: `id uuid`, `student_code text`, `session_number integer`, `recorded_at timestamptz`, the fourteen model fields, `data_source text`, `created_at timestamptz`.
- PK: `id`.
- FK: `student_code → analytics_students.student_code`.
- Unique: `(student_code, session_number)`.
- Checks constrain metric ranges and counts.
- RLS enabled; reader SELECT only; synthetic-only policy for the five demo codes.

### `analytics_predictions`

- Columns: `id uuid`, `student_code text`, `session_id uuid`, `predicted_next_session_accuracy double precision`, `model_name text`, `model_version text?`, `created_at timestamptz`.
- PK: `id`.
- FKs to `analytics_students.student_code` and `analytics_sessions.id`, both cascading on delete.
- Prediction check bounds the prediction between 0 and 100.
- RLS enabled, but the reader has no table privileges; the current API does not write predictions.

### Existing practice/sign data

- `practice_attempts`: UUID student/sign references and score/feedback fields plus JSONB hand, glove, and gaze data; only `sign_id → signs.id` is enforced. `student_id` has no FK.
- `practice_session_logs`: letter, accuracy, duration and assistance-time fields; `student_id` is nullable text and has no FK.
- `sign_attempts`: predicted/current letter, status and confidence; no student/session FK.
- `student_sign_progress`: text student and letter IDs, progress/stars/accuracy; a unique `(student_id, letter_id)` constraint exists, but no FK to canonical students or signs.
- `learning_progress`: UUID student/sign IDs and status/best score/last-practiced fields; sign FK exists, student FK does not.

## 9. FastAPI and Node API Ownership

- FastAPI remains the current Component 03 API as instructed. Its current database reader path is `AnalyticsRepository` in `ml-api/app/database.py`; `ml-api/app/main.py` exposes health and the synthetic student dashboard endpoint.
- The Node backend remains a starter: `backend/src/app.ts` returns a static message, and `backend/src/server.ts` prints it. No overlapping functional Component 03 API route was found.
- No duplicate authentication should be introduced. Before adding authenticated API behavior, identify the project’s actual existing login provider and its identity contract; repository source currently hardcodes `ST001`.
- Do not change Smart Glove or other team members’ modules. Existing glove-related tables are inventoried only; their operational integration is outside this inspection.

## 10. Repository Documentation Versus Live Findings

- `ml-api/app/database.py` assumptions for `analytics_students` and `analytics_sessions` are now confirmed live, including their key join and synthetic data model.
- `analytics_predictions` exists live despite the previous report being unable to verify it. It is not currently writable/readable by the ML reader.
- The previous report’s inability to verify the database was due to using the wrong Python environment. The project `.venv313` allowed the read-only inspection.
- [ml-api/sql/review_before_apply.sql](./ml-api/sql/review_before_apply.sql) remains review-only; some proposed role/policy behavior resembles live state, but it is not evidence that the file itself was applied.
- [database/supabase/20261022_teacher_login.sql](./database/supabase/20261022_teacher_login.sql) is a manual proposal. Its comment about an `auth.users`-linked `profiles` table does not match the live FK inventory.
- [docs/architecture.md](./docs/architecture.md) describes Firestore, while the live PostgreSQL database contains Component 03 analytics and other public application tables. PostgreSQL is the confirmed database choice for Component 03 per the current project direction.

## 11. Risks and Blockers

1. **High-priority permissions/RLS risk:** Broad `anon`/`authenticated` grants and unconditional public policies affect sensitive tables. Database owner review should precede further application exposure.
2. **Identity mapping is unresolved:** Profiles, student profiles, analytics students, practice records and auth users use different ID shapes without a common FK path.
3. **Duplicate practice/progress structures:** Multiple existing tables encode practice and progress in different ways; choose and document authoritative tables before adding more.
4. **No practice-session parent:** Existing log/result tables do not establish the proposed session lifecycle or session association contract.
5. **Current ML reader is read-only and narrow:** It cannot read or write most Component 03-related tables and cannot create schema objects.
6. **No direct access to `auth` schema:** Reader can see limited catalog metadata but cannot inspect auth rows or use `auth.users` as an ordinary query source.
7. **Mixed provenance:** Analytics tables are synthetic-only; other practice/progress tables do not expose an equivalent, verified provenance contract in their inspected columns.
8. **Potential default misattribution:** Some student-ID text columns have literal defaults rather than required identity associations. Defaults were redacted, and no records were queried.

## 12. Recommended Next Step and Migration Readiness

1. Have the database owner review and secure public-role grants and policies, especially `profiles`, `email_otps`, `parent_students`, `schools`, and `sign_reference_angles`. Do not modify them as part of this inspection.
2. Confirm the authoritative login provider and define a stable mapping from its authenticated user ID to the chosen student record. Do not use `student_code` as the auth ID without an explicit mapping.
3. Select canonical practice-session, sign-result and progress structures. Evaluate whether existing tables can be safely evolved or whether a new normalized set is justified.
4. Define provenance and ownership rules for synthetic versus real practice data.
5. Draft migrations only after the above decisions, with reviewed RLS policies, least-privilege grants, rollback strategy, and compatibility checks. The current reader cannot apply migrations because it has no schema CREATE privilege.

**Final recommendation:** The database is reachable and contains substantial existing application and Component 03-related schema, but it is **not ready for Component 03 migrations**. Resolve the access-control findings and identity/table-model conflicts first. No database or application data was changed during this inspection.
