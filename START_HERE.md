# Start here — Saviour Ayush Hospital V2.0.1

This is the complete V2.0.1 repository package prepared from the current V2.0 source. The connected GitHub integration is read-only, so this package has **not** been pushed to your repository. Your current Cloudflare Worker and D1 database were not changed by preparing this ZIP.

## What changed in V2.0.1

- Professional purple, lavender and muted-gold interface.
- Normal Add Patient form now has only five fields: patient name, mobile number, visit date, purpose and branch.
- Matching phone numbers still show existing profiles so family members sharing one number can remain separate people.
- Appointments and follow-ups are managed in their own sections. Birthday and anniversary prompts have been removed from the reception workflow. Existing database columns are retained for compatibility.
- Staff can edit an active visit record. Administrators can archive and restore visit records. Archive is reversible; there is no permanent delete action.
- Archived visits are hidden from the active register, dashboard totals, calendar visit/follow-up events, reports and CSV export. They remain in the full JSON database backup.
- Cloudflare Media Library explains that uploads are unavailable without a storage provider; it will not attempt an upload that is known to fail. Koyeb's MongoDB option continues to store media in MongoDB.
- Admin Settings includes a full JSON backup download, which works without R2.

## For your existing V2.0 Cloudflare test deployment

Your current V2 test database is configured in `wrangler.toml` as `saviour-reception-db-v2`. Before deploying these updated files:

1. Open your current V2.0 app and sign in as administrator.
2. In Settings, download **Full JSON backup**. Keep this file private; it contains patient records and password hashes.
3. Apply the one-time database migration **before deploying the new code**. Easiest method if you are using the Cloudflare dashboard: open **D1 → `saviour-reception-db-v2` → Console**, copy the entire contents of `migrations/0003_visit_edit_archive.sql` from GitHub, paste it into the D1 Console and run it once. Alternatively, from a terminal in the project folder run:

   ```bash
   npx wrangler d1 execute saviour-reception-db-v2 --remote --file=./migrations/0003_visit_edit_archive.sql
   ```

4. Commit the updated project files to the `main` branch of the V2.0 GitHub repository. Cloudflare should automatically rebuild and deploy.
5. Check that the deployment succeeds, then test with fictional records: add a patient, edit a visit, archive it as admin, view Archived records, restore it, and download the JSON backup.

**Important:** Run `0003_visit_edit_archive.sql` only once on the existing V2.0 D1 database. Do not run `schema.sql` again. Do not run `0002_v2.sql` on this V2 database. The migration is additive and preserves existing accounts and visits.

## Hosting configuration

- Cloudflare Worker: `saviour-ayush-hospital-v2-0`
- D1 database: `saviour-reception-db-v2`
- D1 database ID: `a1608731-5090-4f17-9f74-a1d6700fa675`
- Secrets already required by the Worker: `JWT_SECRET` and `SETUP_KEY`. Keep the values private and do not replace them casually.
- The current Cloudflare deployment does not have R2. Therefore, media uploads and automatic R2 backups remain disabled. Patient registration, records, visits, appointments, staff accounts, reports, WhatsApp message preparation and manual JSON/CSV export do not require R2.

## Important safety notes

- Keep the old V1.1 deployment as a fallback while testing V2.0.1.
- Cloudflare D1 and Koyeb MongoDB are separate databases and do not automatically sync. Use only one active URL for staff.
- WhatsApp messages are prepared for staff to review and send. This app does not automatically broadcast WhatsApp messages.
- This is a reception/enquiry tool, not an electronic medical record. Do not store diagnoses, prescriptions or detailed clinical notes.
