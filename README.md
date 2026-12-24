# Saviour Ayush Hospital — Reception Workspace V2.0

A mobile-friendly shared reception workspace with two hosting paths:

- **Cloudflare Workers + D1 + optional R2** — recommended when keeping the current Cloudflare deployment.
- **Koyeb + MongoDB** — an alternate Node.js/Docker deployment, with MongoDB Atlas and optional R2-compatible backups.

The two hosts run the same browser app and expose the same reception API shape. They use separate databases; data is not mirrored automatically between Cloudflare and Koyeb.

> **Deployment status:** This is the V2.0 source package. It has not been deployed to the live hospital URL and it does not create or push a GitHub repository by itself. Use the ZIP contents in a GitHub repository, test with fictional records, and then perform the controlled database migration below. The current live Worker and D1 database are not referenced by this starter configuration.

## V2.0 features in this source package

- Shared patient visit register, existing staff login model, separate staff accounts, branch settings and follow-up workflow.
- Patient Connect profiles, phone-number matching and visit history. A phone number is **not unique**: where a family shares a phone, reception staff can select the correct profile or create a separate person.
- Optional birthday and anniversary dates, calendar view, appointment creation and follow-up reminders.
- Reception diary for shared administrative tasks and call-backs.
- WhatsApp message templates and manual message handoff.
- Campaign drafts for all opted-in profiles, selected profiles, or upcoming birthdays. Recipient preview excludes people without marketing consent and deduplicates shared phone numbers. Recipient CSV and campaign history are available.
- Media library for JPG, PNG and WEBP hospital assets. Cloudflare stores image objects in a private R2 bucket; the Koyeb option stores small uploaded images in MongoDB documents.
- Reports for monthly, branch-wise and purpose-wise visits, unique profiles, returning profiles and marketing opt-ins.
- Administrative activity history, CSV export, full JSON snapshot export, scheduled backup hooks and restore/import utilities.
- Cloudflare D1 and Koyeb/MongoDB deployment files, Dockerfile, health check and setup notes.

## WhatsApp limits — please read

The app **does not silently send WhatsApp messages**. A prefilled individual message opens WhatsApp for staff to review and send. Campaigns create a consent-filtered recipient list, preview it, and export it for a manual workflow. The app does not claim to send a true bulk broadcast.

Automated messages or official campaign delivery require WhatsApp Business Platform access, verified business setup, approved templates where required, opt-in handling, credentials stored as secrets and provider review. No WhatsApp tokens are included in this repository. Uploaded treatment/festival images are stored in the media library; staff still attach or share them through the approved WhatsApp workflow.

## Patient privacy and scope

This is a **reception/enquiry tool, not a certified hospital information system**. Keep entries limited to contact, visit, appointment and administrative follow-up data. Do not store diagnoses, prescriptions, clinical notes, identity documents or detailed medical histories. Ask permission before recording birthday/anniversary details. Marketing consent defaults to off; only explicit opt-ins appear in campaign previews. Staff should use individual accounts and sign out on shared devices.

Full database snapshots contain patient information and password hashes. Keep backups in private storage, do not commit snapshots to GitHub, and restrict backup download access to administrators.

---

# Option A — Cloudflare Workers + D1

## 1. Create a separate test deployment first

1. Create a new private GitHub repository and upload the contents of this ZIP.
2. Install Node.js 20 or later.
3. In the project folder, run `npm install`.
4. Run `npx wrangler login`.
5. Create a **new test** D1 database: `npx wrangler d1 create saviour-reception-db-v2`.
6. Replace `REPLACE_WITH_NEW_D1_DATABASE_ID` and the database name in `wrangler.toml` with the new test database details.
7. Create the V2 tables: `npx wrangler d1 execute saviour-reception-db-v2 --remote --file=./schema.sql`.
8. Add private Worker secrets:
   - `npx wrangler secret put JWT_SECRET`
   - `npx wrangler secret put SETUP_KEY`

   Use separate random values. Use at least 32 characters for `JWT_SECRET` and at least 24 characters for `SETUP_KEY`. Never paste these into source files or GitHub.
9. Deploy with `npm run deploy`, open the Worker URL, and complete the one-time admin setup.
10. Add staff accounts and test every screen with fictional data.

## 2. Upgrade the existing V1.1 database without recreating it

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

## 3. Optional private R2 storage

Create two private R2 Standard buckets in Cloudflare:

- `saviour-ayush-media` — hospital photos/posters.
- `saviour-ayush-backups` — private database snapshots.

Uncomment the two `[[r2_buckets]]` entries in `wrangler.toml` and set the matching bucket names. Bind them exactly as `MEDIA` and `BACKUPS`. Keep the buckets private; media is served through authenticated API routes.

A daily backup Cron Trigger is configured for **08:00 India time**. The Worker also offers an admin “Create backup now” action and a private backup download list. The Worker stores 45 days of daily database snapshots and then attempts to remove older objects. These JSON snapshots include database metadata but **do not copy image objects from the separate `MEDIA` bucket**; keep the media bucket protected and create an independent copy of important media assets. Without `BACKUPS`, the backup endpoints return a clear configuration message and the scheduled task logs that it skipped the snapshot; no automatic cloud backup is created.

Cloudflare Free allowances are usage limits, not a guarantee that every workload is free. Current published limits include 100,000 Worker requests/day and 10 ms CPU per invocation on Workers Free; D1 Free includes 5 million rows read/day, 100,000 rows written/day and 5 GB total database storage. R2 Standard's monthly free tier includes 10 GB-month storage, 1 million Class A operations and 10 million Class B operations. Monitor the Cloudflare dashboard and keep backups/media compact. See the official live docs:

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
- `wrangler.toml` — safe separate Cloudflare deployment placeholder.
- `Dockerfile` — Koyeb container entry point.
- `koyeb/server.js` — Node.js/Express/MongoDB implementation.
- `koyeb/import-d1-snapshot.mjs` — import a Cloudflare JSON snapshot into MongoDB.
- `scripts/restore-d1-backup.mjs` — merge a JSON snapshot into D1.

## Checks

Run `npm run check` to perform JavaScript syntax checks. This is not a substitute for integration testing against test D1/R2 and MongoDB accounts. Before using real reception records, test login, password changes, staff permissions, profile matching, shared family numbers, history, consent withdrawal, campaigns, appointments, CSV export, media upload and backup/restore with fictional data.
