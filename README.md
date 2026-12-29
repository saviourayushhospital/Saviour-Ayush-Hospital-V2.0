# Saviour Ayush Hospital — Simple Clinic OS

A lightweight reception workspace for a small two-branch clinic. It focuses on patient registration, appointment coordination and clear patient communication rather than a full hospital ERP.

## Day-to-day features

- Dashboard and patient registration
- Patient profiles and visit history
- Follow-ups
- Appointment calendar, public appointment requests, confirmation and rescheduling
- Treatment catalogue and prices
- Editable WhatsApp message templates
- Branch settings, opening hours and staff accounts

Campaigns, media library, reports and reception diary modules remain in the codebase for compatibility but are removed from the everyday navigation. Their D1 tables and any saved data are not deleted.

## Patient-facing WhatsApp contact

The hospital office WhatsApp number is **+91 70759 11710**. This number is used for public click-to-chat links, appointment-page contact and message drafts.

Reception can prepare and review patient messages for enquiries, confirmations, reminders and appointment changes. Staff must press **Send** in WhatsApp. Patient-facing automatic sending and delivery/read tracking are not enabled in this release.

The optional Meta WhatsApp Cloud API integration is separate and is used for automatic internal reception alerts. It requires a Meta sender Phone Number ID, access token, approved template and a staff destination. The office phone number is not a replacement for the Meta sender Phone Number ID. Keep Meta credentials in Cloudflare Worker Secrets, never in browser code or GitHub.

## Appointment journey

1. Patient opens `/appointment-request.html` and sends a preferred date/time request.
2. The request is stored as Pending and appears in Appointments for admin review.
3. Reception checks the doctor's availability and confirms or declines the request.
4. Reception may change an existing appointment's date/time with **Change time**.
5. After rescheduling, a WhatsApp update opens for staff review; staff presses Send to notify the patient.
6. Branch opening hours can be entered in Settings. Unset hours are not invented; the public page asks patients to contact reception.

A form submission is a request, not a confirmed appointment. Reception confirms the actual slot.

## Deployment safety

The existing Cloudflare Worker and D1 binding must remain connected to the current database. Keep the existing Worker name, database name, and D1 database ID unchanged. Do not recreate the database, drop tables or rerun historical migrations.

Version 3.0.0 adds no D1 migration. It uses the current D1 tables, including `public_appointment_requests` created by migration 0005.

Keep `JWT_SECRET`, `SETUP_KEY`, Meta access tokens and other secrets in Cloudflare Worker Secrets. Do not place secrets in GitHub, browser files or screenshots. Use separate staff logins and keep patient exports private.

## Stack

- Frontend: HTML, CSS, JavaScript
- Hosting/API: Cloudflare Workers
- Database: Cloudflare D1
- Optional object storage: Cloudflare R2

Run `npm install` and `npm run check` before deployment. This update is designed to deploy to the existing Worker and D1 database without a schema migration.
