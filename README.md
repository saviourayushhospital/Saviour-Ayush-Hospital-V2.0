# Saviour Ayush Hospital OS

A private, lightweight hospital operations workspace for Saviour Ayush Hospital. It brings patient reception, patient profiles, appointments, follow-ups, WhatsApp message preparation, treatment information, staff access and owner reporting into one installable web application.

The project is designed for a small hospital with multiple branches and a small reception team. It is intentionally **not** a full electronic medical record (EMR) or clinical system.

## Product experience

### Owner command centre

Administrators see a management overview with appointments today, the next seven days of appointments, new patient profiles this month, open reception tasks and branch visit activity for the last 30 days.

### Reception workspace

Reception staff can register enquiries and visits, search patient profiles, handle family members who share a mobile number, review visit history, schedule appointments, update appointment status, manage follow-up tasks and prepare WhatsApp messages.

### Patient directory

Each person has a separate patient profile. A shared family phone number can be associated with more than one profile. Visits and appointments can be linked to the correct person so that family members' histories are not mixed together.

### Communication centre

WhatsApp messages use editable templates and patient/branch placeholders. Patient-facing template messages continue to use a staff-reviewed WhatsApp handoff. Separately, the Cloudflare deployment supports optional official Meta Cloud API alerts to a staff/reception destination when a new enquiry/visit or appointment is saved. These internal alerts contain only the event type and branch—not patient identifiers or clinical details. Configure them only after setting up a Meta WhatsApp Business sender, an approved template and encrypted Worker secrets. See `WHATSAPP-INTERNAL-ALERTS.md`.

Marketing campaigns only include active profiles with recorded marketing consent. Service-related messages and promotional consent should remain separate.

### Treatments and services

The treatment catalogue supports descriptions, categories, duration, actual price, offer price, featured status and archive status. Verify every treatment name and price against the hospital's current approved price list before quoting it to a patient. The reference price document is provided for convenience, not as a guarantee that prices are current.

### Administration

Administrators can manage branches, staff accounts, message templates, treatments, campaigns, media, reports, exports, backups and audit history. Staff access is intentionally limited to reception functions.

## Visual theme

The application uses a forest-green, warm-ivory and soft-sage palette with restrained brass accents. The background has a subtle low-contrast pattern; the navigation is dark green and the content surfaces remain light for readability.

The theme is implemented in `public/theme.css`, separately from the functional component styles in `public/styles.css`.

## Technology

| Layer | Primary deployment |
|---|---|
| Frontend | HTML, CSS and JavaScript |
| Hosting and API | Cloudflare Workers |
| Database | Cloudflare D1 |
| Optional object storage | Cloudflare R2 |
| App installation | Progressive Web App (PWA) |
| Alternative deployment | Koyeb + MongoDB Atlas |

Cloudflare D1 and Koyeb/MongoDB are independent deployments. They do not synchronise patient records with each other. Choose one as the live source of truth; do not operate two separate databases as if they were automatically connected.

## Repository layout

```text
.
├── public/
│   ├── app.js                 Browser application and workflows
│   ├── index.html             Application shell and navigation
│   ├── styles.css             Component styles
│   ├── theme.css              Forest / ivory / sage theme
│   ├── sw.js                  PWA shell cache; never caches API data
│   └── manifest.webmanifest   Installable app metadata
├── src/
│   ├── index.js               Cloudflare Worker and D1 API
│   └── domain.js              Shared validation and domain rules
├── schema.sql                 Clean-install D1 schema
├── migrations/                Historical additive database migrations
├── koyeb/
│   ├── server.js              Optional Express + MongoDB API
│   ├── import-d1-snapshot.mjs Imports a D1 JSON snapshot into MongoDB
│   └── .env.example            Koyeb environment-variable template
├── scripts/
│   └── restore-d1-backup.mjs  Merge a JSON snapshot into D1
├── tests/
│   └── domain.test.js          Phone, date, time and appointment-rule tests
├── wrangler.toml              Cloudflare Worker and existing D1 identity
├── package.json
└── README.md
```

