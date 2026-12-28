# Start here

This repository is the complete Saviour Ayush Hospital OS project. It includes the patient reception application, patient directory, appointments, follow-ups, WhatsApp templates, treatment catalogue, owner dashboard, staff administration, reports, backups and the refreshed forest-green / warm-ivory theme.

Read **README.md** for the complete setup, deployment, backup and security instructions.

For local development:

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

Before deploying to the existing hospital database, download a private full JSON backup and keep the Worker name and D1 database identity unchanged. The application changes use the existing database schema; do not run a clean-install schema against the live database.

Use fictional patient details for testing. This application is for reception and hospital operations, not clinical medical records. WhatsApp messages are prepared for staff review and manual sending; they are not automatically delivered.
