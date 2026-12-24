# Saviour Ayush Hospital — Reception Workspace V2.1.1

A mobile-friendly shared reception workspace with two hosting paths:

- **Cloudflare Workers + D1 + optional R2** — primary deployment; keeps the current Cloudflare test Worker and database.
- **Koyeb + MongoDB** — optional independent Node.js/Docker deployment; it does not depend on Cloudflare to serve the app.

The two hosts run the same browser app and expose the same reception API shape. They use separate databases; data is not mirrored automatically between Cloudflare and Koyeb.

> **Deployment status:** This package is based on the uploaded V2.0.1 repository and contains the V2.1.1 patient and communication upgrade. It has not been pushed to GitHub or deployed automatically. The `wrangler.toml` is prefilled for the isolated V2 test Worker and its existing test D1 database. It does not reference the old V1.1 database.

## Features in V2.1.1

### V2.1.1 add-patient workflow

- Five required fields remain unchanged. Optional Area / city and Reception note fields are available.
- Existing patient lookup fills the saved area / city when a family member is selected.
- WhatsApp-after-save is enabled by default and offers a template selector. The editable composer opens after a successful save. The receptionist still manually opens WhatsApp and presses Send.
- No additional D1 migration is required for this patch.

- Shared patient visit register, separate staff accounts, branch settings and follow-up workflow. The normal registration form asks only for patient name, mobile number, visit date, purpose and branch.
- A dedicated Patients directory with mobile-number-first search, separate family profiles, profile editing, linked visit history, administrator archive/restore and exact-name-confirmed permanent deletion. A phone number is **not unique**: family members sharing a number remain separate people.
- Separate appointment calendar and follow-up reminders. Birthday and anniversary fields remain in the database only for backward compatibility; they are not requested or shown in the normal reception workflow.
- Reception diary for shared administrative tasks and call-backs.
- Editable WhatsApp message composer, template create/edit/duplicate/archive and manual message handoff. Staff can preview, edit, copy and open WhatsApp; messages are never silently sent.
- Campaign drafts for all opted-in profiles or selected profiles. Recipient preview excludes people without marketing consent and deduplicates shared phone numbers. Recipient CSV and campaign history are available.
- Media library for JPG, PNG and WEBP hospital assets. Cloudflare media uploads require a private R2 binding and remain disabled in the current no-R2 setup; the Koyeb option stores small uploaded images in MongoDB documents.
- Reports for monthly, branch-wise and purpose-wise visits, unique profiles, returning profiles and marketing opt-ins.
- Editable visit records, administrator-only reversible visit/profile archiving and restore, exact-name-confirmed profile deletion, audit history, CSV export, full JSON snapshot export and restore/import utilities.
- Cloudflare D1 and Koyeb/MongoDB deployment files, Dockerfile, health check and setup notes.

- Branch settings now support separate Google Maps directions and Google review links. The review-request template uses `{reviewLink}`.

## WhatsApp limits — please read

The app **does not silently send WhatsApp messages**. A prefilled individual message opens WhatsApp for staff to review and send. Campaigns create a consent-filtered recipient list, preview it, and export it for a manual workflow. The app does not claim to send a true bulk broadcast.

Automated messages or official campaign delivery require WhatsApp Business Platform access, verified business setup, approved templates where required, opt-in handling, credentials stored as secrets and provider review. No WhatsApp tokens are included in this repository. Uploaded treatment/festival images are stored in the media library; staff still attach or share them through the approved WhatsApp workflow.

## Patient privacy and scope

This is a **reception/enquiry tool, not a certified hospital information system**. Keep entries limited to contact, visit, appointment and administrative follow-up data. Do not store diagnoses, prescriptions, clinical notes, identity documents or detailed medical histories. Marketing consent defaults to off; only explicit opt-ins appear in campaign previews. Birthday and anniversary data is not collected in the normal reception workflow. Staff should use individual accounts and sign out on shared devices.

Full database snapshots contain patient information and password hashes. Keep backups in private storage, do not commit snapshots to GitHub, and restrict backup download access to administrators.

---

# Option A — Cloudflare Workers + D1