## Run locally

Requirements: Node.js 20 or newer and npm.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a local secret file from the example:

   ```bash
   cp .dev.vars.example .dev.vars
   ```

   Replace both values with private random strings. Keep `.dev.vars` out of GitHub.

3. Start the local Cloudflare environment:

   ```bash
   npm run dev
   ```

4. Open the local address printed by Wrangler. Use fictional patient information while testing.

Local development permits same-host HTTP only for `localhost` and `127.0.0.1`. Production write requests still require a same-host HTTPS origin.

## Deploy to Cloudflare

The supplied `wrangler.toml` is configured with the existing Saviour Ayush Worker name and D1 database identity. **Keep the current Worker name, D1 binding, database name and database ID when updating an already connected deployment.** Do not replace them with a new database unless you deliberately intend to start with an empty installation.

### Configure secrets

Set strong private secrets from the repository folder:

```bash
npx wrangler secret put JWT_SECRET
npx wrangler secret put SETUP_KEY
```

Use a randomly generated `JWT_SECRET` with at least 32 characters and a separate `SETUP_KEY` with at least 24 characters. Store them in a password manager. Never put real secret values in GitHub, screenshots or this repository.

### Existing D1 database

For the existing Saviour Ayush D1 database, keep the database ID already configured in `wrangler.toml`. The application changes in this repository use the existing tables and do not require a new schema migration.

Before deploying, download a private full JSON backup from **Settings → Data export**. Do not run a clean-install or historical migration against a live database just because the code has changed. Deploy the code to the same Worker and test it with fictional records first.

### Brand-new D1 database

Only for a genuinely new installation:

1. Run `npm run db:create`.
2. Copy the newly returned database ID into the `DB` binding in `wrangler.toml` and set its database name correctly.
3. Run `npm run db:init:remote` once.
4. Configure the two secrets above.
5. Deploy with `npm run deploy`.

The first person to open the app creates the administrator account using the private setup key. Keep the setup key private and do not share it with reception staff.

### Optional R2 storage

R2 is optional. Without R2, patient reception and the rest of the database-backed application continue to work, but Cloudflare media upload and automatic object-storage backups are unavailable.

To enable these features:

1. Create private R2 buckets for media and backups.
2. Uncomment the relevant `[[r2_buckets]]` bindings in `wrangler.toml` and enter the bucket names.
3. Deploy again.
4. Test image upload, backup creation and backup download with non-sensitive test data.

A D1 JSON backup contains database records, including patient contact details and password hashes. R2 media objects are separate from the JSON snapshot; back up the actual objects separately as well.

## Optional Koyeb + MongoDB deployment

The Koyeb service is an alternative deployment, not a live replica of the Cloudflare deployment.

1. Set the environment variables listed in `koyeb/.env.example` in Koyeb.
2. Configure a MongoDB Atlas database and a dedicated database user with limited permissions.
3. Set `MONGODB_URI`, `MONGODB_DATABASE`, `JWT_SECRET` and `SETUP_KEY`. The patient-registration transaction requires a MongoDB deployment that supports multi-document transactions; MongoDB Atlas replica-set deployments support this.
4. Deploy using the root `Dockerfile`.
5. Test the full patient, appointment, staff, export and backup workflows before using real information.

To import a Cloudflare JSON snapshot into MongoDB:

```bash
node koyeb/import-d1-snapshot.mjs ./private-backup.json "$MONGODB_URI" "$MONGODB_DATABASE"
```

The importer merges/upserts records and does not delete MongoDB documents absent from the snapshot. It converts the branch and treatment settings from JSON strings into MongoDB arrays. Cloudflare R2 image bytes are not in the D1 JSON snapshot; copy the R2 objects separately or upload the images again in the Koyeb deployment.

## Database and date handling

The existing D1 schema is retained. New visit, appointment and follow-up dates are stored as date-only values (`YYYY-MM-DD`) to avoid timezone shifts. Existing ISO date-time values remain readable because the interface displays the calendar-date portion.

