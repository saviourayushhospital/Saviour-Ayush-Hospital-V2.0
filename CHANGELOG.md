# Changelog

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
