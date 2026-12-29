import express from 'express';
import { httpServerHandler } from 'cloudflare:node';
import { env, waitUntil } from 'cloudflare:workers';
import { Buffer } from 'node:buffer';
import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import { randomUUID, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { normalizePhone, isValidTime, isAppointmentStatus, isValidDateOnly } from './domain.js';
import { getWhatsAppAlertConfig, sendHospitalWhatsAppAlert } from './whatsapp.js';

const app = express();
const APP_NAME = 'Saviour Ayush Hospital';
const OFFICE_PHONE = '7075911710';
const COOKIE = 'saviour_session';
const DEFAULT_BRANCHES = [
  { name: 'Main Branch', address: 'Tirupati, Andhra Pradesh, India', mapLink: '', reviewLink: '', phone: OFFICE_PHONE, timings: '' },
  { name: 'Second Branch', address: '', mapLink: '', reviewLink: '', phone: OFFICE_PHONE, timings: '' }
];
const DEFAULT_MESSAGES = [
  ['Thank you for visiting','Dear {name},\n\nWarm greetings from Saviour Ayush Hospitals.\n\nThank you for visiting us today. We hope you reached home comfortably and had a pleasant experience with our team.\n\nIf you have any questions about your visit or need help with your next appointment, simply reply to this message or call {branchPhone}.\n\nWith warm regards,\nSaviour Ayush Hospitals 🙏'],
  ['After your visit','Dear {name},\n\nWarm greetings from Saviour Ayush Hospitals.\n\nThank you for visiting us today. We hope you reached home comfortably and had a pleasant experience with our team.\n\nIf you have any questions about your visit or need help with your next appointment, simply reply to this message or call {branchPhone}.\n\nWith warm regards,\nSaviour Ayush Hospitals 🙏'],
  ['Enquiry received','Dear {name},\n\nThank you for getting in touch with Saviour Ayush Hospitals. We have received your enquiry. Our reception team will be happy to help with service information, timings and appointments.\n\nYou can reply to this message or call {branchPhone}.\n\nWarm regards,\nSaviour Ayush Hospitals'],
  ['Appointment confirmation','Dear {name},\n\nYour appointment at Saviour Ayush Hospitals is noted for {appointmentDate} at {appointmentTime}. We look forward to welcoming you.\n\nBranch: {branchName}\nDirections: {mapLink}\nFor any changes or assistance, please reply here or call {branchPhone}.\n\nRegards,\nSaviour Ayush Hospitals 🙏'],
  ['Appointment reminder','Dear {name},\n\nA friendly reminder about your appointment at Saviour Ayush Hospitals on {appointmentDate} at {appointmentTime}.\n\nWe look forward to seeing you. If you need to reschedule, please reply to this message or call {branchPhone}.\n\nDirections: {mapLink}\nSaviour Ayush Hospitals'],
  ['Treatment enquiry','Dear {name},\n\nThank you for your interest in Saviour Ayush Hospitals. We would be glad to share information about the services currently available at our clinic.\n\nPlease contact our reception team to discuss the available options and arrange a consultation. Our practitioner can guide you on suitability after a consultation.\n\nWarm regards,\nSaviour Ayush Hospitals · {branchPhone}'],
  ['Follow-up','Dear {name},\n\nWarm greetings from Saviour Ayush Hospitals. We are checking in after your recent visit. We hope you had a comfortable experience with our team.\n\nIf you have any questions or need help arranging your next appointment, please reply to this message or call {branchPhone}.\n\nThank you for choosing us. 🙏'],
  ['Feedback request','Dear {name},\n\nThank you for visiting Saviour Ayush Hospitals. We value your feedback and would appreciate hearing about your experience.\n\nYou can share your honest feedback here: {reviewLink}\n\nThank you for helping us improve.\nSaviour Ayush Hospitals'],
  ['Google review request','Dear {name},\n\nThank you for visiting Saviour Ayush Hospitals. We hope you had a pleasant experience with our team.\n\nWhen convenient, please share your honest feedback here: {reviewLink}\n\nYour feedback helps us improve our service. Thank you for your time. 🙏\nSaviour Ayush Hospitals'],
  ['Hospital location','Dear {name},\n\nThank you for contacting Saviour Ayush Hospitals. Here are the details for the {branchName}:\n{branchAddress}\nDirections: {mapLink}\nReception: {branchPhone}\n\nPlease reply if you need any assistance. We will be happy to help.'],
  ['Missed call','Dear {name},\n\nThank you for calling Saviour Ayush Hospitals. We are sorry we could not answer your call. Please reply here or call us again on {branchPhone}; our reception team will be happy to assist you.'],
  ['General information','Dear {name},\n\nThank you for reaching Saviour Ayush Hospitals. For information about our services, timings or appointments, please reply to this message or contact our reception team at {branchPhone}.\n\nWarm regards,\nSaviour Ayush Hospitals']
];
const DEFAULT_TREATMENTS = [
  { id:"service-full-body-massage-steam", title:"Full Body Massage + Steam", category:"Massage & steam", description:"A traditional full-body massage session followed by steam. Ask reception about current availability and confirm suitability with the practitioner.", actualPrice:"₹2,500", offerPrice:"₹2,000", price:'', duration:'', featured:true, active:true },
  { id:"service-podikizhi", title:"Podikizhi", category:"Kerala therapy", description:"A traditional Kerala therapy using prepared herbal boluses. Session details and suitability are discussed with the practitioner.", actualPrice:"₹2,500", offerPrice:"₹2,000", price:'', duration:'', featured:true, active:true },
  { id:"service-navarakizhi", title:"Navarakizhi", category:"Kerala therapy", description:"A traditional therapy using warm Navara rice preparations. Ask the practitioner whether this service is suitable for you.", actualPrice:"₹2,500", offerPrice:"₹2,000", price:'', duration:'', featured:false, active:true },
  { id:"service-shirodhara", title:"Shirodhara", category:"Kerala therapy", description:"A traditional Ayurvedic therapy involving a steady flow of liquid over the forehead. Availability and suitability are confirmed after consultation.", actualPrice:"₹3,000", offerPrice:"₹2,500", price:'', duration:'', featured:true, active:true },
  { id:"service-janu-vasti", title:"Janu Vasti", category:"Vasti therapy", description:"A traditional localized therapy for the knee area. Please discuss suitability and session details with the practitioner.", actualPrice:"₹1,500", offerPrice:"₹1,000", price:'', duration:'', featured:false, active:true },
  { id:"service-greeva-vasti", title:"Greeva Vasti", category:"Vasti therapy", description:"A traditional localized therapy for the neck area. Please discuss suitability and session details with the practitioner.", actualPrice:"₹1,000", offerPrice:"₹750", price:'', duration:'', featured:false, active:true },
  { id:"service-head-massage", title:"Head Massage", category:"Massage", description:"A head massage session. Ask reception about available timings and confirm details with the clinic team.", actualPrice:"₹1,000", offerPrice:"₹500", price:'', duration:'', featured:false, active:true },
  { id:"service-leg-foot-massage", title:"Leg and Foot Massage", category:"Massage", description:"A massage session focused on the legs and feet. Ask reception about current availability and session details.", actualPrice:"₹1,500", offerPrice:"₹1,000", price:'', duration:'', featured:false, active:true },
  { id:"service-any-part-massage", title:"Any Part Massage", category:"Massage", description:"A focused massage session for a selected area, subject to practitioner guidance and availability.", actualPrice:"₹1,000", offerPrice:"₹500", price:'', duration:'', featured:false, active:true },
  { id:"service-elakizhi", title:"Elakizhi", category:"Kerala therapy", description:"A traditional therapy using herbal leaf boluses. Session details and suitability are discussed with the practitioner.", actualPrice:"₹2,500", offerPrice:"₹2,000", price:'', duration:'', featured:false, active:true },
  { id:"service-urdwartanam", title:"Urdwartanam", category:"Ayurvedic therapy", description:"A traditional Ayurvedic powder-based therapy. Please consult the practitioner regarding suitability and session details.", actualPrice:"₹2,500", offerPrice:"₹2,000", price:'', duration:'', featured:false, active:true },
  { id:"service-nasyam", title:"Nasyam", category:"Panchakarma therapy", description:"A traditional Ayurvedic nasal therapy that is performed only when advised by the practitioner.", actualPrice:"₹800", offerPrice:"₹500", price:'', duration:'', featured:false, active:true },
  { id:"service-full-body-scrubbing", title:"Full Body Scrubbing", category:"Body care", description:"A body-care session listed by the clinic. Ask reception about the current session details and availability.", actualPrice:"₹2,500", offerPrice:"₹2,000", price:'', duration:'', featured:false, active:true },
  { id:"service-vasthi-enema", title:"Vasthi (Enema)", category:"Panchakarma therapy", description:"A traditional therapy that must only be considered and supervised by the practitioner after consultation.", actualPrice:"₹800", offerPrice:"₹500", price:'', duration:'', featured:false, active:true },
  { id:"service-dhanyamla-dhara", title:"Dhanyamla Dhara", category:"Kerala therapy", description:"A traditional Ayurvedic dhara therapy. Ask the practitioner about suitability and available session details.", actualPrice:"₹1,000", offerPrice:"₹800", price:'', duration:'', featured:false, active:true },
  { id:"service-naranga-kizhi", title:"Naranga Kizhi", category:"Kerala therapy", description:"A traditional therapy using prepared citrus-based boluses. Session details and suitability are discussed with the practitioner.", actualPrice:"₹800", offerPrice:"₹500", price:'', duration:'', featured:false, active:true },
  { id:"service-sowndharya-vardhini", title:"Sowndharya Vardhini", category:"Wellness & beauty", description:"Listed as a combined session: lite massage, Navara pasting and scrubbing. Confirm the exact session and suitability with the clinic.", actualPrice:"₹3,500", offerPrice:"₹3,000", price:'', duration:'', featured:false, active:true },
  { id:"service-raktha-moksham", title:"Raktha Moksham (Varikos Treatment)", category:"Traditional therapy", description:"Listed by the clinic as Raktha Moksham (Varikos Treatment). Requires practitioner assessment; confirm availability and suitability before booking.", actualPrice:"₹1,800", offerPrice:"₹1,500", price:'', duration:'', featured:false, active:true },
];

app.disable('x-powered-by');
app.use(express.json({ limit: '6mb' }));
app.use(cookieParser());
app.use((req,res,next)=>{ res.set('Cache-Control','no-store'); res.set('X-Content-Type-Options','nosniff'); res.set('X-Frame-Options','DENY'); res.set('Referrer-Policy','no-referrer'); res.set('Permissions-Policy','camera=(), microphone=(), geolocation=()'); res.set('Cross-Origin-Opener-Policy','same-origin'); next(); });
app.use('/api',(req,res,next)=>{
  if (!['GET','HEAD','OPTIONS'].includes(req.method)) {
    const origin=req.get('origin');
    try {
      const parsed = new URL(origin || '');
      const sameHost = parsed.host === req.get('host');
      const localDevelopment = sameHost && ['localhost','127.0.0.1'].includes(parsed.hostname) && ['http:','https:'].includes(parsed.protocol);
      if (!sameHost || (parsed.protocol !== 'https:' && !localDevelopment)) return res.status(403).json({error:'Request origin could not be verified.'});
    } catch { return res.status(403).json({error:'Request origin could not be verified.'}); }
  }
  next();
});
const nowISO=()=>new Date().toISOString();
const clean=(v,n=100)=>String(v??'').trim().slice(0,n);
const validHttpsLink=(value)=>{const link=clean(value,300);if(!link)return true;try{return new URL(link).protocol==='https:';}catch{return false;}};
const validDate=(v,optional=false)=>{
  if((v===undefined||v===null||v==='')&&optional)return null;
  const input=String(v??'').slice(0,10);
  if(!isValidDateOnly(input))return undefined;
  return input;
};
const indiaDate=(date=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
const addDays=(iso,delta)=>{const d=new Date(`${iso}T00:00:00Z`);d.setUTCDate(d.getUTCDate()+delta);return d.toISOString().slice(0,10);};
const safeEqual=(a,b)=>{const x=createHash('sha256').update(String(a)).digest();const y=createHash('sha256').update(String(b)).digest();return timingSafeEqual(x,y);};
async function hashPassword(password){const salt=randomBytes(16);const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:100000,hash:'SHA-256'},key,256);return `pbkdf2$100000$${salt.toString('base64')}$${Buffer.from(bits).toString('base64')}`;}
async function verifyPassword(password,stored){try{const [scheme,rounds,saltB64,hashB64]=stored.split('$');if(scheme!=='pbkdf2'||Number(rounds)!==100000)return false;const salt=Buffer.from(saltB64,'base64');const expected=Buffer.from(hashB64,'base64');const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:100000,hash:'SHA-256'},key,256);const actual=Buffer.from(bits);return actual.length===expected.length&&timingSafeEqual(actual,expected);}catch{return false;}}
const userFromRow=r=>r?({_id:r.id,id:r.id,username:r.username,displayName:r.display_name,role:r.role,mustChangePassword:!!r.must_change_password}):null;
const tokenFor=u=>jwt.sign({sub:u.id,role:u.role,sv:u.session_version||0},env.JWT_SECRET,{expiresIn:'12h',issuer:'saviour-ayush-reception'});
function setCookie(res,u){res.cookie(COOKIE,tokenFor(u),{httpOnly:true,secure:true,sameSite:'strict',path:'/',maxAge:12*60*60*1000});}
function clearCookie(res){res.clearCookie(COOKIE,{httpOnly:true,secure:true,sameSite:'strict',path:'/'});}
async function auth(req,res,next){try{const t=req.cookies?.[COOKIE];if(!t)return res.status(401).json({error:'Please sign in.'});const p=jwt.verify(t,env.JWT_SECRET,{issuer:'saviour-ayush-reception'});const u=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(p.sub).first();if(!u||!u.active)return res.status(401).json({error:'Your account is inactive. Contact the administrator.'});if((p.sv||0)!==u.session_version)return res.status(401).json({error:'Your login has changed. Please sign in again.'});req.user=u;next();}catch{return res.status(401).json({error:'Your session expired. Please sign in again.'});}}
const admin=(req,res,next)=>req.user?.role==='admin'?next():res.status(403).json({error:'Administrator access required.'});

