# Internal WhatsApp alerts for Saviour Ayush Hospital

The Cloudflare Worker can send a short, automatic WhatsApp alert to a configured staff/reception destination when a receptionist saves a new patient visit/enquiry or books an appointment.

## What gets sent

The alert contains only:
- The event type (for example, a new enquiry or appointment).
- The branch name.
- A reminder to open the private reception dashboard.

It does **not** send patient names, phone numbers, visit notes, treatment details, diagnoses, reports or other clinical information over WhatsApp.

A successful API response means Meta accepted the send request; delivery is not confirmed unless a WhatsApp message-status webhook is separately configured. The current integration does not claim delivered/read status.

## Important number distinction

- `WHATSAPP_PHONE_NUMBER_ID` is the Meta ID of the WhatsApp Business Platform sender number.
- `WHATSAPP_ALERT_TO` is the staff/reception phone that should receive internal alerts, in international digits-only format (for India, usually `91` plus the 10-digit number).

Use a staff/owner destination that is different from the API sender number. Do not assume the Cloud API can send a message to the same number it is sending from. If the hospital's public WhatsApp number is also the API sender, route alerts to a separate owner/reception mobile.

## Meta setup requirements

1. Create/configure a Meta app with the WhatsApp product and a WhatsApp Business Account.
2. Register the hospital's sender number with the WhatsApp Business Platform and obtain its **Phone Number ID**.
3. Create a system-user access token with the WhatsApp messaging permission. Never paste the token into frontend code or GitHub.
4. In WhatsApp Manager, create and get approval for a Utility template named `saviour_reception_alert` (or set a different name in the Worker configuration).
5. Use two body placeholders in this order. Suggested template body:

   `Saviour Ayush Hospital: {{1}} at {{2}}. Please open the reception dashboard to view the details.`

6. Make sure the staff destination has agreed to receive internal operational alerts.

The exact template language code must match the language selected in WhatsApp Manager. The default in this project is `en`; set `en_US` or another code if that is how the template is approved.

## Configure Cloudflare Worker secrets

From the repository directory, run each command and paste the requested value when Wrangler prompts you:

```bash
npx wrangler secret put WHATSAPP_ACCESS_TOKEN
npx wrangler secret put WHATSAPP_PHONE_NUMBER_ID
npx wrangler secret put WHATSAPP_ALERT_TO
npx wrangler secret put WHATSAPP_ALERT_TEMPLATE_NAME
npx wrangler secret put WHATSAPP_ALERT_TEMPLATE_LANGUAGE
npx wrangler secret put WHATSAPP_GRAPH_API_VERSION
```

The default Graph API version is `v27.0`; it can be changed in the secret if Meta's currently supported version changes. The values can also be set as encrypted Worker secrets from the Cloudflare dashboard. Do not commit real credentials to GitHub or `wrangler.toml`.

Then deploy:

```bash
npm run deploy
```

## Test

1. Sign in as an administrator.
2. Open **Administration & settings**.
3. Check the **Hospital WhatsApp alerts** panel.
4. Select **Send test alert**.
5. Check the configured staff/reception WhatsApp destination.
6. Register a test enquiry using fictional data and confirm another internal alert arrives.

If the panel says **Not connected**, one or more settings are absent or invalid. If the test returns a Meta error, check the Worker logs, sender registration, recipient format, template name/language, template approval and token permissions.

## Behaviour and safety

- Alerts are optional. Without complete configuration, patient registration continues normally and no WhatsApp send is attempted.
- Alert sends run in the Worker background and do not block a saved patient visit.
- A failed WhatsApp alert does not roll back or fail the patient registration.
- The alert API is administrator-only for manual test sends.
- The alert body deliberately avoids patient-identifying and clinical information.
- Patient-facing WhatsApp messages and promotional campaigns are separate features with their own consent, template and policy requirements.

This integration is for internal reception notifications. It is not a patient chat inbox, appointment confirmation delivery system, campaign sender or a clinical messaging service.
