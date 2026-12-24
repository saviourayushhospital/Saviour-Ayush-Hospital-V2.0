# Changelog

## V2.2.0 — Consolidated Small Clinic Edition

- Changed Add Patient order to Patient name first, mobile number second.
- Kept five required registration fields and optional area/city and reception note.
- Added a warm **After your visit** WhatsApp template that is created safely for existing databases if missing.
- Added purpose-aware template selection for Treatment Enquiry and Appointment.
- Added Treatments & services page with featured cards, dashboard highlights and admin-managed entries.
- Added the 18 treatments from the clinic’s latest saved price-list poster, including actual and offer prices, with admin editing and featured service highlights. Admin must verify that prices are still current before staff quote them.
- Simplified staff navigation to the daily reception features.
- Restricted Campaigns, Media library, Reports and Settings to admins in both the frontend and backend API.
- Added matching treatment settings endpoints for Cloudflare D1 and Koyeb MongoDB.
- Replaced the purple/gold visual accent with teal, sage and white styling and a calm background.
- Bumped the PWA service-worker cache name to V2.2.0.
- No new D1 schema migration required. Existing V2.1.1 records and settings are retained.

## V2.1.1

- Streamlined Add Patient registration and WhatsApp handoff.
- Added optional Area / city and Reception note fields.
- Added template selector and editable WhatsApp composer after saving.

## V2.1.0

- Added patient profile archiving, restoration and administrative deletion controls.
- Added Google review request template support and improved patient/visit communication workflows.