function scheduleHospitalWhatsAppAlert({ event, branch }) {
  const config = getWhatsAppAlertConfig(env);
  if (!config.configured) return;
  const task = sendHospitalWhatsAppAlert(env, { event, branch })
    .then(result => console.log('WHATSAPP_HOSPITAL_ALERT_ACCEPTED', result.messageId || 'accepted'))
    .catch(error => console.error('WHATSAPP_HOSPITAL_ALERT_FAILED', error.code || 'SEND_FAILED', error.message));
  waitUntil(task);
}
function patientRow(r){return {_id:r.id,id:r.id,patientName:r.patient_name,phone:r.phone,visitDate:r.visit_date,purpose:r.purpose,branch:r.branch,patientLocation:r.patient_location||'',appointmentDate:r.appointment_date,followUpDate:r.follow_up_date,followUpStatus:r.follow_up_status,shortNote:r.short_note||'',createdBy:r.created_by,createdByName:r.created_by_name,createdAt:r.created_at,archivedAt:r.archived_at||null};}
async function recordAttempt(ip){const now=Date.now();const row=await env.DB.prepare('SELECT attempts,window_start FROM login_attempts WHERE ip=?').bind(ip).first();if(!row||now-row.window_start>900000){await env.DB.prepare('INSERT OR REPLACE INTO login_attempts(ip,attempts,window_start) VALUES(?,?,?)').bind(ip,1,now).run();return false;}if(row.attempts>=8)return true;await env.DB.prepare('UPDATE login_attempts SET attempts=attempts+1 WHERE ip=?').bind(ip).run();return false;}
app.get('/api/status',async(req,res)=>{const row=await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();res.json({appName:APP_NAME,setupRequired:row.n===0});});
app.post('/api/setup',async(req,res)=>{try{const setupIp=`setup:${req.get('CF-Connecting-IP')||'unknown'}`;if(await recordAttempt(setupIp))return res.status(429).json({error:'Too many setup attempts. Please try again after 15 minutes.'});const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();if(count.n)return res.status(403).json({error:'Initial setup is already complete.'});const key=clean(req.body.setupKey,200),username=clean(req.body.username,40).toLowerCase(),display=clean(req.body.displayName,60),password=String(req.body.password||'');if(!env.SETUP_KEY||!safeEqual(key,env.SETUP_KEY))return res.status(403).json({error:'The setup key is incorrect.'});if(!/^[a-z0-9._-]{3,40}$/.test(username))return res.status(400).json({error:'Username must be 3–40 characters using letters, numbers, dots, underscores or hyphens.'});if(display.length<2||password.length<12)return res.status(400).json({error:'Enter your name and a password with at least 12 characters.'});const id=randomUUID(),created=nowISO();await env.DB.prepare('INSERT OR IGNORE INTO settings(key,value,updated_at) VALUES(?,?,?)').bind('branches',JSON.stringify(DEFAULT_BRANCHES),created).run();const messageCount=await env.DB.prepare('SELECT COUNT(*) AS n FROM messages').first();if(messageCount.n===0){for(const [title,body] of DEFAULT_MESSAGES)await env.DB.prepare('INSERT INTO messages(id,title,body,active,created_at) VALUES(?,?,?,?,?)').bind(randomUUID(),title,body,1,created).run();}const passwordHash=await hashPassword(password);await env.DB.prepare('INSERT INTO users(id,username,display_name,password_hash,role,active,must_change_password,session_version,created_at) VALUES(?,?,?,?,?,?,?,?,?)').bind(id,username,display,passwordHash,'admin',1,0,0,created).run();const u={id,username,display_name:display,role:'admin',must_change_password:0,session_version:0};setCookie(res,u);res.json({user:userFromRow(u)});}catch(e){console.error('SETUP_FAILURE',e?.message||String(e),e?.stack);res.status(500).json({error:'Could not finish setup. Check Worker logs for SETUP_FAILURE.'});}});
app.post('/api/login',async(req,res)=>{const ip=req.get('CF-Connecting-IP')||'unknown';if(await recordAttempt(ip))return res.status(429).json({error:'Too many login attempts. Please try again after 15 minutes.'});const username=clean(req.body.username,40).toLowerCase(),password=String(req.body.password||'');const u=await env.DB.prepare('SELECT * FROM users WHERE username=?').bind(username).first();if(!u||!u.active||!(await verifyPassword(password,u.password_hash)))return res.status(401).json({error:'Username or password is incorrect.'});await env.DB.prepare('DELETE FROM login_attempts WHERE ip=?').bind(ip).run();setCookie(res,u);res.json({user:userFromRow(u)});});
app.post('/api/logout',auth,(req,res)=>{clearCookie(res);res.json({ok:true});});
app.get('/api/me',auth,(req,res)=>res.json({user:userFromRow(req.user)}));
app.post('/api/change-password',auth,async(req,res)=>{const current=String(req.body.currentPassword||''),next=String(req.body.newPassword||'');if(next.length<12)return res.status(400).json({error:'New password must contain at least 12 characters.'});if(!(await verifyPassword(current,req.user.password_hash)))return res.status(400).json({error:'Current password is incorrect.'});const hash=await hashPassword(next);await env.DB.prepare('UPDATE users SET password_hash=?,must_change_password=0,session_version=session_version+1 WHERE id=?').bind(hash,req.user.id).run();const u=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(req.user.id).first();setCookie(res,u);res.json({user:userFromRow(u)});});
app.get('/api/summary',auth,async(req,res)=>{const start=indiaDate(),tomorrow=addDays(start,1),month=start.slice(0,7);const [total,todayN,monthN,pending]=await Promise.all([env.DB.prepare('SELECT COUNT(*) n FROM patients WHERE archived_at IS NULL').first(),env.DB.prepare('SELECT COUNT(*) n FROM patients WHERE archived_at IS NULL AND visit_date>=? AND visit_date<?').bind(start,tomorrow).first(),env.DB.prepare("SELECT COUNT(*) n FROM patients WHERE archived_at IS NULL AND substr(visit_date,1,7)=?").bind(month).first(),env.DB.prepare("SELECT COUNT(*) n FROM patients WHERE archived_at IS NULL AND follow_up_status='Pending'").first()]);res.json({total:total.n,today:todayN.n,month:monthN.n,pending:pending.n});});
app.get('/api/owner/overview',auth,admin,async(req,res)=>{
  const day=indiaDate(),tomorrow=addDays(day,1),weekEnd=addDays(day,7),month=day.slice(0,7),since=addDays(day,-29);
  const [todayAppointments,upcomingAppointments,newProfiles,openTasks,branchActivity,appointmentStates]=await Promise.all([
    env.DB.prepare("SELECT COUNT(*) n FROM appointments WHERE appointment_date>=? AND appointment_date<? AND status NOT IN ('Cancelled')").bind(day,tomorrow).first(),
    env.DB.prepare("SELECT COUNT(*) n FROM appointments WHERE appointment_date>=? AND appointment_date<? AND status IN ('Scheduled','Confirmed')").bind(day,weekEnd).first(),
    env.DB.prepare("SELECT COUNT(*) n FROM patient_profiles WHERE archived_at IS NULL AND substr(created_at,1,7)=?").bind(month).first(),
    env.DB.prepare("SELECT COUNT(*) n FROM reception_tasks WHERE status NOT IN ('Done','Cancelled')").first(),
    env.DB.prepare("SELECT branch,COUNT(*) visits FROM patients WHERE archived_at IS NULL AND visit_date>=? GROUP BY branch ORDER BY visits DESC").bind(since).all(),
    env.DB.prepare("SELECT status,COUNT(*) total FROM appointments WHERE appointment_date>=? AND appointment_date<? GROUP BY status ORDER BY total DESC").bind(day,weekEnd).all()
  ]);
  res.json({date:day,todayAppointments:todayAppointments.n||0,upcomingAppointments:upcomingAppointments.n||0,newProfiles:newProfiles.n||0,openTasks:openTasks.n||0,branchActivity:branchActivity.results,appointmentStates:appointmentStates.results});
});
app.get('/api/admin/whatsapp/status',auth,admin,async(req,res)=>{
  const config=getWhatsAppAlertConfig(env);
  const maskedRecipient=config.recipient?`••••••${config.recipient.slice(-4)}`:null;
  res.json({configured:config.configured,recipient:maskedRecipient,templateName:config.templateName,languageCode:config.languageCode,missingFields:config.missingFields});
});
app.post('/api/admin/whatsapp/test',auth,admin,async(req,res)=>{
  try {
    const result=await sendHospitalWhatsAppAlert(env,{event:'Test alert from the reception system',branch:'Configuration test'});
    res.json({ok:true,accepted:result.accepted,messageId:result.messageId});
  } catch(error) {
    const status=error.code==='WHATSAPP_NOT_CONFIGURED'?409:502;
    res.status(status).json({error:error.message||'WhatsApp test alert failed.'});
  }
});

