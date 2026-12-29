# Changelog

## 3.0.0 — Simple clinic workflow

- Simplified day-to-day navigation to Dashboard, Add patient, Patients, Visit history, Follow-ups, Appointments, Treatments, WhatsApp and Settings.
- Kept previous Campaigns, Media, Reports and Reception Diary modules and all their database tables in the repository; they are no longer in the main navigation.
- Added configurable clinic hours to each branch's existing JSON settings. No D1 migration is required.
- Set the patient-facing office WhatsApp contact to +91 70759 11710 in appointment and enquiry contact links.
- Added clinic hours, appointment-request link and office WhatsApp link to enquiry WhatsApp drafts.
- Added appointment date/time rescheduling and a prepared WhatsApp update for the patient.
- Clarified that patient-facing messages are staff-reviewed and require a staff member to press Send. Automatic patient sending requires additional Meta Cloud API configuration and approved templates.
- Kept the existing Worker/D1 configuration and the applied public appointment request table. No database reset or data deletion.

## Earlier releases

See Git history for prior changes.