## 1. Existing Cloudflare V2 test deployment (current configuration)

The included `wrangler.toml` is prefilled for the already-created V2 test deployment:

- Worker: `saviour-ayush-hospital-v2-0`
- D1 database: `saviour-reception-db-v2`
- D1 ID: `a1608731-5090-4f17-9f74-a1d6700fa675`

Do not replace this with your old V1.1 database. For the current V2.0.1 deployment, first take a private JSON backup and then apply migration `0004_professional_patient_messages.sql` exactly once as described in section 2.2. Commit the updated files to the connected GitHub `main` branch to trigger Cloudflare's automatic deployment. The existing `JWT_SECRET` and `SETUP_KEY` should remain configured as Worker secrets and should not be pasted into GitHub.

For a completely new Cloudflare environment, create a new D1 database, use `schema.sql` once, update the D1 name/ID in `wrangler.toml`, configure the two secrets, and deploy with `npm run deploy`.

## Historical upgrade notes for older installations

**Do not run `schema.sql` against the existing live database.** It is the clean-install schema. The existing database requires the one-time additive migration:

1. Before changing anything, sign in as admin and download both `/api/export.csv` and `/api/export/backup.json`. Keep the JSON file private; it contains full records and password hashes.
2. Make sure you have a separate recovery copy and that you know the current Worker name and current D1 database name/ID from the Cloudflare dashboard.
3. In a copy of this project, change `wrangler.toml` to use the **existing Worker name and existing D1 database binding/ID**. Do not use the placeholder or the V2 test database for this production upgrade.
4. Run the migration **once only** against the existing database:

   ```bash
   npx wrangler d1 execute EXISTING_DATABASE_NAME --remote --file=./migrations/0002_v2.sql
   ```

5. Verify that the `settings` table contains `v2_migration = 0002_v2` and that the original users, staff, settings, messages and patient rows are still present.
6. Deploy the V2 Worker to the same production Worker only after the migration succeeds. Do not create a new admin account or run `schema.sql` on that database.

The migration adds V2 tables and a nullable `patients.profile_id`. It gives each historic V1.1 visit its own profile and links that visit to the profile. It intentionally **does not auto-merge people sharing a phone number**. Reception staff can reconcile matching profiles carefully over time. It does not delete, truncate or recreate existing user or visit rows. Run it once; SQLite `ALTER TABLE ADD COLUMN` is not a repeatable migration step.

### Historical: upgrade V2.0 to V2.0.1

This release adds reversible visit archiving metadata. Before deployment, download `/api/export/backup.json` as the administrator and keep it private. Then run this migration exactly once against the existing V2 D1 database:

```bash
npx wrangler d1 execute saviour-reception-db-v2 --remote --file=./migrations/0003_visit_edit_archive.sql
```

Do **not** rerun `schema.sql` on an existing database. Do **not** run `0002_v2.sql` against the V2 database. The new migration only adds `archived_at`, `archived_by`, `archive_reason`, and an index; it preserves all existing accounts and visit data.

Visit edit access is available to signed-in staff. Archiving and restoring are admin-only and reversible. Archived records disappear from the normal register and reports; they remain in the full JSON backup.

### Current: upgrade V2.0.1 to V2.1.1

This is the required one-time migration for the existing Cloudflare V2.0.1 test database. It adds patient-profile archive fields and seeds the Google review message template. It does not recreate tables or replace existing patient, visit, staff or settings rows.

1. Sign in as administrator and download the full JSON backup. Store it privately.
2. Confirm the D1 database is the existing `saviour-reception-db-v2` database and that migration `0003_visit_edit_archive.sql` has already been applied.
3. Apply `migrations/0004_professional_patient_messages.sql` exactly once:

   ```bash
   npm run db:migrate:v4
   ```

   Or paste the migration file into the D1 Console for `saviour-reception-db-v2` and run it once.
4. Deploy the updated project. Keep the existing Worker name, D1 database ID, `JWT_SECRET` and `SETUP_KEY`.
5. Test with fictional records: mobile-number lookup, family members sharing a number, profile edit, archive/restore, confirmed permanent delete, message template editing, WhatsApp composer, Maps and review links. Profile deletion is administrator-only and requires typing the patient's exact name; archiving is the safer reversible option.