The numbered files in `migrations/` are historical database migrations retained so an older database can be understood and managed safely. They are not separate product editions. Do not rerun a migration that has already been applied.

## Security and information handling

- Use one account per staff member. Never share the owner/admin login.
- Use strong unique passwords and change temporary passwords immediately.
- Keep `JWT_SECRET`, `SETUP_KEY`, MongoDB credentials and R2 credentials private.
- Full JSON exports contain patient contact information and password hashes. Store them in a restricted, encrypted location.
- The PWA caches only the public application shell. It does not cache `/api/` responses or patient data.
- Promotional campaigns are limited to profiles with recorded marketing consent. Record consent accurately and honour withdrawal requests.
- Avoid entering diagnoses, prescriptions, clinical notes, identity documents or detailed medical histories. This is a reception and operations application, not a clinical record system.
- Do not expose screenshots containing patient details, usernames, setup keys or secrets.

## What the application does not do

- Patient-facing templates still require staff review and manual sending. Optional internal reception alerts can use the official Meta WhatsApp Cloud API when configured; the app does not claim delivery from an API acceptance response.
- It does not provide a medical record, prescription, clinical decision or treatment recommendation system.
- It does not include payment collection, billing or accounting. Visit counts must not be interpreted as revenue.
- It does not synchronise the Cloudflare and MongoDB deployments.
- It has not been deployed into your Cloudflare account by this build process. Live authentication, D1, R2, WhatsApp and any Koyeb configuration must be tested in your own deployment.

## Checks

Run:

```bash
npm run check
```

This performs JavaScript syntax checks and runs the included domain unit tests. It does not replace end-to-end testing against a real D1 or MongoDB deployment.

## First-use checklist

- [ ] Confirm that the Worker is connected to the intended D1 database.
- [ ] Set and privately store `JWT_SECRET` and `SETUP_KEY`.
- [ ] Create the owner/admin login and change any temporary credentials.
- [ ] Confirm the two branch names, addresses, reception phone numbers, Maps links and review links.
- [ ] Verify the treatment catalogue and current prices against the hospital's approved price list.
- [ ] Create individual staff accounts and test staff-only permissions.
- [ ] Register fictional patients, including two family profiles sharing one number.
- [ ] Create an appointment from reception and another from the calendar; confirm that both link to the correct profile.
- [ ] Change appointment statuses and confirm the calendar updates correctly.
- [ ] Review WhatsApp templates and test the handoff only with a number controlled by the hospital.
- [ ] Download a full backup and confirm that it is stored privately.
- [ ] Test restore procedures before relying on the backup process.


## Scroll behaviour update

The desktop and mobile layouts use the document as the primary vertical scroll surface. Nested sidebar/table regions no longer contain vertical wheel gestures, and the service-worker cache name has been bumped so updated styles are fetched after deployment. After deploying, reload the app with `Ctrl + Shift + R`; if an installed PWA still shows the old layout, close it fully and reopen it after the service worker updates.


## Public patient appointment requests

The public appointment form is available at `/appointment-request.html`. Patients can select a treatment/general enquiry, branch, preferred date/time, and provide their name and mobile number. Requests are stored separately as **Pending** and are not treated as confirmed appointments until an administrator reviews them.

Administrators can review requests in **Appointments & calendar → Online appointment requests**. Confirming a request creates a confirmed appointment; declining it updates the request status. The existing internal hospital WhatsApp alert is triggered when a new request arrives and when reception confirms it, provided Meta credentials and the approved internal alert template are configured. Patient-facing WhatsApp confirmations are not sent automatically by this feature; they require a separate approved patient confirmation template and explicit messaging consent.

### Existing D1 database upgrade

Before deploying this update, take a D1 backup. Apply the additive migration once:

```bash
npx wrangler d1 execute saviour-reception-db-v2 --remote --file=./migrations/0005_public_appointment_requests.sql
```

Do not recreate the database or change the existing D1 database ID. For a fresh installation, `schema.sql` already includes the new table.
