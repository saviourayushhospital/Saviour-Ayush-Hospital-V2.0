# Start here — Version 3.0.0

This is the simplified Saviour Ayush Hospital clinic workspace. It keeps the practical reception features: patient registration, patient profiles, visit history, follow-ups, appointments, online appointment requests, treatment list, WhatsApp messages, branch timings and staff settings.

The public office WhatsApp number is **+91 70759 11710**. This is the patient contact number. It is not the Meta WhatsApp Business sender Phone Number ID.

Read **README.md** before deployment. The Cloudflare configuration is set to Worker `hospital` and the existing D1 database `saviour-reception-db-v2` with its current database ID. Keep those values unchanged.

Version 3.0.0 does not need a new D1 migration. Your existing `public_appointment_requests` table created by migration 0005 is retained. Do not reset the database, run `schema.sql` against the live database, or delete tables.

For local development:

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

Before deploying, download a private full JSON backup. Use fictional patient information for testing. Patient WhatsApp messages are prepared for staff review; a staff member still presses Send. Automatic patient sending needs a separate Meta-approved template and credentials.