**Do not run `schema.sql`, `0002_v2.sql` or `0003_visit_edit_archive.sql` again on the existing V2.0.1 database. Do not run migration 0004 twice**; SQLite `ALTER TABLE ADD COLUMN` is not repeatable. New installations should use `schema.sql` and should not run migration 0004.

## 3. Optional private R2 storage

The current deployment does not have R2 configured. Media uploads and automatic object-storage backups remain disabled on Cloudflare. This is intentional: the app displays a clear notice and the admin can download a full JSON backup without R2. If a storage provider is configured in a future release, use private object storage bindings only.

To enable R2 in a future deployment, create private Standard buckets:

- `saviour-ayush-media` — hospital photos/posters.
- `saviour-ayush-backups` — private database snapshots.

Uncomment the two `[[r2_buckets]]` entries in `wrangler.toml` and set the matching bucket names. Bind them exactly as `MEDIA` and `BACKUPS`. Keep the buckets private; media is served through authenticated API routes.

A daily backup Cron Trigger is configured for **08:00 India time**. When a private `BACKUPS` R2 binding is configured, the scheduled Worker stores database snapshots and applies a 45-day retention policy. In the current no-R2 deployment, the scheduled job safely skips object-storage backups. Use the administrator-only **Download full JSON backup** action in Settings for manual backups. JSON snapshots include patient data and password hashes; keep them private. Snapshots do not include files stored in a separate `MEDIA` bucket.

Cloudflare plan limits and storage pricing can change. Check the official documentation before enabling any paid storage or relying on free-tier capacity:

- <https://developers.cloudflare.com/workers/platform/limits/>
- <https://developers.cloudflare.com/d1/platform/pricing/>
- <https://developers.cloudflare.com/r2/pricing/>

Large backups, large datasets or intensive searches may exceed Free CPU/query allowances. Test a backup and restore with a copy of the database before relying on it for production recovery.

## Local preview

```bash
npm install
npm run dev
```

For a local D1 database, run `npx wrangler d1 execute saviour-reception-db-v2 --local --file=./schema.sql`.

---

# Option B — Koyeb + MongoDB Atlas

This option runs the Node.js server in the root `Dockerfile` and stores application records in MongoDB. Create a separate MongoDB database; it is not the same database as Cloudflare D1.

## 1. Prepare MongoDB Atlas

1. Create a MongoDB Atlas cluster and database user.
2. Configure the Atlas network access list to allow connections from your Koyeb service. Avoid opening the database to the entire internet unless you explicitly accept that risk; use the narrowest network policy supported by your plan/setup.
3. Copy the MongoDB connection string. URL-encode special characters in the database password.

## 2. Deploy on Koyeb

1. Push this project to a GitHub repository.
2. In Koyeb, create a **Web Service** and choose GitHub as the source.
3. Select this repository and choose the **Dockerfile** builder at the repository root.
4. Expose port `8000` and set the health check path to `/api/health`.
5. Add these environment variables in Koyeb's Environment variables / Secrets area:
   - `MONGODB_URI` — Atlas connection string.
   - `MONGODB_DATABASE` — for example `saviour_ayush_hospital`.
   - `JWT_SECRET` — random secret, at least 32 characters.
   - `SETUP_KEY` — separate random one-time setup key, at least 24 characters.
   - `NODE_ENV` — `production`.
   - `PORT` — `8000` (Koyeb also supplies a `PORT` variable).
6. Deploy. Open the Koyeb service URL, check `/api/health`, then complete the app's first-admin setup.
7. Add staff accounts and test with fictional data.

Koyeb's Git-based deployment can rebuild/redeploy when new commits are pushed to the connected production branch. Follow Koyeb's current docs if the dashboard labels change:

- <https://www.koyeb.com/docs/build-and-deploy/deploy-with-git>
- <https://www.koyeb.com/docs/build-and-deploy/environment-variables>
- <https://www.koyeb.com/docs/integrations/databases/mongodb-atlas>

