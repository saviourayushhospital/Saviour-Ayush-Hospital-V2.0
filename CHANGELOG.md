## 2.1.1 — Add-patient workflow improvement

- Added optional patient area/city and reception note fields to registration.
- Selecting an existing family profile now fills its saved area/city.
- Registration now includes a WhatsApp-after-save option, enabled by default, with a template selector.
- After a successful save, the editable WhatsApp composer opens automatically when that option is enabled. Reception staff still open WhatsApp and press Send manually.
- Passed optional patient location and reception notes to the existing D1/MongoDB fields; no database migration is required.
- Updated the service-worker cache version so the browser fetches the new frontend assets.

# Changelog

## 2.1.0 — Patient profiles and communication polish
- Added mobile-first patient directory, profile editing, linked visit/appointment contact synchronisation, profile archive/restore and administrator-only exact-name-confirmed deletion.
- Added editable WhatsApp composer and create/edit/duplicate/archive template controls. Message handoff remains manual.
- Added per-branch Google Maps directions and Google review links, plus review-request template.
- Excluded archived profiles from appointment/calendar views, reports and promotional campaign recipients.
- Preserved Cloudflare Workers + D1 as the primary deployment and retained Koyeb + MongoDB as an optional independent path.
- Added one-time D1 migration `0004_professional_patient_messages.sql`.


## 2.0.1 — Reception polish and visit management
- Simplified everyday patient registration to five essential fields.
- Removed birthday and anniversary prompts from registration, Patient Connect and calendar. Existing columns are retained for data compatibility.
- Added visit editing for authorised signed-in staff.
- Added administrator-only reversible archive and restore actions; no hard-delete action.
- Added audit-log events for updates, archive and restore.
- Excluded archived visits from normal patient lists, dashboard counts, calendar visit/follow-up events, reports and CSV export. Full JSON backups retain archived records.
- Added purple, lavender and muted-gold professional theme.
- Improved Cloudflare media page behavior when no R2 storage binding is configured.
- Added one-time D1 migration `0003_visit_edit_archive.sql`.

## 2.0.0
- Initial V2 shared reception workspace.
