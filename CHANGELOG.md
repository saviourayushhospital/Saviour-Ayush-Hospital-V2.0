# Changelog

## 2.0.0

- Added patient profiles, phone-based matching, family/shared-number handling and linked visit history.
- Added optional birthday/anniversary dates and a calendar for appointments, visits and follow-ups.
- Added shared reception tasks/diary and monthly, branch and purpose reporting.
- Added marketing-consent preferences, campaign recipient previews, deduplication, campaign history and recipient CSV export.
- Added hospital media library with Cloudflare R2 or Koyeb MongoDB storage.
- Added activity history, JSON backup export, scheduled snapshot support and restore/import utilities.
- Added Koyeb + MongoDB Atlas Docker deployment alongside Cloudflare Workers + D1.
- Added a one-time additive V1.1-to-V2 migration. Existing rows are preserved; family members sharing a phone are not automatically merged.
- WhatsApp campaigns remain a manual handoff in this release; automated delivery is not enabled.