## Optional Koyeb backups

The Koyeb server supports a daily 08:00 Asia/Kolkata snapshot to an S3-compatible bucket such as Cloudflare R2, and attempts to retain the latest 45 days of snapshots. Add these environment variables:

- `BACKUP_S3_ENDPOINT` — `https://ACCOUNT_ID.r2.cloudflarestorage.com`
- `BACKUP_BUCKET` — private bucket name.
- `BACKUP_REGION` — `auto` for R2.
- `BACKUP_ACCESS_KEY_ID` and `BACKUP_SECRET_ACCESS_KEY` — dedicated R2 API token values stored as Koyeb secrets.

Without all backup settings, the Koyeb app will run but automatic object-storage backups are not enabled. The full JSON export endpoint remains available to administrators.

## Move a V2.0 snapshot from Cloudflare to Koyeb

1. Apply the V2 migration to Cloudflare first.
2. As admin, download `/api/export/backup.json` and keep it private.
3. Set `MONGODB_URI` in your local terminal environment (or provide it as the second command argument). Then run:

   ```bash
   node koyeb/import-d1-snapshot.mjs ./saviour-ayush-cloudflare-snapshot.json "$MONGODB_URI" saviour_ayush_hospital
   ```

4. The importer performs a merge/upsert. It does not delete existing MongoDB records. Verify users, visits, profiles, branches, messages, appointments and campaigns before changing staff to the Koyeb URL.
5. Cloudflare R2 media objects are stored separately from the D1 JSON snapshot. Re-upload the media files in the Koyeb Media Library or copy them with a separate object-storage migration before expecting those images to render there.

Do not run Cloudflare and Koyeb as two independent reception systems with staff entering data on both. They do not sync writes. Choose one active hospital URL, and switch only after a verified migration.

---

# Backup and restore utilities

## Full Cloudflare JSON export

Admin-only endpoint: `/api/export/backup.json`. The file contains all V2 database tables. It may contain password hashes and patient contact details; store it encrypted/private and never attach it to GitHub issues or public chats.

## Restore a V2 JSON snapshot to D1

The script performs a primary-key `INSERT ... ON CONFLICT DO UPDATE` merge into the target D1 database. It does **not** delete newer rows that are absent from the snapshot or replace parent rows (such as staff accounts) in a way that can break foreign-key references. Run it against a test database first:

```bash
node scripts/restore-d1-backup.mjs ./saviour-ayush-cloudflare-snapshot.json saviour-reception-db-v2 --remote
```

Use `--local` for a local Wrangler D1 database. Confirm the target database name carefully; this is an administrative recovery operation.

## MongoDB snapshot import

`koyeb/import-d1-snapshot.mjs` reads a V2 JSON export and merges documents into MongoDB. It does not erase existing documents.

---

# Repository map

- `public/` — responsive reception interface, PWA shell, styles and icons.
- `src/index.js` — Cloudflare Workers API, D1 queries, auth, R2 media and backups.
- `schema.sql` — full V2 schema for a brand-new database.
- `migrations/0002_v2.sql` — one-time additive V1.1-to-V2 migration for the existing database.
- `migrations/0004_professional_patient_messages.sql` — one-time V2.0.1-to-V2.1.1 profile archive and Google review-template migration.
- `wrangler.toml` — safe separate Cloudflare deployment placeholder.
- `Dockerfile` — Koyeb container entry point.
- `koyeb/server.js` — Node.js/Express/MongoDB implementation.
- `koyeb/import-d1-snapshot.mjs` — import a Cloudflare JSON snapshot into MongoDB.
- `scripts/restore-d1-backup.mjs` — merge a JSON snapshot into D1.

## Checks

Run `npm run check` to perform JavaScript syntax checks. This is not a substitute for integration testing against test D1/R2 and MongoDB accounts. Before using real reception records, test login, password changes, staff permissions, profile matching, shared family numbers, visit editing, admin archive/restore, history, consent withdrawal, campaigns, appointments, CSV export and JSON backup/restore with fictional data. Test media upload only when a storage provider is configured.
