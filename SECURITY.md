# Security and privacy notes

Saviour Ayush Hospital OS stores patient names, phone numbers, visit dates, branch information, appointment records, follow-up tasks and staff account information. Treat all production data and exports as confidential.

## Required precautions

- Store secrets in Cloudflare Worker secrets or the hosting provider's secret manager. Never commit real credentials.
- Keep administrator access limited to authorised owners. Give each receptionist an individual staff login.
- Use unique passwords of at least 12 characters. Keep the setup key private.
- Download database backups to a restricted, encrypted location. JSON snapshots include sensitive records and password hashes.
- Back up R2 media objects separately from database snapshots.
- Use promotional WhatsApp campaigns only for profiles with recorded marketing consent.
- Do not store diagnoses, prescriptions, identity documents or detailed clinical histories in this application.
- Test account deactivation, backup restoration and branch permissions periodically.

## Reporting a security issue

Do not publish patient data, secrets, access tokens or exploitable details in a public issue. Share the minimum necessary technical description privately with the repository owner and rotate any exposed secret immediately.
