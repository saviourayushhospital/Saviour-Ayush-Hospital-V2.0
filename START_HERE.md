# Start here — Saviour Ayush Hospitals V2.2.0

This is one consolidated **small-clinic reception release**. It combines the requested patient-form, WhatsApp, treatments, staff-visibility and visual updates in one version. It is not a set of V2.2–V2.6 releases.

## What is new in V2.2.0

| Area | Change |
|---|---|
| Add Patient | Patient name now appears before mobile number; the five required fields remain simple; area/city and reception note remain optional. |
| WhatsApp | Adds an **After your visit** message written to feel warm when a patient reads it at home. The composer remains editable and the staff member sends manually in WhatsApp. |
| Message selection | Treatment enquiries and appointments select a more relevant default message when the purpose is changed. |
| Treatments & services | New staff-facing treatment list, featured service cards on the dashboard, and admin controls to add, edit, highlight, archive and restore entries. |
| Administration | Campaigns, media, reports and settings are admin-only in the navigation and protected at the API route level. |
| Staff workflow | Staff keep the reception essentials: dashboard, patient registration, patient directory, visit register, follow-ups, appointments/calendar, treatments, reception diary and WhatsApp templates. |
| Branding | Updated to a calm teal/sage/white theme with a soft background; purple and gold are no longer the main palette. |
| Hosting | Cloudflare Workers + D1 remains primary. Koyeb + MongoDB remains an independent optional deployment. |

## Important: treatment list defaults

The project now includes the 18 treatment names and actual/discount prices transcribed from the latest Saviour Ayush Hospital price-list poster in your saved files. The administrator should verify that these prices are still current before staff quote them. Descriptions are neutral summaries; edit them to match the clinic’s approved wording. Remove or archive anything no longer offered.

For an easy-to-read copy of the names and prices, see **TREATMENTS-PRICE-REFERENCE.md**.

## Upgrade your existing Cloudflare test deployment

**No new D1 SQL migration is required for V2.2.0.** The treatment list is saved in the existing `settings` table. The new "After your visit" WhatsApp template is added safely the first time the message list is requested, without deleting or replacing existing templates.

1. Sign in to the current app as administrator.
2. Open Settings and download **Full JSON backup**. Keep it private; it contains patient data and password hashes.
3. Keep your existing Cloudflare Worker and D1 database. Do not change the values already connected to your test deployment.
4. Replace the repository files with all files from this V2.2.0 project, preserving the same folder structure. Commit and push to the GitHub branch connected to Cloudflare.
5. Wait until Cloudflare reports a successful deployment.
6. Open the app and hard-refresh with `Ctrl + Shift + R`. If the app is installed as a PWA, close and reopen it after the refresh so the V2.2.0 service-worker cache is used.
7. Sign in as administrator, open **Treatments & services**, and verify the 18 treatment names and actual/offer prices against the current clinic price list before staff quote them.
8. Test with fictional patient details before using real patient data.

### Keep these existing settings

| Setting | Action |
|---|---|
| Worker name | Keep the current Worker name. |
| D1 binding/database name/ID | Keep the existing V2 database and ID in `wrangler.toml`. |
| `JWT_SECRET` | Keep the existing Worker secret. Never commit it. |
| `SETUP_KEY` | Keep the existing Worker secret. Never commit it. |
| Existing data | Do not run `schema.sql` against the existing database. Do not rerun migrations 0002, 0003 or 0004. |
| R2 | Optional. The app works without R2; object-storage backups and media uploads remain unavailable until the bindings are configured. |

## Staff access

Staff can use the reception essentials listed above. Campaigns, Media library, Reports and Settings are admin-only. Admin-only API routes also reject staff access; hiding a menu item alone is not the security boundary. The administrator continues to manage staff accounts, branches, message templates, treatment entries and backup/export functions.

## WhatsApp and patient experience

The **After your visit** message is a warm thank-you that says the clinic hopes the visitor reached home comfortably, thanks them for choosing the clinic, and gives a simple way to contact reception with questions. The text can be edited in the composer. The app does not send automatically: it opens WhatsApp with the prepared text, and staff must review and tap Send there. Configure each branch's real reception phone, address, Maps link and review link under Settings before using those placeholders in messages.

## First-use checklist

- [ ] Sign in as administrator and confirm admin-only navigation is visible.
- [ ] Sign in using a staff account and confirm Campaigns, Media library, Reports and Settings are not visible.
- [ ] Add a fictional patient and confirm the order is **Patient name**, then **Mobile number**.
- [ ] Enter a phone number already used by a fictional family member; choose the correct profile or create a separate person.
- [ ] Change purpose to Treatment Enquiry and Appointment; confirm a relevant message template is selected.
- [ ] Save a fictional patient with WhatsApp enabled; confirm the editable composer opens.
- [ ] Check the After your visit text; open WhatsApp only to a test number you control and do not send to a real patient during testing.
- [ ] Open Treatments & services; verify the 18 services and prices; update or archive any item that has changed.
- [ ] Confirm the dashboard shows featured services.
- [ ] Confirm both branch Maps/review links and phone numbers in Settings.
- [ ] Download a new full JSON backup and keep it private.

## Checks run for this package

JavaScript syntax checks are included in `npm run check`. A successful syntax check does not prove the live Cloudflare Worker, D1 queries, WhatsApp handoff or Koyeb deployment have been integration-tested. Test those in your own deployment before entering real patient data.