app.get('/api/patients',auth,async(req,res)=>{
  const q=clean(req.query.q,100),branch=clean(req.query.branch,70),follow=req.query.followUp==='pending',archived=req.query.archived==='1';
  if(archived&&req.user.role!=='admin')return res.status(403).json({error:'Administrator access required to view archived records.'});
  let sql='SELECT * FROM patients WHERE ',args=[];
  sql += archived ? 'archived_at IS NOT NULL' : "archived_at IS NULL AND (profile_id IS NULL OR profile_id NOT IN (SELECT id FROM patient_profiles WHERE archived_at IS NOT NULL))";
  if(q){sql+=' AND (patient_name LIKE ? OR phone LIKE ? OR patient_location LIKE ?)';const pat='%'+q+'%';args.push(pat,pat,pat);}
  if(branch){sql+=' AND branch=?';args.push(branch);}
  if(follow){sql+=" AND follow_up_status='Pending'";}
  sql+=' ORDER BY visit_date DESC,created_at DESC LIMIT 250';
  const out=await env.DB.prepare(sql).bind(...args).all();res.json({patients:out.results.map(patientRow)});
});
app.post('/api/patients',auth,async(req,res)=>{
  try {
    const b=req.body,name=clean(b.patientName,90),phone=clean(b.phone,20).replace(/[\s()-]/g,''),visit=validDate(b.visitDate),purpose=clean(b.purpose,40),branch=clean(b.branch,70);
    if(name.length<2)return res.status(400).json({error:'Enter the patient name.'});
    if(!/^[+]?[0-9]{10,15}$/.test(phone))return res.status(400).json({error:'Enter a valid phone number including country code when needed.'});
    if(!visit)return res.status(400).json({error:'Select a valid visit date.'});
    if(!['General Enquiry','Treatment Enquiry','Appointment','Existing Patient','Other'].includes(purpose))return res.status(400).json({error:'Select a valid visit purpose.'});
    if(!branch)return res.status(400).json({error:'Select a branch.'});
    const appt=validDate(b.appointmentDate,true),follow=validDate(b.followUpDate,true),appointmentTime=clean(b.appointmentTime,5);
    if(appt===undefined||follow===undefined)return res.status(400).json({error:'Check the appointment or follow-up date.'});
    if(purpose==='Appointment'&&!appt)return res.status(400).json({error:'Choose the appointment date before saving this appointment visit.'});
    if(appointmentTime&&!isValidTime(appointmentTime))return res.status(400).json({error:'Enter the appointment time in a valid 24-hour format.'});
    const normalized=normalizePhone(phone); let profileId=clean(b.profileId,80),patientLocation=clean(b.patientLocation,100);
    const writes=[];
    if(profileId){
      const profile=await env.DB.prepare('SELECT * FROM patient_profiles WHERE id=?').bind(profileId).first();
      if(!profile)return res.status(404).json({error:'Selected patient profile was not found. Search again.'});
      if(profile.archived_at)return res.status(409).json({error:'This patient profile is archived. Restore it before adding a new visit.'});
      if(profile.patient_name!==name)return res.status(400).json({error:'The selected profile name is fixed for this visit. Edit the patient profile first if the name needs correction.'});
      if(profile.normalized_phone!==normalized)return res.status(400).json({error:'The selected patient does not match this phone number.'});
      patientLocation=patientLocation||profile.patient_location||'';
      if(patientLocation!==(profile.patient_location||'')){
        const updated=nowISO();
        writes.push(env.DB.prepare('UPDATE patient_profiles SET patient_location=?,updated_at=? WHERE id=?').bind(patientLocation,updated,profileId));
        writes.push(env.DB.prepare('UPDATE patients SET patient_location=? WHERE profile_id=?').bind(patientLocation,profileId));
      }
      if(b.marketingConsent===true&&!profile.marketing_consent)writes.push(env.DB.prepare('UPDATE patient_profiles SET marketing_consent=1,consent_at=?,consent_source=?,updated_at=? WHERE id=?').bind(nowISO(),'Reception form',nowISO(),profileId));
    } else {
      profileId=randomUUID();
      const consent=b.marketingConsent===true,createdAt=nowISO();
      writes.push(env.DB.prepare('INSERT INTO patient_profiles(id,patient_name,phone,normalized_phone,patient_location,birthday,anniversary,marketing_consent,consent_at,consent_source,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind(profileId,name,phone,normalized,patientLocation,null,null,consent?1:0,consent?createdAt:null,consent?'Reception form':'',createdAt,createdAt));
    }
    const id=randomUUID(),created=nowISO(),status=['Not needed','Pending','Contacted','Completed'].includes(b.followUpStatus)?b.followUpStatus:'Not needed';
    writes.push(env.DB.prepare('INSERT INTO patients(id,profile_id,patient_name,phone,visit_date,purpose,branch,patient_location,appointment_date,follow_up_date,follow_up_status,short_note,created_by,created_by_name,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,profileId,name,phone,visit,purpose,branch,patientLocation,appt,follow,status,clean(b.shortNote,240),req.user.id,req.user.display_name,created));
    if(appt)writes.push(env.DB.prepare('INSERT INTO appointments(id,profile_id,patient_name,phone,appointment_date,appointment_time,branch,status,note,created_by,created_by_name,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(randomUUID(),profileId,name,phone,appt,appointmentTime,branch,'Scheduled','',req.user.id,req.user.display_name,created,created));
    await env.DB.batch(writes);
    await audit('patient.visit.created','visit',id,`Patient visit registered at ${branch}`,req.user);
    scheduleHospitalWhatsAppAlert({
      event: appt ? 'A new patient visit and appointment were recorded' : `A new ${purpose.toLowerCase()} was recorded`,
      branch
    });
    const row=await env.DB.prepare('SELECT * FROM patients WHERE id=?').bind(id).first();
    res.status(201).json({patient:patientRow(row),profileId});
  } catch(e){console.error('PATIENT_CREATE',e?.message||String(e));res.status(500).json({error:'Could not save this visit. No partial patient record should be created. Check Worker logs for the database error.'});}
});
app.patch('/api/patients/:id',auth,async(req,res)=>{
  try{
    const old=await env.DB.prepare('SELECT * FROM patients WHERE id=?').bind(req.params.id).first();
    if(!old)return res.status(404).json({error:'Patient visit not found.'});
    if(old.archived_at)return res.status(409).json({error:'Restore this visit before editing it.'});
    const b=req.body,name=clean(b.patientName??old.patient_name,90),phone=clean(b.phone??old.phone,20).replace(/[\s()-]/g,''),visit=validDate(b.visitDate??old.visit_date),purpose=clean(b.purpose??old.purpose,40),branch=clean(b.branch??old.branch,70);
    if(name.length<2)return res.status(400).json({error:'Enter the patient name.'});
    if(!/^[+]?[0-9]{10,15}$/.test(phone))return res.status(400).json({error:'Enter a valid phone number.'});
    if(!visit)return res.status(400).json({error:'Select a valid visit date.'});
    if(!['General Enquiry','Treatment Enquiry','Appointment','Existing Patient','Other'].includes(purpose))return res.status(400).json({error:'Select a valid visit purpose.'});
    if(!branch)return res.status(400).json({error:'Select a branch.'});
    const appt=validDate(b.appointmentDate??old.appointment_date,true),follow=validDate(b.followUpDate??old.follow_up_date,true);
    if(appt===undefined||follow===undefined)return res.status(400).json({error:'Check appointment and follow-up dates.'});
    const status=['Not needed','Pending','Contacted','Completed'].includes(b.followUpStatus??old.follow_up_status)?(b.followUpStatus??old.follow_up_status):'Not needed';
    const location=clean(b.patientLocation??old.patient_location,100),note=clean(b.shortNote??old.short_note,240),normalized=normalizePhone(phone),now=nowISO();
    const updates=[env.DB.prepare('UPDATE patients SET patient_name=?,phone=?,visit_date=?,purpose=?,branch=?,patient_location=?,appointment_date=?,follow_up_date=?,follow_up_status=?,short_note=? WHERE id=?')
      .bind(name,phone,visit,purpose,branch,location,appt,follow,status,note,old.id)];
    if(old.profile_id){
      updates.push(env.DB.prepare('UPDATE patient_profiles SET patient_name=?,phone=?,normalized_phone=?,patient_location=?,updated_at=? WHERE id=?').bind(name,phone,normalized,location,now,old.profile_id));
      updates.push(env.DB.prepare('UPDATE patients SET patient_name=?,phone=?,patient_location=? WHERE profile_id=?').bind(name,phone,location,old.profile_id));
      updates.push(env.DB.prepare('UPDATE appointments SET patient_name=?,phone=? WHERE profile_id=?').bind(name,phone,old.profile_id));
    }
    await env.DB.batch(updates);
    await audit('patient.visit.updated','visit',old.id,`Patient visit updated at ${branch}`,req.user);
    const row=await env.DB.prepare('SELECT * FROM patients WHERE id=?').bind(old.id).first();res.json({patient:patientRow(row)});
  }catch(e){console.error('PATIENT_UPDATE',e?.message||String(e));res.status(500).json({error:'Could not update this visit. Please try again.'});}
});
app.patch('/api/patients/:id/archive',auth,admin,async(req,res)=>{
  const old=await env.DB.prepare('SELECT id,archived_at FROM patients WHERE id=?').bind(req.params.id).first();
  if(!old)return res.status(404).json({error:'Patient visit not found.'});
  if(old.archived_at)return res.status(409).json({error:'This visit is already archived.'});
  await env.DB.prepare('UPDATE patients SET archived_at=?,archived_by=?,archive_reason=? WHERE id=?').bind(nowISO(),req.user.id,clean(req.body.reason||'Archived by administrator',180),old.id).run();
  await audit('patient.visit.archived','visit',old.id,'Patient visit moved to archive',req.user);
  res.json({ok:true,archived:true});
});
app.patch('/api/patients/:id/restore',auth,admin,async(req,res)=>{
  const old=await env.DB.prepare('SELECT id,archived_at FROM patients WHERE id=?').bind(req.params.id).first();
  if(!old)return res.status(404).json({error:'Patient visit not found.'});
  if(!old.archived_at)return res.status(409).json({error:'This visit is already active.'});
  await env.DB.prepare('UPDATE patients SET archived_at=NULL,archived_by=NULL,archive_reason=NULL WHERE id=?').bind(old.id).run();
  await audit('patient.visit.restored','visit',old.id,'Patient visit restored from archive',req.user);
  res.json({ok:true,archived:false});
});
app.patch('/api/patients/:id/follow-up',auth,async(req,res)=>{const status=clean(req.body.status,30);if(!['Not needed','Pending','Contacted','Completed'].includes(status))return res.status(400).json({error:'Invalid follow-up status.'});await env.DB.prepare('UPDATE patients SET follow_up_status=? WHERE id=? AND archived_at IS NULL').bind(status,req.params.id).run();const row=await env.DB.prepare('SELECT * FROM patients WHERE id=? AND archived_at IS NULL').bind(req.params.id).first();if(!row)return res.status(404).json({error:'Patient record not found.'});res.json({patient:patientRow(row)});});
app.get('/api/branches',auth,async(req,res)=>{
  const row=await env.DB.prepare("SELECT value FROM settings WHERE key='branches'").first();
  let branches=DEFAULT_BRANCHES;
  try{if(row){const parsed=JSON.parse(row.value);if(Array.isArray(parsed))branches=parsed;}}catch{}
  res.json({branches:branches.filter(b=>b&&b.name).map(b=>({...b,phone:clean(b.phone,20)||OFFICE_PHONE,timings:clean(b.timings,120)}))});
});
app.put('/api/branches',auth,admin,async(req,res)=>{
  const bs=Array.isArray(req.body.branches)?req.body.branches.slice(0,5):[];
  if(!bs.length||bs.some(b=>!clean(b.name,70)))return res.status(400).json({error:'Enter at least one branch name.'});
  if(bs.some(b=>!validHttpsLink(b.mapLink)||!validHttpsLink(b.reviewLink)))return res.status(400).json({error:'Google Maps and review links must be valid HTTPS links.'});
  const value=bs.map(b=>({name:clean(b.name,70),address:clean(b.address,180),mapLink:clean(b.mapLink,300),reviewLink:clean(b.reviewLink,300),phone:clean(b.phone,20)||OFFICE_PHONE,timings:clean(b.timings,120)}));
  await env.DB.prepare('INSERT INTO settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at').bind('branches',JSON.stringify(value),nowISO()).run();
  res.json({branches:value});
});
app.get('/api/treatments',auth,async(req,res)=>{const row=await env.DB.prepare("SELECT value FROM settings WHERE key='treatments'").first();let treatments=DEFAULT_TREATMENTS;if(row){try{const parsed=JSON.parse(row.value);if(Array.isArray(parsed))treatments=parsed;}catch{}}res.json({treatments});});
app.put('/api/treatments',auth,admin,async(req,res)=>{const source=Array.isArray(req.body.treatments)?req.body.treatments.slice(0,40):[];const treatments=source.map((t,i)=>({id:clean(t.id,80)||randomUUID(),title:clean(t.title,90),category:clean(t.category||'General',50),description:clean(t.description,500),duration:clean(t.duration,40),price:clean(t.price,40),actualPrice:clean(t.actualPrice,40),offerPrice:clean(t.offerPrice,40),featured:t.featured===true,active:t.active!==false,sort:i}));if(treatments.some(t=>!t.title||!t.description))return res.status(400).json({error:'Each treatment needs a name and a short description.'});await env.DB.prepare("INSERT INTO settings(key,value,updated_at) VALUES('treatments',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(JSON.stringify(treatments),nowISO()).run();await audit('treatments.updated','settings','treatments',`${treatments.length} treatment entries saved`,req.user);res.json({treatments});});
app.get('/api/messages',auth,async(req,res)=>{
  const afterTitle='After your visit';
  const after=await env.DB.prepare('SELECT id FROM messages WHERE lower(title)=lower(?) LIMIT 1').bind(afterTitle).first();
  if(!after){const body=DEFAULT_MESSAGES.find(x=>x[0]===afterTitle)[1];await env.DB.prepare('INSERT INTO messages(id,title,body,active,created_at) VALUES(?,?,?,?,?)').bind('default-after-visit',afterTitle,body,1,nowISO()).run();}
  const updateTitle='Appointment time update';
  const update=await env.DB.prepare('SELECT id FROM messages WHERE lower(title)=lower(?) LIMIT 1').bind(updateTitle).first();
  if(!update){const body='Dear {name},\n\nA quick update about your appointment at Saviour Ayush Hospitals.\n\nYour revised appointment is {appointmentDate} at {appointmentTime}.\n\nPlease reply to confirm whether this time works for you. If it does not, we will help arrange another available slot.\n\nBranch: {branchName}\nDirections: {mapLink}\nReception: {branchPhone}\n\nWe apologise for any inconvenience.\nSaviour Ayush Hospitals 🙏';await env.DB.prepare('INSERT INTO messages(id,title,body,active,created_at) VALUES(?,?,?,?,?)').bind('default-appointment-time-update',updateTitle,body,1,nowISO()).run();}
  const rows=await env.DB.prepare('SELECT * FROM messages WHERE active=1 ORDER BY created_at').all();res.json({messages:rows.results.map(r=>({_id:r.id,id:r.id,title:r.title,body:r.body,active:!!r.active,createdAt:r.created_at}))});
});
app.post('/api/messages',auth,admin,async(req,res)=>{const title=clean(req.body.title,60),body=clean(req.body.body,1500);if(!title||!body)return res.status(400).json({error:'Enter a message title and text.'});const id=randomUUID(),created=nowISO();await env.DB.prepare('INSERT INTO messages(id,title,body,active,created_at) VALUES(?,?,?,?,?)').bind(id,title,body,1,created).run();await audit('message.template.created','message',id,`Template created: ${title}`,req.user);res.status(201).json({message:{_id:id,id,title,body,active:true,createdAt:created}});});
app.patch('/api/messages/:id',auth,admin,async(req,res)=>{const title=clean(req.body.title,60),body=clean(req.body.body,1500);if(!title||!body)return res.status(400).json({error:'Enter a message title and text.'});const out=await env.DB.prepare('UPDATE messages SET title=?,body=? WHERE id=? AND active=1').bind(title,body,req.params.id).run();if(!out.meta?.changes)return res.status(404).json({error:'Active message template not found.'});await audit('message.template.updated','message',req.params.id,`Template updated: ${title}`,req.user);const row=await env.DB.prepare('SELECT * FROM messages WHERE id=?').bind(req.params.id).first();res.json({message:{_id:row.id,id:row.id,title:row.title,body:row.body,active:!!row.active,createdAt:row.created_at}});});
app.delete('/api/messages/:id',auth,admin,async(req,res)=>{const out=await env.DB.prepare('UPDATE messages SET active=0 WHERE id=? AND active=1').bind(req.params.id).run();if(!out.meta?.changes)return res.status(404).json({error:'Active message template not found.'});await audit('message.template.archived','message',req.params.id,'Message template archived',req.user);res.json({ok:true,archived:true});});
app.get('/api/staff',auth,admin,async(req,res)=>{const rows=await env.DB.prepare('SELECT id,username,display_name,role,active,created_at FROM users ORDER BY created_at').all();res.json({users:rows.results.map(r=>({_id:r.id,id:r.id,username:r.username,displayName:r.display_name,role:r.role,active:!!r.active,createdAt:r.created_at}))});});
app.post('/api/staff',auth,admin,async(req,res)=>{const username=clean(req.body.username,40).toLowerCase(),display=clean(req.body.displayName,60),password=String(req.body.password||'');if(!/^[a-z0-9._-]{3,40}$/.test(username)||display.length<2||password.length<12)return res.status(400).json({error:'Use a 3–40 character username, a display name and a password with at least 12 characters.'});const exists=await env.DB.prepare('SELECT id FROM users WHERE username=?').bind(username).first();if(exists)return res.status(409).json({error:'That username is already in use.'});const id=randomUUID(),created=nowISO();await env.DB.prepare('INSERT INTO users(id,username,display_name,password_hash,role,active,must_change_password,session_version,created_at) VALUES(?,?,?,?,?,?,?,?,?)').bind(id,username,display,await hashPassword(password),'staff',1,1,0,created).run();res.status(201).json({user:{_id:id,id,username,displayName:display,role:'staff',mustChangePassword:true}});});
app.patch('/api/staff/:id/active',auth,admin,async(req,res)=>{if(req.user.id===req.params.id)return res.status(400).json({error:'You cannot deactivate your own account.'});const u=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(req.params.id).first();if(!u)return res.status(404).json({error:'Staff account not found.'});const active=req.body.active?1:0;await env.DB.prepare('UPDATE users SET active=?,session_version=session_version+1 WHERE id=?').bind(active,u.id).run();res.json({user:{id:u.id,username:u.username,displayName:u.display_name,role:u.role,active:!!active}});});
app.patch('/api/staff/:id/password',auth,admin,async(req,res)=>{const password=String(req.body.password||'');if(password.length<12)return res.status(400).json({error:'Temporary password must contain at least 12 characters.'});const u=await env.DB.prepare("SELECT * FROM users WHERE id=? AND role='staff'").bind(req.params.id).first();if(!u)return res.status(404).json({error:'Staff account not found.'});await env.DB.prepare('UPDATE users SET password_hash=?,must_change_password=1,session_version=session_version+1 WHERE id=?').bind(await hashPassword(password),u.id).run();res.json({ok:true});});
app.get('/api/export.csv',auth,admin,async(req,res)=>{const rows=await env.DB.prepare('SELECT * FROM patients WHERE archived_at IS NULL ORDER BY visit_date DESC LIMIT 10000').all();const fields=['Patient Name','Phone','Visit Date','Purpose','Branch','Patient Location','Appointment Date','Follow-up Date','Follow-up Status','Added By','Created At'];const q=v=>{let s=String(v??'');if(/^[\s]*[=+@\-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};const lines=[fields.map(q).join(',')];for(const p of rows.results)lines.push([p.patient_name,p.phone,p.visit_date,p.purpose,p.branch,p.patient_location,p.appointment_date,p.follow_up_date,p.follow_up_status,p.created_by_name,p.created_at].map(q).join(','));res.set('Content-Type','text/csv; charset=utf-8');res.set('Content-Disposition','attachment; filename="saviour-patient-register.csv"');res.send('\uFEFF'+lines.join('\n'));});

// -------------------------- Patient and operations modules --------------------------
async function audit(action,type,id,details='',user=null){
  try{await env.DB.prepare('INSERT INTO audit_logs(id,user_id,user_name,action,entity_type,entity_id,details,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .bind(randomUUID(),user?.id||null,user?.display_name||'System',action,type,String(id||''),clean(details,240),nowISO()).run();}catch(e){console.warn('AUDIT_WRITE_FAILED',e?.message||String(e));}
}
function profileRow(r){return {id:r.id,patientName:r.patient_name,phone:r.phone,normalizedPhone:r.normalized_phone,patientLocation:r.patient_location||'',birthday:r.birthday||'',anniversary:r.anniversary||'',marketingConsent:!!r.marketing_consent,consentAt:r.consent_at||null,createdAt:r.created_at,updatedAt:r.updated_at,archivedAt:r.archived_at||null,archiveReason:r.archive_reason||''};}
app.get('/api/patient-profiles',auth,async(req,res)=>{
  const phone=normalizePhone(req.query.phone||''); if(!phone)return res.json({profiles:[]});
  const rows=await env.DB.prepare('SELECT * FROM patient_profiles WHERE normalized_phone=? AND archived_at IS NULL ORDER BY created_at DESC LIMIT 30').bind(phone).all();
  res.json({profiles:rows.results.map(profileRow)});
});
app.post('/api/patient-profiles',auth,async(req,res)=>{
  const b=req.body,name=clean(b.patientName,90),phone=clean(b.phone,20).replace(/[\s()-]/g,''),normalized=normalizePhone(phone);
  if(name.length<2||normalized.length<10||normalized.length>15)return res.status(400).json({error:'Enter a patient name and valid phone number.'});
  const id=randomUUID(),now=nowISO(),birthday=validDate(b.birthday,true),anniversary=validDate(b.anniversary,true);
  if(birthday===undefined||anniversary===undefined)return res.status(400).json({error:'Check the birthday or anniversary date.'});
  await env.DB.prepare('INSERT INTO patient_profiles(id,patient_name,phone,normalized_phone,patient_location,birthday,anniversary,marketing_consent,consent_at,consent_source,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id,name,phone,normalized,clean(b.patientLocation,100),birthday,anniversary,b.marketingConsent===true?1:0,b.marketingConsent===true?now:null,b.marketingConsent===true?'Reception form':'',now,now).run();
  await audit('patient.profile.created','profile',id,'Patient profile created',req.user);
  const row=await env.DB.prepare('SELECT * FROM patient_profiles WHERE id=?').bind(id).first();res.status(201).json({profile:profileRow(row)});
});
app.get('/api/patient-profiles/search',auth,async(req,res)=>{
  const q=clean(req.query.q,100),archived=req.query.archived==='1';if(archived&&req.user.role!=='admin')return res.status(403).json({error:'Administrator access required to view archived profiles.'});if(q.length<2)return res.json({profiles:[]});const like='%'+q+'%';
  const rows=await env.DB.prepare(`SELECT * FROM patient_profiles WHERE ${archived?'archived_at IS NOT NULL':'archived_at IS NULL'} AND (patient_name LIKE ? OR phone LIKE ?) ORDER BY patient_name LIMIT 50`).bind(like,like).all();res.json({profiles:rows.results.map(profileRow)});
});
app.get('/api/patient-profiles/:id',auth,async(req,res)=>{
  const row=await env.DB.prepare('SELECT * FROM patient_profiles WHERE id=?').bind(req.params.id).first();if(!row)return res.status(404).json({error:'Patient profile not found.'});
  const visits=await env.DB.prepare("SELECT * FROM patients WHERE profile_id=? AND (archived_at IS NULL OR archive_reason='Patient profile archived') ORDER BY visit_date DESC,created_at DESC LIMIT 500").bind(row.id).all();
  res.json({profile:profileRow(row),visits:visits.results.map(patientRow)});
});
app.patch('/api/patient-profiles/:id',auth,async(req,res)=>{
  const b=req.body,old=await env.DB.prepare('SELECT * FROM patient_profiles WHERE id=?').bind(req.params.id).first();if(!old)return res.status(404).json({error:'Patient profile not found.'});if(old.archived_at)return res.status(409).json({error:'Restore this patient profile before editing it.'});
  const name=clean(b.patientName??old.patient_name,90),phone=clean(b.phone??old.phone,20).replace(/[\s()-]/g,''),normalized=normalizePhone(phone),birthday=validDate(b.birthday??old.birthday,true),anniversary=validDate(b.anniversary??old.anniversary,true);
  if(name.length<2||normalized.length<10||normalized.length>15||birthday===undefined||anniversary===undefined)return res.status(400).json({error:'Check the profile details and dates.'});
  const location=clean(b.patientLocation??old.patient_location,100),updated=nowISO();
  await env.DB.batch([
    env.DB.prepare('UPDATE patient_profiles SET patient_name=?,phone=?,normalized_phone=?,patient_location=?,birthday=?,anniversary=?,updated_at=? WHERE id=?').bind(name,phone,normalized,location,birthday,anniversary,updated,old.id),
    env.DB.prepare('UPDATE patients SET patient_name=?,phone=?,patient_location=? WHERE profile_id=?').bind(name,phone,location,old.id),
    env.DB.prepare('UPDATE appointments SET patient_name=?,phone=? WHERE profile_id=?').bind(name,phone,old.id)
  ]);
  await audit('patient.profile.updated','profile',old.id,'Patient profile and linked contact details updated',req.user);
  const row=await env.DB.prepare('SELECT * FROM patient_profiles WHERE id=?').bind(old.id).first();res.json({profile:profileRow(row)});
});
app.patch('/api/patient-profiles/:id/archive',auth,admin,async(req,res)=>{
  const old=await env.DB.prepare('SELECT id,archived_at FROM patient_profiles WHERE id=?').bind(req.params.id).first();
  if(!old)return res.status(404).json({error:'Patient profile not found.'});
  if(old.archived_at)return res.status(409).json({error:'This patient profile is already archived.'});
  const stamp=nowISO();
  await env.DB.batch([
    env.DB.prepare('UPDATE patient_profiles SET archived_at=?,archived_by=?,archive_reason=? WHERE id=?').bind(stamp,req.user.id,clean(req.body.reason||'Archived by administrator',180),old.id),
    env.DB.prepare("UPDATE patients SET archived_at=?,archived_by=?,archive_reason='Patient profile archived' WHERE profile_id=? AND archived_at IS NULL").bind(stamp,req.user.id,old.id)
  ]);
  await audit('patient.profile.archived','profile',old.id,'Patient profile and active visits archived',req.user);
  res.json({ok:true,archived:true});
});
app.patch('/api/patient-profiles/:id/restore',auth,admin,async(req,res)=>{
  const old=await env.DB.prepare('SELECT id,archived_at FROM patient_profiles WHERE id=?').bind(req.params.id).first();
  if(!old)return res.status(404).json({error:'Patient profile not found.'});
  if(!old.archived_at)return res.status(409).json({error:'This patient profile is already active.'});
  await env.DB.batch([
    env.DB.prepare('UPDATE patient_profiles SET archived_at=NULL,archived_by=NULL,archive_reason=NULL,updated_at=? WHERE id=?').bind(nowISO(),old.id),
    env.DB.prepare("UPDATE patients SET archived_at=NULL,archived_by=NULL,archive_reason=NULL WHERE profile_id=? AND archive_reason='Patient profile archived'").bind(old.id)
  ]);
  await audit('patient.profile.restored','profile',old.id,'Patient profile and its visits restored',req.user);
  res.json({ok:true,archived:false});
});
app.delete('/api/patient-profiles/:id',auth,admin,async(req,res)=>{
  const old=await env.DB.prepare('SELECT id,patient_name FROM patient_profiles WHERE id=?').bind(req.params.id).first();
  if(!old)return res.status(404).json({error:'Patient profile not found.'});
  if(clean(req.body?.confirmName,90)!==old.patient_name)return res.status(400).json({error:'Enter the patient name exactly to confirm permanent deletion.'});
  await audit('patient.profile.deleted','profile',old.id,'Patient profile and linked reception records permanently deleted by administrator',req.user);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM campaign_recipients WHERE profile_id=?').bind(old.id),
    env.DB.prepare('DELETE FROM appointments WHERE profile_id=?').bind(old.id),
    env.DB.prepare('DELETE FROM patients WHERE profile_id=?').bind(old.id),
    env.DB.prepare('DELETE FROM patient_profiles WHERE id=?').bind(old.id)
  ]);
  res.json({ok:true,deleted:true});
});
app.patch('/api/patient-profiles/:id/consent',auth,async(req,res)=>{
  const consent=req.body.consent===true?1:0,old=await env.DB.prepare('SELECT id,archived_at FROM patient_profiles WHERE id=?').bind(req.params.id).first();if(!old)return res.status(404).json({error:'Patient profile not found.'});if(old.archived_at)return res.status(409).json({error:'Restore this patient profile before changing consent.'});
  await env.DB.prepare('UPDATE patient_profiles SET marketing_consent=?,consent_at=?,consent_source=?,updated_at=? WHERE id=?').bind(consent,consent?nowISO():null,consent?clean(req.body.source||'Reception',80):'',nowISO(),old.id).run();
  await audit(consent?'marketing.consent.granted':'marketing.consent.withdrawn','profile',old.id,'Marketing preference updated',req.user);
  res.json({ok:true,marketingConsent:!!consent});
});


// Public patient appointment-request experience. Requests are not confirmed until reception approves.
app.get('/api/public/appointment-options',async(req,res)=>{
  const [branchRow,treatmentRow]=await Promise.all([
    env.DB.prepare("SELECT value FROM settings WHERE key='branches'").first(),
    env.DB.prepare("SELECT value FROM settings WHERE key='treatments'").first()
  ]);
  let branches=DEFAULT_BRANCHES, treatments=DEFAULT_TREATMENTS;
  try{if(branchRow)branches=JSON.parse(branchRow.value);}catch{}
  try{if(treatmentRow){const parsed=JSON.parse(treatmentRow.value);if(Array.isArray(parsed))treatments=parsed;}}catch{}
  res.json({branches:branches.filter(b=>b&&b.name).map(b=>({name:b.name,phone:clean(b.phone,20)||OFFICE_PHONE,timings:clean(b.timings,120),address:clean(b.address,180),mapLink:clean(b.mapLink,300)})),treatments:treatments.filter(t=>t&&t.active!==false).map(t=>({title:t.title,category:t.category,price:t.offerPrice||t.price||t.actualPrice||''}))});
});
app.post('/api/public/appointment-requests',async(req,res)=>{
  const b=req.body||{},name=clean(b.patientName,90),phone=clean(b.phone,20).replace(/[\s()-]/g,''),branch=clean(b.branch,70),treatment=clean(b.treatment||'General enquiry',100),date=validDate(b.preferredDate),time=clean(b.preferredTime,5),note=clean(b.note,240);
  if(name.length<2||!/^\+?[0-9]{10,15}$/.test(phone)||!branch||!date)return res.status(400).json({error:'Please enter your name, valid mobile number, branch and preferred date.'});
  if(date<indiaDate())return res.status(400).json({error:'Please choose today or a future date.'});
  if(time&&!isValidTime(time))return res.status(400).json({error:'Please choose a valid preferred time.'});
  const recent=await env.DB.prepare("SELECT COUNT(*) AS n FROM public_appointment_requests WHERE phone=? AND created_at>?").bind(phone,new Date(Date.now()-60*60*1000).toISOString()).first();
  if((recent?.n||0)>=3)return res.status(429).json({error:'Too many requests from this number. Please contact reception directly.'});
  const id=randomUUID(),now=nowISO();
  await env.DB.prepare("INSERT INTO public_appointment_requests(id,patient_name,phone,treatment,branch,preferred_date,preferred_time,note,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
    .bind(id,name,phone,treatment,branch,date,time,note,'Pending',now,now).run();
  scheduleHospitalWhatsAppAlert({event:'A new online appointment request was received',branch});
  res.status(201).json({ok:true,requestId:id,message:'Your request has been received. Reception will contact you to confirm availability.'});
});
app.get('/api/public/appointment-requests',auth,admin,async(req,res)=>{
  const rows=await env.DB.prepare("SELECT * FROM public_appointment_requests ORDER BY CASE status WHEN 'Pending' THEN 0 ELSE 1 END,created_at DESC LIMIT 200").all();
  res.json({requests:rows.results});
});
app.patch('/api/public/appointment-requests/:id',auth,admin,async(req,res)=>{
  const status=clean(req.body.status,20);
  if(!['Confirmed','Declined'].includes(status))return res.status(400).json({error:'Choose Confirmed or Declined.'});
  const r=await env.DB.prepare('SELECT * FROM public_appointment_requests WHERE id=?').bind(req.params.id).first();
  if(!r)return res.status(404).json({error:'Request not found.'});
  if(r.status!=='Pending')return res.status(409).json({error:'This request has already been reviewed.'});
  if(status==='Confirmed'){
    const id=randomUUID(),now=nowISO();
    await env.DB.prepare("INSERT INTO appointments(id,profile_id,patient_name,phone,appointment_date,appointment_time,branch,status,note,created_by,created_by_name,created_at,updated_at) VALUES(?,NULL,?,?,?,?,?,'Confirmed',?,?,?,?,?)")
      .bind(id,r.patient_name,r.phone,r.preferred_date,r.preferred_time,r.branch,`Online request: ${r.treatment}${r.note?' · '+r.note:''}`,req.user.id,req.user.display_name,now,now).run();
  }
  await env.DB.prepare('UPDATE public_appointment_requests SET status=?,updated_at=? WHERE id=?').bind(status,nowISO(),r.id).run();
  await audit('public.appointment_request.reviewed','appointment_request',r.id,`Request ${status.toLowerCase()}`,req.user);
  if(status==='Confirmed')scheduleHospitalWhatsAppAlert({event:'An online appointment request was confirmed by reception',branch:r.branch});
  res.json({ok:true,status});
});

app.get('/api/appointments',auth,async(req,res)=>{
  const month=clean(req.query.month,7);let sql="SELECT * FROM appointments WHERE (profile_id IS NULL OR profile_id NOT IN (SELECT id FROM patient_profiles WHERE archived_at IS NOT NULL))",args=[];
  if(/^\d{4}-\d{2}$/.test(month)){sql+=' AND substr(appointment_date,1,7)=?';args.push(month);}
  sql+=' ORDER BY appointment_date,appointment_time LIMIT 500';
  const rows=await env.DB.prepare(sql).bind(...args).all();res.json({appointments:rows.results});
});
app.post('/api/appointments',auth,async(req,res)=>{
  const b=req.body,name=clean(b.patientName,90),phone=clean(b.phone,20).replace(/[\s()-]/g,''),date=validDate(b.appointmentDate),branch=clean(b.branch,70),time=clean(b.appointmentTime,5);
  if(name.length<2||!/^\+?[0-9]{10,15}$/.test(phone)||!date||!branch)return res.status(400).json({error:'Enter patient name, valid phone, date and branch.'});
  if(time&&!isValidTime(time))return res.status(400).json({error:'Enter a valid appointment time.'});
  const profileId=clean(b.profileId,80)||null;
  if(profileId){
    const profile=await env.DB.prepare('SELECT id,patient_name,normalized_phone,archived_at FROM patient_profiles WHERE id=?').bind(profileId).first();
    if(!profile)return res.status(404).json({error:'Selected patient profile was not found.'});
    if(profile.archived_at)return res.status(409).json({error:'This patient profile is archived. Restore it before booking.'});
    if(profile.normalized_phone!==normalizePhone(phone)||profile.patient_name!==name)return res.status(400).json({error:'The selected patient does not match this name and mobile number.'});
  }
  const id=randomUUID(),now=nowISO(),status='Scheduled';
  await env.DB.prepare('INSERT INTO appointments(id,profile_id,patient_name,phone,appointment_date,appointment_time,branch,status,note,created_by,created_by_name,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,profileId,name,phone,date,time,branch,status,clean(b.note,240),req.user.id,req.user.display_name,now,now).run();
  await audit('appointment.created','appointment',id,'Appointment scheduled',req.user);
  scheduleHospitalWhatsAppAlert({event:'A new appointment was scheduled',branch});
  res.status(201).json({appointment:{id,profileId,patientName:name,phone,appointmentDate:date,appointmentTime:time,branch,status}});
});
app.patch('/api/appointments/:id',auth,async(req,res)=>{
  const body=req.body||{};
  const old=await env.DB.prepare('SELECT id,status,patient_name,appointment_date,appointment_time,branch FROM appointments WHERE id=?').bind(req.params.id).first();
  if(!old)return res.status(404).json({error:'Appointment not found.'});
  const hasDate=Object.hasOwn(body,'appointmentDate'),hasTime=Object.hasOwn(body,'appointmentTime'),hasStatus=Object.hasOwn(body,'status');
  const date=hasDate?validDate(body.appointmentDate):old.appointment_date;
  const time=hasTime?clean(body.appointmentTime,5):(old.appointment_time||'');
  const status=hasStatus?clean(body.status,20):old.status;
  if(hasDate&&(!date||date<indiaDate()))return res.status(400).json({error:'Choose today or a future appointment date.'});
  if(time&&!isValidTime(time))return res.status(400).json({error:'Enter a valid appointment time.'});
  if(!isAppointmentStatus(status))return res.status(400).json({error:'Invalid appointment status.'});
  if(!hasDate&&!hasTime&&!hasStatus)return res.status(400).json({error:'There are no appointment changes to save.'});
  const changed=date!==old.appointment_date||time!==(old.appointment_time||'');
  const out=await env.DB.prepare('UPDATE appointments SET status=?,appointment_date=?,appointment_time=?,updated_at=? WHERE id=?').bind(status,date,time,nowISO(),req.params.id).run();
  if(!out.meta?.changes)return res.status(404).json({error:'Appointment not found.'});
  const detail=changed?'Appointment rescheduled: '+old.appointment_date+' '+(old.appointment_time||'')+' → '+date+' '+time:'Status: '+old.status+' → '+status;
  await audit(changed?'appointment.rescheduled':'appointment.status.updated','appointment',req.params.id,detail+' ('+old.patient_name+')',req.user);
  if(changed)scheduleHospitalWhatsAppAlert({event:'An appointment time was changed by reception',branch:old.branch});
  res.json({ok:true,status,appointmentDate:date,appointmentTime:time,rescheduled:changed});
});
app.get('/api/calendar',auth,async(req,res)=>{
  const month=/^\d{4}-\d{2}$/.test(clean(req.query.month,7))?clean(req.query.month,7):nowISO().slice(0,7);
  const [appointments,visits,followups]=await Promise.all([
    env.DB.prepare("SELECT id,profile_id AS profileId,patient_name AS title,phone,appointment_date AS date,appointment_time AS time,branch,status,'Appointment' AS kind FROM appointments WHERE substr(appointment_date,1,7)=? AND status!='Cancelled' AND (profile_id IS NULL OR profile_id NOT IN (SELECT id FROM patient_profiles WHERE archived_at IS NOT NULL))").bind(month).all(),
    env.DB.prepare("SELECT id,patient_name AS title,visit_date AS date,branch,'Visit' AS kind FROM patients WHERE archived_at IS NULL AND substr(visit_date,1,7)=?").bind(month).all(),
    env.DB.prepare("SELECT id,patient_name AS title,phone,follow_up_date AS date,branch,'Follow-up' AS kind FROM patients WHERE archived_at IS NULL AND substr(follow_up_date,1,7)=? AND follow_up_status='Pending'").bind(month).all()
  ]);
  res.json({month,events:[...appointments.results,...visits.results,...followups.results].sort((a,b)=>String(a.date).localeCompare(String(b.date)))});
});

app.get('/api/tasks',auth,async(req,res)=>{const status=clean(req.query.status,20);let sql='SELECT * FROM reception_tasks',args=[];if(status){sql+=' WHERE status=?';args.push(status);}sql+=' ORDER BY CASE WHEN due_date IS NULL THEN 1 ELSE 0 END,due_date DESC,created_at DESC LIMIT 300';const rows=await env.DB.prepare(sql).bind(...args).all();res.json({tasks:rows.results});});
app.post('/api/tasks',auth,async(req,res)=>{const title=clean(req.body.title,120),due=validDate(req.body.dueDate,true);if(!title)return res.status(400).json({error:'Enter a task title.'});if(due===undefined)return res.status(400).json({error:'Enter a valid due date.'});const id=randomUUID(),now=nowISO();await env.DB.prepare('INSERT INTO reception_tasks(id,title,details,due_date,status,assigned_to,created_by,created_by_name,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(id,title,clean(req.body.details,500),due,'Open',clean(req.body.assignedTo,80),req.user.id,req.user.display_name,now,now).run();await audit('reception.task.created','task',id,'Reception task created',req.user);res.status(201).json({id,title,dueDate:due,status:'Open'});});
app.patch('/api/tasks/:id',auth,async(req,res)=>{const status=clean(req.body.status,20);if(!['Open','In progress','Done','Cancelled'].includes(status))return res.status(400).json({error:'Invalid task status.'});const out=await env.DB.prepare('UPDATE reception_tasks SET status=?,updated_at=? WHERE id=?').bind(status,nowISO(),req.params.id).run();if(!out.meta?.changes)return res.status(404).json({error:'Task not found.'});res.json({ok:true});});

app.get('/api/reports',auth,admin,async(req,res)=>{const [monthly,branches,purposes,profiles,returning]=await Promise.all([
 env.DB.prepare("SELECT substr(visit_date,1,7) AS month,COUNT(*) AS visits FROM patients WHERE archived_at IS NULL GROUP BY substr(visit_date,1,7) ORDER BY month DESC LIMIT 12").all(),
 env.DB.prepare("SELECT branch,COUNT(*) AS visits FROM patients WHERE archived_at IS NULL GROUP BY branch ORDER BY visits DESC").all(),
 env.DB.prepare("SELECT purpose,COUNT(*) AS visits FROM patients WHERE archived_at IS NULL GROUP BY purpose ORDER BY visits DESC").all(),
 env.DB.prepare('SELECT COUNT(*) AS total,SUM(CASE WHEN marketing_consent=1 THEN 1 ELSE 0 END) AS opted_in FROM patient_profiles WHERE archived_at IS NULL').first(),
 env.DB.prepare('SELECT COUNT(*) AS returning_count FROM (SELECT profile_id FROM patients WHERE archived_at IS NULL AND profile_id IS NOT NULL GROUP BY profile_id HAVING COUNT(*)>1)').first()
]);res.json({monthly:monthly.results.reverse(),branches:branches.results,purposes:purposes.results,profiles:profiles.total||0,marketingOptIns:profiles.opted_in||0,returningProfiles:returning.returning_count||0});});

app.get('/api/campaigns',auth,admin,async(req,res)=>{const rows=await env.DB.prepare('SELECT * FROM campaigns ORDER BY created_at DESC LIMIT 100').all();res.json({campaigns:rows.results});});
app.post('/api/campaigns/preview',auth,admin,async(req,res)=>{
 const b=req.body,title=clean(b.title,100),message=clean(b.message,1500),kind=clean(b.kind||'General',30),mode=b.targetMode==='selected'?'selected':'all';if(!title||!message)return res.status(400).json({error:'Enter a campaign name and message.'});
 let rows;
 if(mode==='selected'){const ids=Array.isArray(b.profileIds)?b.profileIds.map(x=>clean(x,80)).filter(Boolean).slice(0,500):[];if(!ids.length)return res.status(400).json({error:'Select at least one patient.'});const marks=ids.map(()=>'?').join(',');rows=(await env.DB.prepare(`SELECT * FROM patient_profiles WHERE marketing_consent=1 AND archived_at IS NULL AND id IN (${marks})`).bind(...ids).all()).results;}
 else{rows=(await env.DB.prepare('SELECT * FROM patient_profiles WHERE marketing_consent=1 AND archived_at IS NULL ORDER BY patient_name LIMIT 500').all()).results;}
 const seen=new Set(),recipients=[];for(const p of rows){const key=normalizePhone(p.normalized_phone||p.phone);if(!key||seen.has(key))continue;seen.add(key);recipients.push({profileId:p.id,patientName:p.patient_name,phone:p.phone,normalizedPhone:key});if(recipients.length>=500)break;}
 res.json({title,message,kind,targetMode:mode,recipients,recipientCount:recipients.length,excludedNoConsent:true,limit:500,deliveryMode:'Manual WhatsApp handoff; no automatic message is sent.'});
});
app.post('/api/campaigns',auth,admin,async(req,res)=>{
 const b=req.body,title=clean(b.title,100),message=clean(b.message,1500),mode=b.targetMode==='selected'?'selected':'all',recipients=Array.isArray(b.recipients)?b.recipients.slice(0,500):[];if(!title||!message||!recipients.length)return res.status(400).json({error:'Preview a campaign with at least one consented recipient first.'});
 const ids=[...new Set(recipients.map(r=>clean(r.profileId,80)).filter(Boolean))];if(!ids.length)return res.status(400).json({error:'No valid recipient profiles were selected.'});const marks=ids.map(()=>'?').join(',');const eligible=(await env.DB.prepare(`SELECT id,patient_name,phone,marketing_consent FROM patient_profiles WHERE marketing_consent=1 AND archived_at IS NULL AND id IN (${marks})`).bind(...ids).all()).results;const seen=new Set(),valid=[];for(const p of eligible){const phone=clean(p.phone,20),n=normalizePhone(phone);if(!n||seen.has(n))continue;seen.add(n);valid.push({id:randomUUID(),phone,profileId:p.id,name:p.patient_name});}if(!valid.length)return res.status(400).json({error:'No recipients still have marketing consent. Preview again.'});
 const id=randomUUID(),now=nowISO();await env.DB.prepare('INSERT INTO campaigns(id,title,kind,message,media_asset_id,target_mode,recipient_count,status,created_by,created_by_name,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(id,title,clean(b.kind||'General',30),message,clean(b.mediaAssetId,80)||null,mode,valid.length,'Draft',req.user.id,req.user.display_name,now).run();
 await env.DB.batch(valid.map(r=>env.DB.prepare('INSERT INTO campaign_recipients(id,campaign_id,profile_id,phone,patient_name,status,created_at) VALUES(?,?,?,?,?,?,?)').bind(r.id,id,r.profileId,r.phone,r.name,'Prepared',now)));
 await audit('campaign.created','campaign',id,`${valid.length} opted-in recipients prepared`,req.user);res.status(201).json({id,recipientCount:valid.length,status:'Draft'});
});
app.get('/api/campaigns/:id/recipients',auth,admin,async(req,res)=>{const rows=await env.DB.prepare('SELECT patient_name AS patientName,phone,status FROM campaign_recipients WHERE campaign_id=? ORDER BY patient_name').bind(req.params.id).all();res.json({recipients:rows.results});});
app.get('/api/campaigns/:id/recipients.csv',auth,admin,async(req,res)=>{const campaign=await env.DB.prepare('SELECT id,title FROM campaigns WHERE id=?').bind(req.params.id).first();if(!campaign)return res.status(404).json({error:'Campaign not found.'});const rows=await env.DB.prepare('SELECT patient_name,phone,status FROM campaign_recipients WHERE campaign_id=? ORDER BY patient_name').bind(campaign.id).all();const safe=v=>{let s=String(v??'');if(/^[\s]*[=+@\-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};const csv=['Patient Name,Phone,Status',...rows.results.map(r=>[r.patient_name,r.phone,r.status].map(safe).join(','))].join('\n');res.set('Content-Type','text/csv; charset=utf-8');res.set('Content-Disposition',`attachment; filename="campaign-${campaign.id}.csv"`);res.send('\uFEFF'+csv);});
app.patch('/api/campaigns/:id/prepared',auth,admin,async(req,res)=>{const c=await env.DB.prepare('SELECT id FROM campaigns WHERE id=?').bind(req.params.id).first();if(!c)return res.status(404).json({error:'Campaign not found.'});await env.DB.prepare("UPDATE campaigns SET status='Prepared for manual sending',launched_at=? WHERE id=?").bind(nowISO(),c.id).run();await audit('campaign.prepared','campaign',c.id,'Campaign marked for manual WhatsApp handoff',req.user);res.json({ok:true,status:'Prepared for manual sending'});});

app.get('/api/media',auth,admin,async(req,res)=>{const rows=await env.DB.prepare('SELECT id,file_name,mime_type,size_bytes,category,uploaded_by_name,created_at FROM media_assets ORDER BY created_at DESC LIMIT 300').all();res.json({media:rows.results,uploadAvailable:!!env.MEDIA});});
app.post('/api/media',auth,admin,async(req,res)=>{
 if(!env.MEDIA)return res.status(503).json({error:'Media uploads are currently disabled because this deployment is using the no-card setup without R2 storage. Patient registration and other reception features continue to work.'});const b=req.body,mime=clean(b.mimeType,60),file=clean(b.fileName,140),category=clean(b.category||'General',40),data=String(b.base64||'').replace(/^data:[^;]+;base64,/,'');
 if(!['image/jpeg','image/png','image/webp'].includes(mime))return res.status(400).json({error:'Only JPG, PNG and WEBP images are supported.'});if(!file||!data||data.length>5600000)return res.status(400).json({error:'Choose an image under 4 MB.'});
 const bytes=Buffer.from(data,'base64');if(!bytes.length||bytes.length>4*1024*1024)return res.status(400).json({error:'Image must be smaller than 4 MB.'});const id=randomUUID(),key=`hospital-media/${id}`;await env.MEDIA.put(key,bytes,{httpMetadata:{contentType:mime}});const now=nowISO();await env.DB.prepare('INSERT INTO media_assets(id,file_name,object_key,mime_type,size_bytes,category,uploaded_by,uploaded_by_name,created_at) VALUES(?,?,?,?,?,?,?,?,?)').bind(id,file,key,mime,bytes.length,category,req.user.id,req.user.display_name,now).run();await audit('media.uploaded','media',id,'Hospital media uploaded',req.user);res.status(201).json({media:{id,fileName:file,mimeType:mime,sizeBytes:bytes.length,category,createdAt:now}});
});
app.get('/api/media/:id/file',auth,admin,async(req,res)=>{if(!env.MEDIA)return res.status(503).json({error:'Media storage is not configured in this deployment.'});const row=await env.DB.prepare('SELECT * FROM media_assets WHERE id=?').bind(req.params.id).first();if(!row)return res.status(404).end();const obj=await env.MEDIA.get(row.object_key);if(!obj)return res.status(404).end();res.set('Content-Type',row.mime_type);res.set('Cache-Control','private, max-age=300');res.set('Content-Disposition',`inline; filename="${row.file_name.replace(/["\r\n]/g,'_')}"`);res.send(Buffer.from(await obj.arrayBuffer()));});
app.delete('/api/media/:id',auth,admin,async(req,res)=>{const row=await env.DB.prepare('SELECT * FROM media_assets WHERE id=?').bind(req.params.id).first();if(!row)return res.status(404).json({error:'Media item not found.'});if(env.MEDIA)await env.MEDIA.delete(row.object_key);await env.DB.prepare('DELETE FROM media_assets WHERE id=?').bind(row.id).run();res.json({ok:true});});

async function makeSnapshot(db){const names=['users','patients','patient_profiles','settings','messages','login_attempts','appointments','public_appointment_requests','reception_tasks','campaigns','campaign_recipients','media_assets','audit_logs'];const data={version:2,createdAt:nowISO(),tables:{}};for(const name of names){const out=await db.prepare(`SELECT * FROM ${name}`).all();data.tables[name]=out.results;}return data;}
app.get('/api/export/backup.json',auth,admin,async(req,res)=>{try{const snapshot=await makeSnapshot(env.DB);res.set('Content-Type','application/json');res.set('Content-Disposition','attachment; filename="saviour-ayush-cloudflare-snapshot.json"');res.send(JSON.stringify(snapshot));}catch(e){res.status(500).json({error:'Could not create a full database export.'});}});
async function storeBackup(db,bucket){if(!bucket)throw new Error('Private R2 BACKUPS binding is not configured.');const snapshot=await makeSnapshot(db),day=nowISO().slice(0,10),key=`daily/${day}-${Date.now()}.json`;await bucket.put(key,JSON.stringify(snapshot),{httpMetadata:{contentType:'application/json'}});return {key,createdAt:snapshot.createdAt};}
app.get('/api/backups',auth,admin,async(req,res)=>{if(!env.BACKUPS)return res.status(503).json({error:'Configure a private R2 bucket binding named BACKUPS to enable automatic backups.'});const out=await env.BACKUPS.list({prefix:'daily/',limit:100});res.json({backups:out.objects.map(o=>({key:o.key,size:o.size,uploaded:o.uploaded?.toISOString?.()||null})),truncated:out.truncated});});
app.post('/api/backups/run',auth,admin,async(req,res)=>{try{const saved=await storeBackup(env.DB,env.BACKUPS);await audit('backup.created','backup',saved.key,'Manual snapshot created',req.user);res.json({ok:true,...saved});}catch(e){res.status(503).json({error:e.message||'Backup could not be created.'});}});
app.get('/api/backups/download',auth,admin,async(req,res)=>{if(!env.BACKUPS)return res.status(503).end();const key=clean(req.query.key,180);if(!/^daily\/[0-9TZ:._-]+\.json$/.test(key))return res.status(400).json({error:'Invalid backup key.'});const obj=await env.BACKUPS.get(key);if(!obj)return res.status(404).json({error:'Backup not found.'});res.set('Content-Type','application/json');res.set('Content-Disposition',`attachment; filename="${key.split('/').pop()}"`);res.send(Buffer.from(await obj.arrayBuffer()));});
app.get('/api/audit',auth,admin,async(req,res)=>{const rows=await env.DB.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 250').all();res.json({logs:rows.results});});


app.use((err,req,res,next)=>{console.error('API error',err);if(!res.headersSent)res.status(500).json({error:'Something went wrong. Please try again.'});});
app.listen(3000);
const httpHandler = httpServerHandler({ port: 3000 });

export default {
  ...httpHandler,

  async scheduled(controller, scheduledEnv, ctx) {
    if (!scheduledEnv.BACKUPS || !scheduledEnv.DB) {
      console.warn('Daily backup skipped: configure D1 DB and private R2 BACKUPS binding.');
      return;
    }

    ctx.waitUntil((async () => {
      try {
        const snapshot = await makeSnapshot(scheduledEnv.DB);
        const day = nowISO().slice(0, 10);
        const key = `daily/${day}-${Date.now()}.json`;

        await scheduledEnv.BACKUPS.put(key, JSON.stringify(snapshot), {
          httpMetadata: { contentType: 'application/json' }
        });

        const listed = await scheduledEnv.BACKUPS.list({
          prefix: 'daily/',
          limit: 1000
        });

        const cutoff = Date.now() - 45 * 86400000;

        for (const obj of listed.objects) {
          if (obj.uploaded && obj.uploaded.getTime() < cutoff) {
            await scheduledEnv.BACKUPS.delete(obj.key);
          }
        }

        console.log('Daily backup stored', key);
      } catch (e) {
        console.error('DAILY_BACKUP_FAILED', e?.message || String(e));
      }
    })());
  }
};
