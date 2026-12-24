# Saviour Ayush Hospitals — Reception Workspace V2.2.0

A lightweight reception and patient-enquiry workspace for a small clinic. It is designed around quick patient registration, patient/visit lookup, appointments, follow-ups, editable WhatsApp messages and a clinic-managed treatment/service list.

**Primary hosting:** Cloudflare Workers + D1.  
**Optional independent hosting:** Koyeb + MongoDB Atlas.  
The two deployments use separate databases and do not synchronise patient records automatically.

## V2.2.0 overview

| Module | Included |
|---|---|
| Dashboard | Basic clinic activity, quick reception actions and featured treatment cards |
| Patient registration | Patient name first, mobile number second; five required fields, optional area/city and reception note |
| Patient directory | Search by patient name/mobile, separate family profiles for shared phone numbers, profile editing, visit history, archive/restore and admin-only permanent deletion |
| Visit register | Visit lookup/editing and follow-up status |
| Appointments | Existing calendar and appointment workflow |
| Follow-ups | Pending and completed reception follow-ups |
| WhatsApp | Editable templates, preview/copy/open WhatsApp; warm After your visit message |
| Treatments & services | Featured cards and admin-managed clinic service list |
| Administration | Admin-managed branches, staff, templates, reports, campaigns, media and backups |
| Theme | Teal/sage/white palette and soft background |

### Scope

This is a **small-clinic reception tool**, not an electronic medical record or hospital management system. Keep records limited to contact, visit, appointment and administrative follow-up information. Do not store diagnoses, prescriptions, detailed clinical notes, identity documents or sensitive medical histories here.

## What's new in V2.2.0

- Add Patient form now presents **Patient name before Mobile number**.
- Purpose-based message selection: Treatment Enquiry and Appointment choose relevant templates when selected.
- A new **After your visit** WhatsApp template is safely added for existing databases when the message list is first requested. It uses a warm, personal tone for patients reading the message after returning home.
- New Treatments & services view, featured on the dashboard. Admin can add, edit, highlight, archive and restore services. Staff can view the list.
- Campaigns, Media library, Reports and Settings are now admin-only in the UI and their APIs reject non-admin users.
- Cloudflare and Koyeb backends both expose the treatment settings API.
- App branding and theme updated to teal/sage/white. PWA cache name is bumped to V2.2.0.

### Treatment content note

The default list contains the 18 treatment names and actual/discount prices transcribed from the latest Saviour Ayush Hospital price-list poster saved on December 20, 2026. Verify that these prices are still current before quoting them. Admin can edit names, descriptions, actual prices, offer prices, duration, featured status and active/archive status. Treatment descriptions are neutral and do not promise health outcomes.

## WhatsApp behaviour

The application prepares an individual message and opens WhatsApp. A receptionist reviews the recipient and text, then taps Send inside WhatsApp. It does **not** automatically deliver messages. Automated WhatsApp Business Platform sending would require separate Meta business setup, approved templates where required, consent handling and credentials; that integration is not included here.

The default After your visit message says the clinic hopes the patient reached home comfortably, thanks them for visiting, and invites them to reply or contact reception with questions. Avoid adding medical advice or guaranteed treatment outcomes to templates.

## Upgrade the current Cloudflare V2.1.1 test deployment

1. Download a Full JSON backup from Settings and keep it private.
2. Replace the files in the existing GitHub repository with the contents of this V2.2.0 repository, preserving directory structure.
3. Keep the same Worker name, D1 binding/database name/database ID, `JWT_SECRET` and `SETUP_KEY`.
4. Do **not** run `schema.sql` or rerun migrations `0002_v2.sql`, `0003_visit_edit_archive.sql` or `0004_professional_patient_messages.sql` against the existing database.
5. No new D1 migration is required in V2.2.0. Treatment data uses the existing `settings` table; the new message template is inserted by the authenticated message endpoint if it does not already exist.
6. Commit/push to the connected deployment branch. Once Cloudflare reports success, open the app and press `Ctrl + Shift + R`; close/reopen the installed PWA if needed.
7. Open Treatments & services and verify the 18 prices against the current clinic price list. Configure both branch phone numbers, addresses, Google Maps links and Google review links before using those details in patient messages.

The included `wrangler.toml` is preserved from the current test repository. Verify its Worker name and D1 database ID match your Cloudflare dashboard before using the package; do not replace them with a different database.

## Cloudflare local commands

```bash
npm install
npm run check
npm run dev
```

For a brand-new D1 database only, create a database, update the D1 name/ID in `wrangler.toml`, then run the clean-install schema once. Do not use the clean-install schema on an existing database.

## Koyeb + MongoDB Atlas

The optional Koyeb server remains at `koyeb/server.js`, with Dockerfile at the repository root. Configure the environment variables in `koyeb/.env.example` as Koyeb secrets/environment variables. The Koyeb deployment is independent of Cloudflare and does not sync to D1.

For production use, Koyeb's free instance should be treated as a test environment. Configure a suitable instance and test MongoDB backups and restore procedures before storing real patient information.

## Security and backup notes

- Use unique staff accounts. Staff can access only reception essentials; admin-only areas and APIs are restricted.
- Keep `JWT_SECRET` and `SETUP_KEY` in Cloudflare/Koyeb secret settings, never in GitHub.
- Full JSON snapshots contain patient information and password hashes. Store privately and restrict them to administrators.
- Cloudflare R2 is optional. Without a `BACKUPS` binding, the app supports manual JSON export but does not create private object-storage backups. Without a `MEDIA` binding, Cloudflare media uploads are unavailable.
- Use separate service-communication and promotional-consent practices. Campaigns exclude profiles without recorded marketing consent.
- Ask for honest Google feedback. Do not incentivise reviews or ask only for positive reviews.

## Verification

`npm run check` runs JavaScript syntax checks for the Cloudflare worker, browser app, Koyeb server and helper scripts. This package has not been deployed by the assistant to your live Cloudflare account. Complete the checklist in `START_HERE.md` against your own test deployment before using real patient data.
