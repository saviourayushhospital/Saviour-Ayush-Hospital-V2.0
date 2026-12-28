import fs from 'node:fs/promises';
import { MongoClient } from 'mongodb';

const [file, uri = process.env.MONGODB_URI, database = process.env.MONGODB_DATABASE || 'saviour_ayush_hospital'] = process.argv.slice(2);
if (!file || !uri) {
  console.error('Usage: node koyeb/import-d1-snapshot.mjs <snapshot.json> [MONGODB_URI] [DATABASE_NAME]');
  process.exit(1);
}
const snapshot = JSON.parse(await fs.readFile(file, 'utf8'));
if (!snapshot.tables || typeof snapshot.tables !== 'object') throw new Error('This importer expects a Saviour Ayush JSON snapshot with a tables object.');
const client = new MongoClient(uri);
await client.connect();
try {
  const db = client.db(database);
  const keyFields = { settings: 'key', login_attempts: 'ip' };
  let imported = 0, skippedMedia = 0;
  const names = ['users','settings','messages','login_attempts','patient_profiles','appointments','patients','reception_tasks','campaigns','campaign_recipients','audit_logs','media_assets'];
  for (const name of names) {
    const rows = snapshot.tables[name] || [];
    for (const raw of rows) {
      const doc = { ...raw };
      if (name === 'settings' && typeof doc.value === 'string' && ['branches','treatments'].includes(doc.key)) { try { doc.value = JSON.parse(doc.value); } catch { console.warn(`Could not parse ${doc.key} settings; preserving the original value.`); } }
      if (name === 'media_assets') {
        if (doc.data?.base64) doc.data = Buffer.from(doc.data.base64, 'base64');
        else if (!doc.data) { skippedMedia++; continue; }
      }
      const key = keyFields[name] || 'id';
      if (!doc[key]) { console.warn(`Skipped a ${name} row without ${key}.`); continue; }
      await db.collection(name).replaceOne({ [key]: doc[key] }, doc, { upsert: true });
      imported++;
    }
    console.log(`${name}: read ${rows.length} rows`);
  }
  console.log(`Imported/updated ${imported} documents into ${database}.`);
  if (skippedMedia) console.log(`Skipped ${skippedMedia} Cloudflare R2 media metadata rows because the image bytes live in R2; copy the R2 objects or re-upload images in Koyeb.`);
  console.log('No MongoDB documents were deleted. This is a merge/upsert import, not a destructive mirror.');
} finally { await client.close(); }
