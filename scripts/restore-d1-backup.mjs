import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const [file, database, mode='--remote'] = process.argv.slice(2);
if (!file || !database || !['--remote','--local'].includes(mode)) {
  console.error('Usage: node scripts/restore-d1-backup.mjs <snapshot.json> <D1_DATABASE_NAME> [--remote|--local]');
  process.exit(1);
}
const snapshot=JSON.parse(await fs.readFile(file,'utf8'));
if(snapshot.version!==2||!snapshot.tables)throw new Error('Expected a Saviour Ayush JSON snapshot with a tables object.');
const allowed=['users','settings','messages','login_attempts','patient_profiles','appointments','patients','reception_tasks','campaigns','campaign_recipients','media_assets','audit_logs'];
const esc=v=>v===null||v===undefined?'NULL':typeof v==='number'?String(v):typeof v==='boolean'?(v?'1':'0'):`'${String(typeof v==='object'?JSON.stringify(v):v).replace(/'/g,"''")}'`;
const chunks=[];let sql='PRAGMA foreign_keys=ON;\n';
for(const table of allowed){
 const rows=snapshot.tables[table]||[];
 for(const row of rows){
  const cols=Object.keys(row).filter(k=>/^[a-z_][a-z0-9_]*$/i.test(k));if(!cols.length)continue;
  const key=table==='settings'?'key':table==='login_attempts'?'ip':'id';
  if(!cols.includes(key))continue;
  const updates=cols.filter(k=>k!==key);
  const conflict=updates.length?`DO UPDATE SET ${updates.map(k=>`${k}=excluded.${k}`).join(',')}`:'DO NOTHING';
  sql+=`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(k=>esc(row[k])).join(',')}) ON CONFLICT(${key}) ${conflict};\n`;
  if(sql.length>700000){chunks.push(sql);sql='PRAGMA foreign_keys=ON;\n';}
 }
}
if(sql.length>40)chunks.push(sql);
const tmp=path.join(os.tmpdir(),`saviour-restore-${Date.now()}.sql`);
try{
 for(let i=0;i<chunks.length;i++){
  await fs.writeFile(tmp,chunks[i]);
  await new Promise((resolve,reject)=>{const child=spawn('npx',['wrangler','d1','execute',database,mode,`--file=${tmp}`],{stdio:'inherit',shell:process.platform==='win32'});child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(new Error(`Wrangler exited with code ${code}`)));});
  console.log(`Restored SQL batch ${i+1}/${chunks.length}`);
 }
 console.log('Snapshot rows merged into D1. This did not delete rows absent from the snapshot.');
} finally {await fs.rm(tmp,{force:true});}
