# Start here — Saviour Ayush Hospital V2.0

This ZIP contains the V2.0 source project. It is **not yet deployed** and has not been pushed into your GitHub account. The current live Cloudflare app and database have not been changed by preparing this package.

## What to do first

1. Download and extract the ZIP.
2. Create a **private** GitHub repository and upload the extracted project files (upload the files inside the folder, not the ZIP as one file).
3. Read `README.md` before deploying. It explains both Cloudflare and Koyeb setup.
4. Start with a separate test database and fictional patients. Do not point the starter `wrangler.toml` at your live D1 database until you have taken a private backup and read the V1.1-to-V2 migration section.
5. Choose one active hosting URL for reception staff. Cloudflare D1 and Koyeb MongoDB do not sync each other's writes.

## Existing live app safety

- `wrangler.toml` deliberately contains a placeholder D1 ID and a new V2 Worker name. It does not target the existing live database by default.
- `schema.sql` is only for a brand-new database. Do **not** run it against your V1.1 live database.
- `migrations/0002_v2.sql` is the additive, one-time migration for an existing V1.1 D1 database. Back up first and run once only.
- Legacy visits each get their own profile; shared phone numbers are not automatically merged.
- No production data, passwords, API keys or Cloudflare secrets are included in this ZIP.

## Important feature limits

WhatsApp campaigns are consent-filtered previews, drafts, and recipient exports for manual sending. Staff must review and press Send in WhatsApp. Automated delivery requires an approved WhatsApp Business Platform integration. Campaign images are stored in the Media Library and must be attached manually in WhatsApp in this build.

Cloudflare media and scheduled backups require private R2 bindings named `MEDIA` and `BACKUPS`. Koyeb stores media in MongoDB and uses optional S3/R2 variables for daily snapshots. Cloudflare database snapshots do not include the separate R2 media objects.

This is a reception/enquiry tool, not an electronic medical record. Do not put diagnoses, prescriptions or detailed clinical histories into it.
