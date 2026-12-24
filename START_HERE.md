# Start here — Saviour Ayush Hospital V2.1.1

This replacement repository is based on your uploaded V2.0.1 source. It keeps **Cloudflare Workers + D1 as the primary deployment** and retains **Koyeb + MongoDB as an optional independent deployment**. Preparing this ZIP does not change your running Worker, D1 database or GitHub repository.

## What changed in V2.1.1

| Area | V2.1.1 change |
|---|---|
| Patients | Mobile-first lookup; separate profiles for family members sharing a phone |
| Patient details | Simple profile with edit, visit history, archive, restore and administrator-only permanent deletion |
| Visits | Existing visit register and visit editing retained; patient contact edits stay consistent across linked visits and appointments |
| WhatsApp | Editable composer; add, edit, duplicate and archive templates; preview, copy and open WhatsApp manually |
| Branches | Separate Google Maps directions and Google review links per branch |
| Reviews | Google review request template using `{reviewLink}` |
| Campaigns | Archived profiles are excluded from promotional recipient lists |
| Reports | Archived profiles are excluded from active profile and opt-in totals |
| Hosting | Cloudflare remains primary; Koyeb remains optional and has matching app/API changes |

The app does not automatically send WhatsApp messages. Staff review the message and press Send inside WhatsApp. This remains a reception/enquiry tool, not a clinical medical record.

## Upgrade your existing Cloudflare test version

**Important: make a backup first.** Your running Cloudflare test app and database are not modified by this ZIP.

1. Sign in to your current Cloudflare test app as administrator.
2. Open Settings and download **Full JSON backup**. Keep it private; it contains patient information and password hashes.
3. Confirm your current D1 database is `saviour-reception-db-v2` and that V2.0.1 migration `0003_visit_edit_archive.sql` has already been applied.
4. Apply this one-time migration to the existing D1 database **before deploying the new code**. In a terminal, run:

   ```bash
   npm run db:migrate:v4
   ```

   Or open Cloudflare Dashboard → D1 → `saviour-reception-db-v2` → Console, paste the contents of `migrations/0004_professional_patient_messages.sql`, and run it once.

5. Replace the files in your connected GitHub repository with this V2.1.1 project and commit to the deployment branch. Cloudflare Pages/Workers integration should deploy the updated files according to your existing setup.
6. Test with fictional records before entering real patient information. Use the checklist below.

**Do not run `schema.sql` on your existing database. Do not rerun migrations 0002 or 0003. Run migration 0004 exactly once only.** For a completely new D1 database, run `schema.sql` once instead; do not run migration 0004 after the new schema.

## Preserve these Cloudflare settings

| Setting | Existing value / action |
|---|---|
| Worker name | `saviour-ayush-hospital-v2-0` — keep |
| D1 database | `saviour-reception-db-v2` — keep |
| D1 database ID | `a1608731-5090-4f17-9f74-a1d6700fa675` — keep |
| `JWT_SECRET` | Keep the existing secret; never commit it |
| `SETUP_KEY` | Keep the existing secret; never commit it |
| Cloudflare R2 | Optional; this project does not require it for patient registration or WhatsApp handoff |

Cloudflare D1 and Koyeb MongoDB are separate databases and do not sync writes. Use one active clinic URL at a time. Do not let staff register patients in both deployments.

## Google Maps and Google review setup

For each branch, open Settings and paste that branch's Google Maps directions link and Google review link. You can obtain a review link from the relevant Google Business Profile. These are ordinary HTTPS links; a Google Maps API key is not required for this link-based workflow. The review request asks for honest feedback and does not offer an incentive or ask only for positive reviews.

## Pre-use test checklist

- [ ] Log in as administrator and as a staff account.
- [ ] Add a fictional patient using a mobile number.
- [ ] Add another family member with the same number; confirm the profiles remain separate.
- [ ] Edit a patient profile and confirm linked visits and appointments show the updated contact details.
- [ ] Archive and restore a test profile; confirm its visit history returns.
- [ ] Test permanent deletion only with a disposable test profile and exact-name confirmation.
- [ ] Add, edit, duplicate and archive a WhatsApp template.
- [ ] Edit a message in the composer, copy it, and open the WhatsApp handoff. Confirm staff still press Send manually.
- [ ] Save different Maps and review links for both branches and test each link.
- [ ] Download a new full JSON backup and confirm you can restore it to a separate test database.

Run `npm run check` for JavaScript syntax checks. These checks do not replace testing against your actual Cloudflare D1 and Koyeb MongoDB environments.

## V2.1.1 add-patient update

If you are already running V2.1.0, this is a frontend and API patch. Replace the changed files from the V2.1.1 patch ZIP in their matching folders and redeploy. **No additional D1 SQL migration is required**: `patient_location` and `short_note` already exist in the V2 schema, and migration 0004 remains the one-time V2.1.0 migration you already applied.

The Add Patient form now includes optional Area / city and Reception note fields. WhatsApp preparation is enabled by default and lets reception choose a saved template; after saving, an editable message composer opens. Staff still review the message, click Open WhatsApp, and press Send manually.
