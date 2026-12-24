# Saviour Ayush Hospital V2.0 — source fix

This package contains a complete replacement for `src/index.js` based on the exact source file provided in the conversation.

## Included fixes
- Patient profile creation always writes `created_at` and `updated_at`.
- Marketing consent defaults to off; consent timestamp/source are only written when consent is explicitly true.
- Birthday and anniversary are left blank for new registrations.
- With no Cloudflare R2 binding, media upload returns a clear explanation that media upload is disabled in the no-card setup.
- The existing Cloudflare Worker handler export and scheduled handler are retained.

## Apply
Replace the repository file `src/index.js` with the included file, then commit and allow Cloudflare to redeploy.

This does not configure media storage. Dynamic shared media uploads still require an object-storage provider (the current code expects Cloudflare R2 under the `MEDIA` binding). It also does not replace `public/app.js`; remove the birthday/anniversary controls there separately to hide them from the registration screen.

Do not run SQL migrations or recreate the D1 database for this code-only update.
