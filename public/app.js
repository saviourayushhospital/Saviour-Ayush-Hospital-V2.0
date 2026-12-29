const $ = (id) => document.getElementById(id);
const state = { user: null, branches: [], messages: [], treatments: [], view: 'dashboard', lastSaved: null, campaignRecipients: [], campaignSelected: new Set(), pendingProfileId: '' };
let currentPatients = [];
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDate = (v) => {
  if (!v) return '—';
  const part = String(v).slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(part);
  if (!match) return '—';
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
};
const shortDate = (v) => v ? new Date(v).toISOString().slice(0,10) : '';

async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: { ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type':'application/json' } : {}), ...(options.headers || {}) }
  });
  const type = response.headers.get('content-type') || '';
  const data = type.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) throw new Error(data?.error || `Request failed (${response.status})`);
  return data;
}
function toast(message, error = false) {
  const el = $('toast');
  el.textContent = message;
  el.className = `toast show${error ? ' error' : ''}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.className = 'toast'; }, 3200);
}
function setBusy(button, busy, busyText = 'Please wait…') {
  if (!button) return;
  if (busy) { button.dataset.oldText = button.textContent; button.textContent = busyText; button.disabled = true; }
  else { button.textContent = button.dataset.oldText || button.textContent; button.disabled = false; }
}

async function start() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  $('authForm').addEventListener('submit', handleAuthSubmit);
  $('logoutBtn').addEventListener('click', logout);
  $('changePasswordForm').addEventListener('submit', changePassword);
  $('sideNav').addEventListener('click', navClick);
  $('bottomNav').addEventListener('click', navClick);
  $('mobileMenuBtn').addEventListener('click', () => toggleMobileMenu());
  $('mobileMenuBackdrop')?.addEventListener('click', () => toggleMobileMenu(false));
  $('mobileMenu').addEventListener('click', navClick);
  try {
    const status = await api('/api/status');
    if (status.setupRequired) showAuth(true);
    else {
      showAuth(false);
      try {
        const result = await api('/api/me');
        state.user = result.user;
        await enterApp();
      } catch { /* sign in screen remains */ }
    }
  } catch (err) {
    showAuth(false);
    toast(`Cannot connect to app: ${err.message}`, true);
  }
}
function showAuth(isSetup) {
  $('authScreen').classList.remove('hidden');
  $('appShell').classList.add('hidden');
  $('authTitle').textContent = isSetup ? 'Set up your hospital workspace' : 'Welcome back';
  $('authSubtitle').textContent = isSetup ? 'Create the first administrator account. Keep the one-time setup key private.' : 'Sign in to the reception workspace.';
  $('setupKeyWrap').classList.toggle('hidden', !isSetup);
  $('displayNameWrap').classList.toggle('hidden', !isSetup);
  $('authSubmit').textContent = isSetup ? 'Create admin account' : 'Sign in';
  $('password').autocomplete = isSetup ? 'new-password' : 'current-password';
  $('username').value = '';
  $('password').value = '';
}
async function handleAuthSubmit(event) {
  event.preventDefault();
  const button = $('authSubmit');
  setBusy(button, true, 'Signing in…');
  try {
    const status = await api('/api/status');
    if (status.setupRequired) {
      const result = await api('/api/setup', { method:'POST', body:JSON.stringify({
        setupKey:$('setupKey').value, displayName:$('displayName').value, username:$('username').value, password:$('password').value
      }) });
      state.user = result.user;
      toast('Administrator account created.');
    } else {
      const result = await api('/api/login', { method:'POST', body:JSON.stringify({ username:$('username').value, password:$('password').value }) });
      state.user = result.user;
      toast(`Welcome, ${state.user.displayName}.`);
    }
    await enterApp();
  } catch (err) { toast(err.message, true); }
  finally { setBusy(button, false); }
}
async function enterApp() {
  $('authScreen').classList.add('hidden');
  $('appShell').classList.remove('hidden');
  $('userName').textContent = state.user.displayName;
  $('userRole').textContent = state.user.role === 'admin' ? 'Administrator' : 'Staff account';
  $('userAvatar').textContent = (state.user.displayName || 'S').trim().charAt(0).toUpperCase();
  document.querySelectorAll('.admin-only').forEach(el => el.classList.toggle('hidden', state.user.role !== 'admin'));
  buildMobileMenu();
  try {
    const [branches, messages, treatments] = await Promise.all([api('/api/branches'), api('/api/messages'), api('/api/treatments')]);
    state.branches = branches.branches;
    state.messages = messages.messages;
    state.treatments = treatments.treatments || [];
  } catch (err) { toast(err.message, true); }
  await showView('dashboard');
  if (state.user.mustChangePassword) $('passwordModal').classList.remove('hidden');
}
function toggleMobileMenu(force) {
  const menu=$('mobileMenu'), backdrop=$('mobileMenuBackdrop');
  const open=typeof force==='boolean'?force:!menu.classList.contains('open');
  menu.classList.toggle('open',open);
  menu.classList.toggle('hidden',!open);
  backdrop?.classList.toggle('hidden',!open);
  $('mobileMenuBtn')?.setAttribute('aria-expanded',String(open));
}
function buildMobileMenu() {
  const nav = [
    ['dashboard','Dashboard'], ['add','Add patient'], ['connect','Patients'],
    ['patients','Visit history'], ['followups','Follow-ups'], ['calendar','Appointments'],
    ['treatments','Treatments'], ['messages','WhatsApp']
  ];
  if (state.user.role === 'admin') nav.push(['settings','Settings']);
  $('mobileMenu').innerHTML = nav.map(([v,t]) => `<button data-view="${v}">${t}</button>`).join('');
}
async function logout() {
  try { await api('/api/logout', { method:'POST', body:'{}' }); } catch {}
  state.user = null;
  $('passwordModal').classList.add('hidden');
  $('appShell').classList.add('hidden');
  showAuth(false);
}
async function changePassword(event) {
  event.preventDefault();
  const button = event.submitter;
  setBusy(button, true, 'Updating…');
  try {
    const result = await api('/api/change-password', { method:'POST', body:JSON.stringify({ currentPassword:$('currentPassword').value, newPassword:$('newPassword').value }) });
    state.user = result.user;
    $('passwordModal').classList.add('hidden');
    $('changePasswordForm').reset();
    toast('Password updated successfully.');
  } catch (err) { toast(err.message, true); }
  finally { setBusy(button, false); }
}
function navClick(event) {
  const btn = event.target.closest('[data-view]');
  if (!btn) return;
  const view = btn.dataset.view;
  if (state.user.role !== 'admin' && ['settings','campaigns','media','reports'].includes(view)) return;
  toggleMobileMenu(false);
  showView(view);
}
async function showView(view) {
  state.view = view;
  const titles = { dashboard:'Dashboard', add:'Add patient', patients:'Visit register', followups:'Follow-ups', connect:'Patients', calendar:'Appointments & calendar', treatments:'Treatments & services', diary:'Reception diary', messages:'WhatsApp messages', campaigns:'Campaigns', media:'Media library', reports:'Reports', settings:'Administration & settings' };
  $('topTitle').textContent = titles[view] || 'Dashboard';
  document.querySelectorAll('[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === view));
  const root = $('mainContent');
  root.innerHTML = '<div class="empty-state">Loading…</div>';
  try {
    if (view === 'dashboard') await renderDashboard(root);
    if (view === 'add') renderAddPatient(root);
    if (view === 'patients') await renderPatients(root, false);
    if (view === 'followups') await renderPatients(root, true);
    if (view === 'connect') renderPatientConnect(root);
    if (view === 'calendar') await renderCalendar(root);
    if (view === 'treatments') await renderTreatments(root);
    if (view === 'diary') await renderDiary(root);
    if (view === 'messages') renderMessages(root);
    if (view === 'campaigns') await renderCampaigns(root);
    if (view === 'media') await renderMedia(root);
    if (view === 'reports') await renderReports(root);
    if (view === 'settings') await renderSettings(root);
    root.focus({ preventScroll:true });
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top:0, behavior:reduceMotion ? 'auto' : 'smooth' });
  } catch (err) { root.innerHTML = `<div class="notice warning">${esc(err.message)}</div>`; }
}

async function renderDashboard(root) {
  const requests=[api('/api/summary'),api('/api/patients')];
  if(state.user.role==='admin')requests.push(api('/api/owner/overview'));
  const [summary,patientData,owner] = await Promise.all(requests);
  setCurrentPatients(patientData.patients);
  const recent = patientData.patients.slice(0,5);
  root.innerHTML = `
    <div class="page-heading"><div><p class="eyebrow">HOSPITAL OVERVIEW</p><h1>Hello, ${esc(state.user.displayName.split(' ')[0])} 👋</h1><p>Here's the reception activity at a glance.</p></div><button class="btn btn-primary" data-action="go-add">＋ Add patient</button></div>
    <div class="stat-grid">
      ${statCard('Today’s visitors', summary.today, '◷', 'Registered today')}
      ${statCard('This month', summary.month, '▦', 'Monthly visits')}
      ${statCard('Total visits', summary.total, '♙', 'All saved visit records')}
      ${statCard('Follow-ups pending', summary.pending, '↻', 'Need attention', true)}
    </div>
    ${owner?`<section class="owner-overview"><div class="owner-overview-head"><div><p class="eyebrow">OWNER COMMAND CENTRE</p><h2>Hospital at a glance</h2><p>Operational view across your branches · Last 30 days where noted</p></div><span class="owner-mark">SA</span></div><div class="owner-metrics"><div class="owner-metric"><span>Appointments today</span><strong>${owner.todayAppointments}</strong></div><div class="owner-metric"><span>Coming 7 days</span><strong>${owner.upcomingAppointments}</strong></div><div class="owner-metric"><span>New profiles this month</span><strong>${owner.newProfiles}</strong></div><div class="owner-metric"><span>Open reception tasks</span><strong>${owner.openTasks}</strong></div></div><div class="owner-branches"><div><strong>Branch activity</strong><span>Visits in the last 30 days</span></div>${owner.branchActivity.length?owner.branchActivity.map(b=>{const max=Math.max(1,...owner.branchActivity.map(x=>x.visits));return `<div class="owner-branch-row"><span>${esc(b.branch)}</span><div class="owner-track"><i style="width:${Math.max(3,b.visits/max*100)}%"></i></div><b>${b.visits}</b></div>`;}).join(''):'<p class="helper">Branch activity will appear here after visits are recorded.</p>'}</div></section>`:''}
    <section class="panel"><div class="panel-head"><div><h2>Quick actions</h2><p>Common reception tasks</p></div></div><div class="quick-grid">
      <button class="quick-action" data-action="go-add"><span class="quick-icon">＋</span><span><strong>Register a patient</strong><small>Add a new visitor or enquiry</small></span></button>
      <button class="quick-action" data-action="go-patients"><span class="quick-icon">▤</span><span><strong>Find a patient</strong><small>Search saved records</small></span></button>
      <button class="quick-action" data-action="go-messages"><span class="quick-icon">✉</span><span><strong>WhatsApp messages</strong><small>Choose a saved message</small></span></button>
      <button class="quick-action" data-action="go-calendar"><span class="quick-icon">▦</span><span><strong>Appointments</strong><small>Bookings and follow-ups</small></span></button>
      <button class="quick-action" data-action="go-treatments"><span class="quick-icon">✺</span><span><strong>Treatments & services</strong><small>View the clinic service list</small></span></button>
      <button class="quick-action" data-action="go-connect"><span class="quick-icon">♙</span><span><strong>Patients</strong><small>Edit contact details and view visit history</small></span></button>
    </div></section>
    <section class="panel"><div class="panel-head"><div><h2>Recent registrations</h2><p>Latest patient enquiry records</p></div><button class="btn btn-outline btn-small" data-action="go-patients">View all</button></div>${recent.length ? `<div class="patient-list">${recent.map(patientCard).join('')}</div>` : emptyState('No patients yet','Your first patient registration will appear here.')}</section>
    ${renderFeaturedTreatments()}`;
  root.querySelectorAll('[data-action="go-add"]').forEach(b => b.addEventListener('click', () => showView('add')));
  root.querySelectorAll('[data-action="go-patients"]').forEach(b => b.addEventListener('click', () => showView('patients')));
  root.querySelectorAll('[data-action="go-messages"]').forEach(b => b.addEventListener('click', () => showView('messages')));
  root.querySelectorAll('[data-action="go-calendar"]').forEach(b => b.addEventListener('click', () => showView('calendar')));
  root.querySelectorAll('[data-action="go-connect"]').forEach(b => b.addEventListener('click', () => showView('connect')));
  root.querySelectorAll('[data-treatment-open]').forEach(b=>b.addEventListener('click',()=>showView('treatments')));
  root.querySelectorAll('[data-action="go-treatments"]').forEach(b=>b.addEventListener('click',()=>showView('treatments')));
  wirePatientCardActions(root);
}
function statCard(label, value, icon, foot, warning = false) {
  return `<div class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon">${icon}</span></div><div class="stat-number">${Number(value || 0).toLocaleString('en-IN')}</div><div class="stat-foot">${warning ? '<span class="pill pending">Needs follow-up</span>' : foot}</div></div>`;
}
function emptyState(title, text) { return `<div class="empty-state"><div class="empty-icon">☘</div><strong>${title}</strong><span>${text}</span></div>`; }

function renderAddPatient(root) {
  const branches = state.branches.length ? state.branches : [{name:'Main Branch'}];
  const preferredTemplate = state.messages.find(m => /^after your visit$/i.test(m.title))
    || state.messages.find(m => /thank you for visiting/i.test(m.title))
    || state.messages.find(m => /enquiry received/i.test(m.title))
    || state.messages[0];
  const templateOptions = state.messages.length
    ? state.messages.map(m => `<option value="${esc(m._id)}" ${String(m._id)===String(preferredTemplate?._id)?'selected':''}>${esc(m.title)}</option>`).join('')
    : '<option value="">No active WhatsApp templates</option>';
  root.innerHTML = `
    <div class="page-heading"><div><p class="eyebrow">PATIENT REGISTRATION</p><h1>Welcome a new visitor</h1><p>Enter the patient details, record today’s visit and prepare a thoughtful follow-up message.</p></div></div>
    <section class="panel registration-panel"><div class="panel-head"><div><h2>Patient details</h2><p>Five required fields. Add the extra details only when useful.</p></div></div>
      <form id="patientForm" class="form-grid registration-form">
        <div class="field"><label for="patientName">Patient name <span class="required-mark">*</span></label><input id="patientName" required maxlength="90" autocomplete="name" placeholder="Enter full name"></div>
        <div class="field"><label for="patientPhone">Mobile number <span class="required-mark">*</span></label><input id="patientPhone" required inputmode="tel" maxlength="20" autocomplete="tel" placeholder="Enter 10-digit number or +91"><p class="helper">We check for existing profiles. Family members can share one number.</p></div>
        <div class="field full hidden" id="profileMatchWrap"><label for="profileMatch">Matching patient profiles</label><select id="profileMatch" class="search-input"></select><p class="helper">Choose the correct family member, or create a separate profile.</p></div>
        <div class="field"><label for="visitDate">Visit date <span class="required-mark">*</span></label><input id="visitDate" type="date" required value="${today()}"></div>
        <div class="field"><label for="purpose">Purpose of visit <span class="required-mark">*</span></label><select id="purpose" required><option value="">Select purpose</option><option>General Enquiry</option><option>Treatment Enquiry</option><option>Appointment</option><option>Existing Patient</option><option>Other</option></select></div>
        <div class="field full appointment-fields hidden" id="appointmentFields"><div class="appointment-field-grid"><div class="field"><label for="appointmentDate">Appointment date <span class="required-mark">*</span></label><input id="appointmentDate" type="date"></div><div class="field"><label for="appointmentTime">Appointment time</label><input id="appointmentTime" type="time"></div></div><p class="helper">An appointment is created and linked to this patient when you save the visit.</p></div>
        <div class="field full"><label for="branch">Hospital branch <span class="required-mark">*</span></label><select id="branch" required>${branches.map(b => `<option value="${esc(b.name)}">${esc(b.name)}</option>`).join('')}</select></div>
        <div class="field full registration-subhead"><h3>Additional details <span>Optional</span></h3><p>Only add these when they help the reception team.</p></div>
        <div class="field"><label for="patientLocation">Area / city</label><input id="patientLocation" maxlength="100" autocomplete="address-level2" placeholder="e.g. Tirupati"></div>
        <div class="field"><label for="shortNote">Reception note</label><input id="shortNote" maxlength="240" placeholder="A short administrative note (optional)"></div>
        <div class="field full whatsapp-after-save">
          <div class="whatsapp-heading"><span class="whatsapp-mark">↗</span><div><strong>WhatsApp after registration</strong><p>Prepare a personalised message as soon as the patient is saved.</p></div></div>
          <label class="check-field"><input id="prepareWhatsApp" type="checkbox" ${state.messages.length?'checked':''} ${state.messages.length?'':'disabled'}> Open message composer after saving</label>
          <div class="field"><label for="messageAfterSave">Message template</label><select id="messageAfterSave" class="search-input" ${state.messages.length?'':'disabled'}>${templateOptions}</select></div>
          <p class="helper">The message will be editable. WhatsApp opens after you review it, and reception staff must press Send there.</p>
          ${state.messages.length?'':'<p class="helper">No active templates are available. Add a template in WhatsApp Messages first.</p>'}
        </div>
        <div class="field full"><div class="form-actions"><button type="button" class="btn btn-outline" id="clearPatientForm">Clear form</button><button type="submit" class="btn btn-primary" id="savePatientBtn">Save patient & continue</button></div></div>
      </form>
      <div id="saveSuccess" class="notice hidden" style="margin-top:16px"></div>
    </section>`;
  const form=$('patientForm');let profileLookupTimer;
  $('patientPhone').addEventListener('input',()=>{
    $('patientName').readOnly=false;
    clearTimeout(profileLookupTimer);profileLookupTimer=setTimeout(async()=>{
      const phone=$('patientPhone').value.trim();
      $('profileMatchWrap').classList.add('hidden');
      $('profileMatch').replaceChildren();
      if(phone.replace(/\D/g,'').length<10)return;
      try{
        const found=await api(`/api/patient-profiles?phone=${encodeURIComponent(phone)}`),matches=found.profiles||[];
        $('profileMatchWrap').classList.toggle('hidden',!matches.length);
        if(matches.length){
          $('profileMatch').innerHTML='<option value="">＋ Create a separate patient profile</option>'+matches.map(p=>`<option value="${esc(p.id)}">${esc(p.patientName)} · ${esc(p.phone)}</option>`).join('');
          $('profileMatch').onchange=()=>{const p=matches.find(x=>x.id===$('profileMatch').value);if(p){$('patientName').value=p.patientName;$('patientName').readOnly=true;$('patientLocation').value=p.patientLocation||'';}else{$('patientName').readOnly=false;$('patientLocation').value='';}};
        }
      }catch(err){toast(err.message,true);}
    },350);
  });
  $('clearPatientForm').addEventListener('click',()=>{form.reset();$('patientName').readOnly=false;$('visitDate').value=today();$('appointmentFields').classList.add('hidden');$('appointmentDate').required=false;$('appointmentDate').value='';$('appointmentTime').value='';$('profileMatchWrap').classList.add('hidden');$('profileMatch').replaceChildren();$('saveSuccess').classList.add('hidden');});
  $('purpose').addEventListener('change',()=>{const purpose=$('purpose').value,isAppointment=purpose==='Appointment';$('appointmentFields').classList.toggle('hidden',!isAppointment);$('appointmentDate').required=isAppointment;if(!isAppointment){$('appointmentDate').value='';$('appointmentTime').value='';}const wanted=purpose==='Treatment Enquiry'?/treatment enquiry/i:isAppointment?/appointment confirmation/i:/^after your visit$/i;const match=state.messages.find(m=>wanted.test(m.title));if(match)$('messageAfterSave').value=match._id;});
  form.addEventListener('submit',savePatient);
}
function selectedMessage(id) { return state.messages.find(m => String(m._id) === String(id)); }
const OFFICE_WHATSAPP_NUMBER = '917075911710';
const APPOINTMENT_FORM_URL = `${window.location.origin}/appointment-request.html`;
function messageText(template, patient = {}, branch = {}) {
  if (!template) return '';
  const raw = String(template.body || '');
  const values = {
    name: patient.patientName || '[patient name]', patientName: patient.patientName || '[patient name]',
    appointmentDate: patient.appointmentDate ? fmtDate(patient.appointmentDate) : '[appointment date]',
    appointmentTime: patient.appointmentTime || 'To be confirmed',
    branchName: branch.name || patient.branchName || '[branch name]',
    branchAddress: branch.address || 'Please contact us for the full address',
    branchPhone: branch.phone || '+91 70759 11710',
    clinicTimings: branch.timings || "Please message reception for today's available timings.",
    appointmentLink: APPOINTMENT_FORM_URL,
    officeWhatsappLink: `https://wa.me/${OFFICE_WHATSAPP_NUMBER}`,
    mapLink: branch.mapLink || 'Please reply and we will share the map pin',
    reviewLink: branch.reviewLink || 'Please contact the branch for its Google review link'
  };
  let message = raw.replace(/\{([a-zA-Z]+)\}/g, (match, key) => Object.hasOwn(values, key) ? values[key] : match);
  if (/enquiry/i.test(template.title || '')) {
    if (!raw.includes('{appointmentLink}')) message += `\n\nRequest an appointment: ${values.appointmentLink}`;
    if (!raw.includes('{clinicTimings}')) message += `\n\nClinic timings: ${values.clinicTimings}`;
    if (!raw.includes('{officeWhatsappLink}')) message += `\n\nWhatsApp reception: ${values.officeWhatsappLink} (+91 70759 11710)`;
  }
  return message;
}
function waUrl(phone, text) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
function openMessageComposer(patient, initialTemplateId = '') {
  const modal = document.createElement('div');
  modal.id = 'messageComposerModal'; modal.className = 'modal-backdrop';
  const branch = state.branches.find(b => b.name === patient.branch) || {};
  const selectedId = initialTemplateId || state.messages[0]?._id || '';
  modal.innerHTML = `<section class="modal-card edit-visit-card" role="dialog" aria-modal="true" aria-labelledby="composeTitle">
    <div class="modal-icon">✉</div><h2 id="composeTitle">Review WhatsApp message</h2>
    <p class="muted">To: ${esc(patient.patientName || 'Patient')} · ${esc(patient.phone || '')}</p>
    <div class="field"><label for="composeTemplate">Message template</label><select id="composeTemplate" class="search-input">${state.messages.map(m=>`<option value="${esc(m._id)}" ${String(m._id)===String(selectedId)?'selected':''}>${esc(m.title)}</option>`).join('')}</select></div>
    <div class="field"><label for="composeText">Message (editable before opening WhatsApp)</label><textarea id="composeText" maxlength="1500" rows="9"></textarea><p class="helper">Review the name, date, branch and links before opening WhatsApp. Staff must press Send in WhatsApp.</p></div>
    <div class="form-actions"><button type="button" class="btn btn-outline" id="closeComposer">Cancel</button><button type="button" class="btn btn-outline" id="copyComposer">Copy message</button><button type="button" class="btn btn-primary" id="openComposerWhatsApp" ${patient.phone?'':'disabled'}>Open WhatsApp ↗</button></div>
  </section>`;
  document.body.appendChild(modal);
  const fill = () => { const template=selectedMessage($('composeTemplate').value); $('composeText').value=messageText(template,patient,branch); };
  fill(); $('composeTemplate').addEventListener('change',fill);
  $('closeComposer').addEventListener('click',()=>modal.remove());
  modal.addEventListener('click',e=>{if(e.target===modal)modal.remove();});
  $('copyComposer').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('composeText').value);toast('Edited message copied.');}catch{toast('Clipboard access is unavailable on this browser.',true);}});
  $('openComposerWhatsApp').addEventListener('click',()=>{const text=$('composeText').value.trim();if(!text){toast('Enter a message first.',true);return;}window.open(waUrl(patient.phone,text),'_blank','noopener,noreferrer');});
}
function updateMessagePreview() {
  const id = $('messageChoice')?.value;
  const template = selectedMessage(id);
  const branch = state.branches.find(b => b.name === $('branch')?.value);
  const text = messageText(template, { patientName:$('patientName')?.value, appointmentDate:$('appointmentDate')?.value }, branch);
  $('messagePreview').textContent = text || 'Select a message template to preview it here.';
}
async function savePatient(event) {
  event.preventDefault();
  const button=$('savePatientBtn');setBusy(button,true,'Saving…');
  const prepareWhatsApp=$('prepareWhatsApp')?.checked===true;
  const selectedTemplateId=$('messageAfterSave')?.value||'';
  try{
    const payload={
      patientName:$('patientName').value.trim(),phone:$('patientPhone').value.trim(),visitDate:$('visitDate').value,
      purpose:$('purpose').value,branch:$('branch').value,profileId:$('profileMatch')?.value||'',
      appointmentDate:$('appointmentDate')?.value||null,appointmentTime:$('appointmentTime')?.value||'',followUpDate:null,followUpStatus:'Not needed',
      patientLocation:$('patientLocation')?.value.trim()||'',shortNote:$('shortNote')?.value.trim()||'',marketingConsent:false
    };
    const result=await api('/api/patients',{method:'POST',body:JSON.stringify(payload)});
    const record=result.patient;
    const savedPatient={patientName:record.patientName,phone:record.phone,branch:record.branch,appointmentDate:payload.appointmentDate,appointmentTime:payload.appointmentTime};
    $('saveSuccess').classList.remove('hidden');
    $('saveSuccess').innerHTML=`<strong>Patient saved successfully.</strong> ${esc(record.patientName)} has been added to the shared register.<div class="patient-actions" style="margin-top:10px;justify-content:flex-start"><button type="button" class="btn btn-outline btn-small" id="openSavedProfile">Open patient profile</button><button type="button" class="btn btn-secondary btn-small" id="messageSavedPatient">Prepare WhatsApp message</button></div>`;
    $('openSavedProfile').addEventListener('click',async()=>{state.pendingProfileId=result.profileId;await showView('connect');});
    $('messageSavedPatient').addEventListener('click',()=>openMessageComposer(savedPatient,selectedTemplateId));
    toast('Patient saved successfully.');
    $('patientForm').reset();$('patientName').readOnly=false;$('visitDate').value=today();$('appointmentFields')?.classList.add('hidden');$('appointmentDate')?.removeAttribute('required');$('profileMatchWrap').classList.add('hidden');$('profileMatch').replaceChildren();
    if(prepareWhatsApp){
      if(state.messages.length)openMessageComposer(savedPatient,selectedTemplateId);
      else toast('Patient saved. Add a WhatsApp template to prepare a message.',true);
    }
  }catch(err){toast(err.message,true);}
  finally{setBusy(button,false);}
}

async function renderPatients(root, onlyFollowups) {
  const initialParams=new URLSearchParams();if(onlyFollowups)initialParams.set('followUp','pending');
  const [result,branchResult]=await Promise.all([api(`/api/patients?${initialParams}`),api('/api/branches')]);
  setCurrentPatients(result.patients);state.branches=branchResult.branches;
  const adminView=state.user.role==='admin'&&!onlyFollowups;
  const branchFilter=`<select id="branchFilter" class="search-input" style="max-width:190px"><option value="">All branches</option>${state.branches.map(b=>`<option>${esc(b.name)}</option>`).join('')}</select>`;
  const recordStatus=adminView?'<select id="recordStatus" class="search-input" style="max-width:190px"><option value="active">Active records</option><option value="archived">Archived records</option></select>':'';
  root.innerHTML=`
    <div class="page-heading"><div><p class="eyebrow">${onlyFollowups?'PATIENT CARE COORDINATION':'SHARED REGISTER'}</p><h1>${onlyFollowups?'Follow-ups':'Visit register'}</h1><p>${onlyFollowups?'Visitors marked for a follow-up.':'Search and manage visits added by you or other staff.'}</p></div>${!onlyFollowups?'<button class="btn btn-primary" id="addPatientTop">＋ Add patient</button>':''}</div>
    <section class="panel"><div class="toolbar"><input id="patientSearch" class="search-input" placeholder="Search by patient name or mobile…" aria-label="Search patient records">${branchFilter}${recordStatus}</div><div id="patientsResult" class="patient-list">${result.patients.length?result.patients.map(patientCard).join(''):emptyState('No patient records yet','Add your first patient to start the register.')}</div><p class="helper">Showing up to 250 records. Archived visits are hidden from the normal register.</p></section>`;
  $('addPatientTop')?.addEventListener('click',()=>showView('add'));
  const renderList=async()=>{
    const params=new URLSearchParams(),q=$('patientSearch').value.trim(),branch=$('branchFilter').value;
    if(q)params.set('q',q);if(branch)params.set('branch',branch);if(onlyFollowups)params.set('followUp','pending');if($('recordStatus')?.value==='archived')params.set('archived','1');
    try{const data=await api(`/api/patients?${params}`);setCurrentPatients(data.patients);$('patientsResult').innerHTML=data.patients.length?data.patients.map(patientCard).join(''):emptyState($('recordStatus')?.value==='archived'?'No archived visits':'No matching patients',$('recordStatus')?.value==='archived'?'Archived visits will appear here.':'Try another name or mobile number.');wirePatientCardActions($('patientsResult'));}
    catch(err){toast(err.message,true);}
  };
  let timer;$('patientSearch').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(renderList,250);});$('branchFilter').addEventListener('change',renderList);$('recordStatus')?.addEventListener('change',renderList);wirePatientCardActions(root);
}
function patientCard(p) {
  const archived=!!p.archivedAt;
  const editButton=!archived?`<button class="btn btn-outline btn-small" data-edit-visit="${esc(p._id)}">Edit visit</button>${p.profileId?`<button class="btn btn-outline btn-small" data-open-profile="${esc(p.profileId)}">Profile</button>`:''}`:'';
  const adminAction=state.user.role==='admin'?(archived?`<button class="btn btn-secondary btn-small" data-restore-visit="${esc(p._id)}">Restore</button>`:`<button class="btn btn-danger btn-small" data-archive-visit="${esc(p._id)}">Archive</button>`):'';
  return `<article class="patient-card ${archived?'is-archived':''}" data-patient-id="${esc(p._id)}">
    <div><h3>${esc(p.patientName)} ${archived?'<span class="pill">Archived</span>':''}</h3><p>☎ ${esc(p.phone)}</p><p>${esc(p.purpose)} · ${esc(p.branch)}</p></div>
    <div class="patient-meta">Visit: ${fmtDate(p.visitDate)}<br>Follow-up: <span class="pill ${p.followUpStatus==='Pending'?'pending':p.followUpStatus==='Completed'?'completed':''}">${esc(p.followUpStatus||'Not needed')}</span></div>
    <div class="patient-actions">${editButton}${!archived?`<select class="search-input patient-message" aria-label="Choose WhatsApp message">${state.messages.map(m=>`<option value="${esc(m._id)}" ${m.title.toLowerCase().includes('thank you')?'selected':''}>${esc(m.title)}</option>`).join('')}</select><button class="btn btn-secondary btn-small" data-wa="${esc(p._id)}">WhatsApp ↗</button>${p.followUpStatus==='Pending'?`<button class="btn btn-outline btn-small" data-done="${esc(p._id)}">Mark contacted</button>`:''}`:''}${adminAction}</div>
  </article>`;
}
function openEditVisit(patient) {
  const old=document.getElementById('editVisitModal');old?.remove();
  const branches=state.branches.length?[...state.branches]:[{name:patient.branch}];
  if(patient.branch&&!branches.some(item=>item.name===patient.branch))branches.unshift({name:patient.branch});
  const modal=document.createElement('div');modal.id='editVisitModal';modal.className='modal-backdrop';
  modal.innerHTML=`<section class="modal-card edit-visit-card" role="dialog" aria-modal="true" aria-labelledby="editVisitTitle"><div class="modal-icon">✎</div><h2 id="editVisitTitle">Edit visit record</h2><p class="muted">Changes are saved to this visit and its linked patient profile.</p><form id="editVisitForm" class="form-grid">
    <div class="field"><label>Patient name</label><input name="patientName" required maxlength="90" value="${esc(patient.patientName)}"></div>
    <div class="field"><label>Mobile number</label><input name="phone" required inputmode="tel" maxlength="20" value="${esc(patient.phone)}"></div>
    <div class="field"><label>Visit date</label><input name="visitDate" type="date" required value="${esc(String(patient.visitDate||'').slice(0,10))}"></div>
    <div class="field"><label>Purpose</label><select name="purpose">${['General Enquiry','Treatment Enquiry','Appointment','Existing Patient','Other'].map(x=>`<option ${patient.purpose===x?'selected':''}>${x}</option>`).join('')}</select></div>
    <div class="field"><label>Branch</label><select name="branch">${branches.map(x=>`<option ${patient.branch===x.name?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div>
    <div class="field"><label>Follow-up date</label><input name="followUpDate" type="date" value="${esc(String(patient.followUpDate||'').slice(0,10))}"></div>
    <div class="field"><label>Follow-up status</label><select name="followUpStatus">${['Not needed','Pending','Contacted','Completed'].map(x=>`<option ${patient.followUpStatus===x?'selected':''}>${x}</option>`).join('')}</select></div>
    <div class="field full"><label>Area / city</label><input name="patientLocation" maxlength="100" value="${esc(patient.patientLocation||'')}"></div>
    <div class="field full"><label>Reception note</label><textarea name="shortNote" maxlength="240">${esc(patient.shortNote||'')}</textarea></div>
    <div class="field full form-actions"><button type="button" class="btn btn-outline" id="cancelEditVisit">Cancel</button><button type="submit" class="btn btn-primary" id="saveEditVisit">Save changes</button></div>
  </form></section>`;
  document.body.appendChild(modal);
  $('cancelEditVisit').addEventListener('click',()=>modal.remove());
  modal.addEventListener('click',e=>{if(e.target===modal)modal.remove();});
  $('editVisitForm').addEventListener('submit',async e=>{e.preventDefault();const button=$('saveEditVisit');setBusy(button,true,'Saving…');const f=new FormData(e.target),payload=Object.fromEntries(f.entries());
    try{await api(`/api/patients/${encodeURIComponent(patient._id)}`,{method:'PATCH',body:JSON.stringify(payload)});modal.remove();toast('Patient visit updated.');await showView(state.view);}
    catch(err){toast(err.message,true);}finally{setBusy(button,false);}
  });
}
function wirePatientCardActions(root) {
  root.querySelectorAll('[data-wa]').forEach(btn=>btn.addEventListener('click',()=>{
    const card=btn.closest('[data-patient-id]'),patientId=btn.dataset.wa,patient=currentPatients.find(p=>String(p._id)===String(patientId));
    if(!patient){toast('Please refresh the patient list and try again.',true);return;}
    const template=selectedMessage(card.querySelector('.patient-message')?.value),branch=state.branches.find(b=>b.name===patient.branch);
    openMessageComposer({patientName:patient.patientName,phone:patient.phone,appointmentDate:patient.appointmentDate,branch:patient.branch},template?._id);
  }));
  root.querySelectorAll('[data-done]').forEach(btn=>btn.addEventListener('click',async()=>{try{await api(`/api/patients/${encodeURIComponent(btn.dataset.done)}/follow-up`,{method:'PATCH',body:JSON.stringify({status:'Contacted'})});toast('Follow-up updated.');await showView(state.view);}catch(err){toast(err.message,true);}}));
  root.querySelectorAll('[data-edit-visit]').forEach(btn=>btn.addEventListener('click',()=>{const patient=currentPatients.find(p=>String(p._id)===String(btn.dataset.editVisit));if(patient)openEditVisit(patient);}));
  root.querySelectorAll('[data-open-profile]').forEach(btn=>btn.addEventListener('click',async()=>{state.pendingProfileId=btn.dataset.openProfile;await showView('connect');}));
  root.querySelectorAll('[data-archive-visit]').forEach(btn=>btn.addEventListener('click',async()=>{const id=btn.dataset.archiveVisit;if(!window.confirm('Archive this visit record? It will disappear from the active register but can be restored by an administrator.'))return;try{await api(`/api/patients/${encodeURIComponent(id)}/archive`,{method:'PATCH',body:JSON.stringify({})});toast('Visit archived.');await showView(state.view);}catch(err){toast(err.message,true);}}));
  root.querySelectorAll('[data-restore-visit]').forEach(btn=>btn.addEventListener('click',async()=>{const id=btn.dataset.restoreVisit;if(!window.confirm('Restore this visit to the active patient register?'))return;try{await api(`/api/patients/${encodeURIComponent(id)}/restore`,{method:'PATCH',body:JSON.stringify({})});toast('Visit restored.');await showView(state.view);}catch(err){toast(err.message,true);}}));
}
// Keep the current record list available for WhatsApp actions on rendered patient cards.
function setCurrentPatients(list) { currentPatients = list || []; }

function renderMessages(root) {
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">MESSAGE LIBRARY</p><h1>WhatsApp messages</h1><p>Choose a template, personalise it and review it before opening WhatsApp.</p></div>${state.user.role==='admin'?'<button class="btn btn-primary" id="addMessageTemplate">＋ Add template</button>':''}</div>
  <div class="notice">Patient-facing messages are prepared for staff review and sending. Separate internal reception alerts can be sent automatically when the official Meta WhatsApp connection is configured in Administration &amp; settings.</div>
  <section class="panel"><div class="panel-head"><div><h2>Saved templates</h2><p>${state.messages.length} active templates · Available to the reception team</p></div></div>
    ${state.messages.map(m=>`<article class="message-row"><div class="message-content"><strong>${esc(m.title)}</strong><p>${esc(m.body)}</p></div><div class="patient-actions"><button class="btn btn-outline btn-small" data-preview-message="${esc(m._id)}">Preview</button>${state.user.role==='admin'?`<button class="btn btn-outline btn-small" data-edit-message="${esc(m._id)}">Edit</button><button class="btn btn-outline btn-small" data-duplicate-message="${esc(m._id)}">Duplicate</button><button class="btn btn-danger btn-small" data-archive-message="${esc(m._id)}">Archive</button>`:''}</div></article>`).join('')||emptyState('No active templates','Add a message template to get started.')}
  </section>`;
  $('addMessageTemplate')?.addEventListener('click',()=>openMessageTemplateEditor(null,()=>renderMessages(root)));
  root.querySelectorAll('[data-preview-message]').forEach(btn=>btn.addEventListener('click',()=>openMessageComposer({patientName:'Patient name',phone:'',branch:''},btn.dataset.previewMessage)));
  root.querySelectorAll('[data-edit-message]').forEach(btn=>btn.addEventListener('click',()=>{const m=selectedMessage(btn.dataset.editMessage);if(m)openMessageTemplateEditor(m,()=>renderMessages(root));}));
  root.querySelectorAll('[data-duplicate-message]').forEach(btn=>btn.addEventListener('click',async()=>{const m=selectedMessage(btn.dataset.duplicateMessage);if(!m)return;try{const result=await api('/api/messages',{method:'POST',body:JSON.stringify({title:`${m.title} copy`.slice(0,60),body:m.body})});state.messages.push(result.message);toast('Template duplicated.');renderMessages(root);}catch(e){toast(e.message,true);}}));
  root.querySelectorAll('[data-archive-message]').forEach(btn=>btn.addEventListener('click',async()=>{const m=selectedMessage(btn.dataset.archiveMessage);if(!m||!confirm(`Archive the “${m.title}” template? It will no longer appear in the message list.`))return;try{await api(`/api/messages/${encodeURIComponent(m._id)}`,{method:'DELETE',body:JSON.stringify({})});state.messages=state.messages.filter(x=>String(x._id)!==String(m._id));toast('Template archived.');renderMessages(root);}catch(e){toast(e.message,true);}}));
}
function openMessageTemplateEditor(template, onSaved) {
  const modal=document.createElement('div');modal.className='modal-backdrop';modal.id='messageTemplateModal';
  modal.innerHTML=`<section class="modal-card edit-visit-card" role="dialog" aria-modal="true" aria-labelledby="templateModalTitle"><div class="modal-icon">✎</div><h2 id="templateModalTitle">${template?'Edit message template':'Add message template'}</h2><form id="messageTemplateForm" class="form-stack"><div class="field"><label for="templateTitle">Template name</label><input id="templateTitle" required maxlength="60" value="${esc(template?.title||'')}" placeholder="e.g. Appointment reminder"></div><div class="field"><label for="templateBody">Message text</label><textarea id="templateBody" required maxlength="1500" rows="9" placeholder="Dear {name}, ...">${esc(template?.body||'')}</textarea><p class="helper">Placeholders: {name}, {appointmentDate}, {appointmentTime}, {branchName}, {branchAddress}, {branchPhone}, {mapLink}, {reviewLink}.</p></div><div class="form-actions"><button type="button" class="btn btn-outline" id="cancelTemplate">Cancel</button><button type="submit" class="btn btn-primary" id="saveTemplate">Save template</button></div></form></section>`;
  document.body.appendChild(modal);$('cancelTemplate').addEventListener('click',()=>modal.remove());modal.addEventListener('click',e=>{if(e.target===modal)modal.remove();});
  $('messageTemplateForm').addEventListener('submit',async e=>{e.preventDefault();const button=$('saveTemplate');setBusy(button,true,'Saving…');const payload={title:$('templateTitle').value.trim(),body:$('templateBody').value.trim()};try{const url=template?`/api/messages/${encodeURIComponent(template._id)}`:'/api/messages',result=await api(url,{method:template?'PATCH':'POST',body:JSON.stringify(payload)});if(template){state.messages=state.messages.map(m=>String(m._id)===String(template._id)?result.message:m);}else state.messages.push(result.message);modal.remove();toast(template?'Template updated.':'Template saved.');onSaved?.();}catch(err){toast(err.message,true);}finally{setBusy(button,false);}});
}

// -------------------------- Reception and administration screens --------------------------
function renderPatientConnect(root) {
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">PATIENT DIRECTORY</p><h1>Patient directory</h1><p>Find a patient by name or mobile number. Family members who share a number remain separate profiles.</p></div><button class="btn btn-primary" data-open-add>＋ New visit</button></div>
  <section class="panel"><div class="toolbar"><input id="connectSearch" class="search-input" placeholder="Search by mobile number or patient name…" aria-label="Search patients by mobile number or name">${state.user.role==='admin'?'<select id="connectArchiveFilter" class="search-input" style="max-width:180px"><option value="0">Active profiles</option><option value="1">Archived profiles</option></select>':''}</div><div id="connectResults" class="patient-list">Enter at least two characters to search.</div></section><div id="connectDetail"></div>`;
  root.querySelector('[data-open-add]').addEventListener('click',()=>showView('add'));
  let timer;
  $('connectSearch').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(search,250);});
  $('connectArchiveFilter')?.addEventListener('change',search);

  async function search() {
    const q=$('connectSearch').value.trim();
    if(q.length<2){$('connectResults').textContent='Enter at least two characters to search.';return;}
    try {
      const archived=$('connectArchiveFilter')?.value==='1'?'1':'0';
      const data=await api(`/api/patient-profiles/search?q=${encodeURIComponent(q)}&archived=${archived}`);
      $('connectResults').innerHTML=data.profiles.length?data.profiles.map(p=>`
        <article class="patient-card ${p.archivedAt?'is-archived':''}">
          <div><h3>${esc(p.patientName)} ${p.archivedAt?'<span class="pill">Archived</span>':''}</h3>
            <p>☎ ${esc(p.phone)} · ${esc(p.patientLocation||'Location not added')}</p>
            <p>${p.marketingConsent?'<span class="pill completed">WhatsApp updates opted-in</span>':'<span class="pill">No marketing consent</span>'}</p>
          </div>
          <div class="patient-actions">
            <button class="btn btn-secondary btn-small" data-profile-detail="${esc(p.id)}">View profile</button>
            ${!p.archivedAt?`<button class="btn btn-outline btn-small" data-profile-wa="${esc(p.id)}">WhatsApp</button>`:''}
          </div>
        </article>`).join(''):emptyState('No matching profile','Try another name or phone number.');
      $('connectResults').querySelectorAll('[data-profile-detail]').forEach(b=>b.addEventListener('click',()=>detail(b.dataset.profileDetail)));
      $('connectResults').querySelectorAll('[data-profile-wa]').forEach(b=>b.addEventListener('click',async()=>{
        try { const d=await api(`/api/patient-profiles/${encodeURIComponent(b.dataset.profileWa)}`); const latestVisit=d.visits?.[0],branch=state.branches.find(x=>x.name===latestVisit?.branch)||{};openMessageComposer({patientName:d.profile.patientName,phone:d.profile.phone,branch:branch.name||''}); }
        catch(e){toast(e.message,true);}
      }));
    } catch(e){toast(e.message,true);}
  }

  async function detail(id) {
    try {
      const d=await api(`/api/patient-profiles/${encodeURIComponent(id)}`),p=d.profile,visits=d.visits||[];
      const branch=state.branches.find(b=>visits[0]?.branch===b.name)||{};
      const adminControls=state.user.role==='admin'?(p.archivedAt
        ?'<button class="btn btn-secondary btn-small" id="restoreProfile">Restore profile</button>'
        :'<button class="btn btn-danger btn-small" id="archiveProfile">Archive profile</button>'):'';
      const links=`<div class="patient-actions">
        ${branch.mapLink?`<a class="btn btn-outline btn-small" href="${esc(branch.mapLink)}" target="_blank" rel="noopener">Directions ↗</a>`:''}
        ${branch.reviewLink&&!p.archivedAt?'<button class="btn btn-outline btn-small" id="reviewProfile">Request Google review</button>':''}
        ${adminControls}
        ${state.user.role==='admin'?'<button class="btn btn-danger btn-small" id="deleteProfile">Permanently delete</button>':''}
      </div>`;
      $('connectDetail').innerHTML=`<section class="panel">
        <div class="panel-head"><div><p class="eyebrow">PATIENT PROFILE</p><h2>${esc(p.patientName)} ${p.archivedAt?'<span class="pill">Archived</span>':''}</h2><p>☎ ${esc(p.phone)} · ${esc(p.patientLocation||'Location not added')}</p></div><span class="pill">${visits.length} visits</span></div>
        ${links}
        <form id="profileEdit" class="form-grid">
          <div class="field"><label>Patient name</label><input name="patientName" value="${esc(p.patientName)}" required maxlength="90" ${p.archivedAt?'disabled':''}></div>
          <div class="field"><label>Mobile number</label><input name="phone" value="${esc(p.phone)}" required ${p.archivedAt?'disabled':''}></div>
          <div class="field"><label>Area / city</label><input name="patientLocation" value="${esc(p.patientLocation)}" maxlength="100" ${p.archivedAt?'disabled':''}></div>
          <div class="field full"><label class="check-field"><input name="marketingConsent" type="checkbox" ${p.marketingConsent?'checked':''} ${p.archivedAt?'disabled':''}> Patient agreed to promotional WhatsApp updates</label><p class="helper">Service-related messages and promotional messages are different. Keep promotional consent off unless the patient agrees.</p></div>
          <div class="field full"><button class="btn btn-primary" type="submit" ${p.archivedAt?'disabled':''}>Save profile changes</button></div>
        </form>
        <div class="divider"></div><div class="panel-head"><div><h2>Visit history</h2><p>Reception history only; not a clinical medical record.</p></div></div>
        ${visits.length?`<div class="table-wrap"><table class="simple-table"><thead><tr><th>Date</th><th>Purpose</th><th>Branch</th><th>Follow-up</th></tr></thead><tbody>${visits.map(v=>`<tr><td>${fmtDate(v.visitDate)}${v.archivedAt?' · Archived':''}</td><td>${esc(v.purpose)}</td><td>${esc(v.branch)}</td><td>${esc(v.followUpStatus)}</td></tr>`).join('')}</tbody></table></div>`:emptyState('No visit history','This profile has no linked visits yet.')}
      </section>`;

      $('profileEdit').addEventListener('submit',async e=>{
        e.preventDefault();const f=new FormData(e.target);
        try {
          await api(`/api/patient-profiles/${encodeURIComponent(id)}`,{method:'PATCH',body:JSON.stringify({patientName:f.get('patientName'),phone:f.get('phone'),patientLocation:f.get('patientLocation')})});
          await api(`/api/patient-profiles/${encodeURIComponent(id)}/consent`,{method:'PATCH',body:JSON.stringify({consent:f.get('marketingConsent')==='on',source:'Patient profile'})});
          toast('Patient profile and linked visit contacts updated.');await detail(id);
        } catch(err){toast(err.message,true);}
      });
      $('archiveProfile')?.addEventListener('click',async()=>{
        if(!confirm(`Archive ${p.patientName} and hide this profile and its active visits? You can restore it later.`))return;
        try{await api(`/api/patient-profiles/${encodeURIComponent(id)}/archive`,{method:'PATCH',body:JSON.stringify({})});toast('Patient profile archived.');await detail(id);}
        catch(e){toast(e.message,true);}
      });
      $('restoreProfile')?.addEventListener('click',async()=>{
        if(!confirm(`Restore ${p.patientName} and its archived visits?`))return;
        try{await api(`/api/patient-profiles/${encodeURIComponent(id)}/restore`,{method:'PATCH',body:JSON.stringify({})});toast('Patient profile restored.');await detail(id);}
        catch(e){toast(e.message,true);}
      });
      $('deleteProfile')?.addEventListener('click',async()=>{
        const typed=window.prompt(`Permanently delete ${p.patientName} and all linked visits, appointments and campaign recipient records? This cannot be undone. Type the patient's exact name to confirm.`);
        if(typed===null)return;
        try{await api(`/api/patient-profiles/${encodeURIComponent(id)}`,{method:'DELETE',body:JSON.stringify({confirmName:typed})});toast('Patient profile and linked records deleted.');$('connectDetail').innerHTML='';await search();}
        catch(e){toast(e.message,true);}
      });
      $('reviewProfile')?.addEventListener('click',()=>openMessageComposer({patientName:p.patientName,phone:p.phone,branch:branch.name},state.messages.find(m=>m.title.toLowerCase().includes('review'))?._id));
    } catch(e){toast(e.message,true);}
  }
  if(state.pendingProfileId){const id=state.pendingProfileId;state.pendingProfileId='';detail(id);}
}

function renderFeaturedTreatments() {
  const items=(state.treatments||[]).filter(t=>t.active!==false&&t.featured).slice(0,3);
  if(!items.length)return '';
  return `<section class="panel treatment-feature-panel"><div class="panel-head"><div><p class="eyebrow">OUR SERVICES</p><h2>Treatments & services</h2><p>A quick look at services listed by the clinic.</p></div><button class="btn btn-outline btn-small" data-treatment-open>View all</button></div><div class="treatment-grid">${items.map(t=>treatmentCard(t,false)).join('')}</div></section>`;
}
function treatmentCard(t, adminMode=false) {
  const priceMarkup = (t.actualPrice || t.offerPrice) ? `<div class="treatment-prices">${t.actualPrice?`<span class="treatment-actual-price">${esc(t.actualPrice)}</span>`:''}${t.offerPrice?`<span class="treatment-offer-price">${esc(t.offerPrice)}</span>`:''}</div>` : (t.price?`<div class="treatment-meta"><span>${esc(t.price)}</span></div>`:'');
  return `<article class="treatment-card ${t.featured?'is-featured':''}"><div class="treatment-card-top"><span class="treatment-symbol">✺</span>${t.featured?'<span class="treatment-featured-label">Featured</span>':''}</div><p class="treatment-category">${esc(t.category||'Service')}</p><h3>${esc(t.title)}</h3><p>${esc(t.description)}</p>${t.duration?`<div class="treatment-meta"><span>${esc(t.duration)}</span></div>`:''}${priceMarkup}${adminMode?`<div class="treatment-actions"><button class="btn btn-outline btn-small" data-treatment-edit="${esc(t.id)}">Edit</button><button class="btn btn-danger btn-small" data-treatment-toggle="${esc(t.id)}">${t.active===false?'Restore':'Archive'}</button></div>`:''}</article>`;
}
async function renderTreatments(root) {
  const data=await api('/api/treatments');state.treatments=data.treatments||[];
  const isAdmin=state.user.role==='admin',active=state.treatments.filter(t=>t.active!==false),featured=active.filter(t=>t.featured),others=active.filter(t=>!t.featured);
  root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">SAVIOUR AYUSH HOSPITALS</p><h1>Treatments & services</h1><p>A simple guide to the clinic’s listed services and prices. Please confirm current availability and suitability with reception and the practitioner.</p></div>${isAdmin?'<button class="btn btn-primary" id="addTreatment">＋ Add service</button>':''}</div>
  <section class="treatment-hero"><div class="treatment-hero-mark">SA</div><div><p class="eyebrow">TRADITIONAL CARE · PERSONAL ATTENTION</p><h2>Care begins with a conversation.</h2><p>Explore the services listed by Saviour Ayush Hospitals. Please contact reception for current availability, timings and appointment details.</p></div></section>
  ${featured.length?`<section class="treatment-section"><div class="section-heading"><div><h2>Featured services</h2><p>Services highlighted by the clinic</p></div></div><div class="treatment-grid">${featured.map(t=>treatmentCard(t,isAdmin)).join('')}</div></section>`:''}
  ${others.length?`<section class="treatment-section"><div class="section-heading"><div><h2>More services</h2><p>Additional options listed by the clinic</p></div></div><div class="treatment-grid">${others.map(t=>treatmentCard(t,isAdmin)).join('')}</div></section>`:''}
  ${!active.length?emptyState('No services published yet',isAdmin?'Add the treatments and services currently offered by your clinic.':'Please ask reception about available treatments and services.'):''}
  <p class="treatment-disclaimer">Prices shown are from the clinic price list and should be confirmed with reception before booking. Service descriptions are general information only; suitability and treatment plans are discussed with the practitioner after consultation.</p>
  ${isAdmin&&state.treatments.some(t=>t.active===false)?`<section class="panel"><div class="panel-head"><div><h2>Archived services</h2><p>These are hidden from the staff-facing treatment list.</p></div></div><div class="treatment-grid">${state.treatments.filter(t=>t.active===false).map(t=>treatmentCard(t,true)).join('')}</div></section>`:''}`;
  $('addTreatment')?.addEventListener('click',()=>openTreatmentEditor(null));
  root.querySelectorAll('[data-treatment-edit]').forEach(b=>b.addEventListener('click',()=>openTreatmentEditor(state.treatments.find(t=>String(t.id)===b.dataset.treatmentEdit))));
  root.querySelectorAll('[data-treatment-toggle]').forEach(b=>b.addEventListener('click',async()=>{const t=state.treatments.find(x=>String(x.id)===b.dataset.treatmentToggle);if(!t)return;const next=state.treatments.map(x=>x.id===t.id?{...x,active:x.active===false}:x);try{const saved=await api('/api/treatments',{method:'PUT',body:JSON.stringify({treatments:next})});state.treatments=saved.treatments;toast(t.active===false?'Service restored.':'Service archived.');await renderTreatments(root);}catch(e){toast(e.message,true);}}));
}
function openTreatmentEditor(item) {
  const editing=!!item,modal=document.createElement('div');modal.className='modal-backdrop';modal.id='treatmentEditorModal';
  modal.innerHTML=`<section class="modal-card edit-visit-card" role="dialog" aria-modal="true" aria-labelledby="treatmentEditorTitle"><div class="modal-icon">✺</div><h2 id="treatmentEditorTitle">${editing?'Edit service':'Add a treatment or service'}</h2><p class="muted">Use clear, accurate wording. Only list services currently offered and confirmed by the clinic.</p><form id="treatmentEditorForm" class="form-stack"><div class="field"><label>Service name</label><input id="treatmentTitle" required maxlength="90" value="${esc(item?.title||'')}" placeholder="Enter the actual service name"></div><div class="field"><label>Category</label><input id="treatmentCategory" maxlength="50" value="${esc(item?.category||'General')}" placeholder="e.g. Panchakarma"></div><div class="field"><label>Short description</label><textarea id="treatmentDescription" rows="4" required maxlength="500" placeholder="A brief, factual description of the service">${esc(item?.description||'')}</textarea></div><div class="two-col"><div class="field"><label>Duration (optional)</label><input id="treatmentDuration" maxlength="40" value="${esc(item?.duration||'')}" placeholder="e.g. As advised"></div><div class="field"><label>Listed / actual price</label><input id="treatmentActualPrice" maxlength="40" value="${esc(item?.actualPrice||'')}" placeholder="e.g. ₹2,500"></div><div class="field"><label>Offer price (optional)</label><input id="treatmentOfferPrice" maxlength="40" value="${esc(item?.offerPrice||item?.price||'')}" placeholder="e.g. ₹2,000"></div></div><label class="check-field"><input id="treatmentFeatured" type="checkbox" ${item?.featured!==false?'checked':''}> Highlight this service</label><div class="form-actions"><button type="button" class="btn btn-outline" id="cancelTreatment">Cancel</button><button type="submit" class="btn btn-primary" id="saveTreatment">Save service</button></div></form></section>`;
  document.body.appendChild(modal);$('cancelTreatment').addEventListener('click',()=>modal.remove());modal.addEventListener('click',e=>{if(e.target===modal)modal.remove();});
  $('treatmentEditorForm').addEventListener('submit',async e=>{e.preventDefault();const payload={id:item?.id||`treatment-${Date.now()}`,title:$('treatmentTitle').value.trim(),category:$('treatmentCategory').value.trim()||'General',description:$('treatmentDescription').value.trim(),duration:$('treatmentDuration').value.trim(),price:'',actualPrice:$('treatmentActualPrice').value.trim(),offerPrice:$('treatmentOfferPrice').value.trim(),featured:$('treatmentFeatured').checked,active:item?.active!==false};const list=editing?state.treatments.map(t=>t.id===item.id?payload:t):[...state.treatments,payload];const button=$('saveTreatment');setBusy(button,true,'Saving…');try{const saved=await api('/api/treatments',{method:'PUT',body:JSON.stringify({treatments:list})});state.treatments=saved.treatments;modal.remove();toast('Treatment list saved.');await showView('treatments');}catch(err){toast(err.message,true);}finally{setBusy(button,false);}});
}

async function renderCalendar(root){
  const month=today().slice(0,7);
  root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">SCHEDULE & REMINDERS</p><h1>Appointments</h1><p>Plan visits, link bookings to patient profiles and keep appointment statuses up to date.</p></div></div>
  <section class="panel"><div class="toolbar"><label for="calendarMonth">Month</label><input id="calendarMonth" type="month" class="search-input" value="${month}" style="max-width:190px"></div><div id="calendarEvents" class="event-list">Loading calendar…</div></section>
  <section class="panel"><div class="panel-head"><div><h2>Book an appointment</h2><p>Link an existing patient when their mobile number is already registered.</p></div></div><form id="appointmentForm" class="form-grid">
    <div class="field"><label>Patient name</label><input name="patientName" id="calendarPatientName" required maxlength="90"></div>
    <div class="field"><label>Mobile number</label><input name="phone" id="calendarPatientPhone" required inputmode="tel" maxlength="20"></div>
    <div class="field full hidden" id="calendarProfileWrap"><label for="calendarProfileMatch">Matching patient profiles</label><select id="calendarProfileMatch" class="search-input"></select><p class="helper">Choose the correct person if this number is shared by family members.</p></div>
    <div class="field"><label>Date</label><input name="appointmentDate" type="date" required value="${today()}"></div><div class="field"><label>Time</label><input name="appointmentTime" type="time"></div>
    <div class="field"><label>Branch</label><select name="branch">${state.branches.map(b=>`<option value="${esc(b.name)}">${esc(b.name)}</option>`).join('')}</select></div><div class="field"><label>Reception note</label><input name="note" maxlength="240"></div>
    <div class="field full"><button class="btn btn-primary" type="submit">＋ Save appointment</button></div></form></section>
  ${state.user.role==='admin'?'<section class="panel"><div class="panel-head"><div><h2>Online appointment requests</h2><p>Review patient requests before confirming a booking.</p></div><button class="btn btn-outline btn-small" id="refreshPublicRequests" type="button">Refresh</button></div><div id="publicRequestList" class="event-list">Loading requests…</div></section>':''}`;
  async function load(){
    const m=$('calendarMonth').value||month;
    try{
      const data=await api(`/api/calendar?month=${encodeURIComponent(m)}`);
      $('calendarEvents').innerHTML=data.events.length?data.events.map(e=>{
        const canMessage=['Appointment','Follow-up'].includes(e.kind);
        const reminder=canMessage&&e.phone?`<button type="button" class="btn btn-outline btn-small" data-calendar-wa="${esc(e.phone)}" data-calendar-kind="${esc(e.kind)}" data-calendar-name="${esc(e.title)}" data-calendar-date="${esc(e.date)}" data-calendar-time="${esc(e.time||'')}" data-calendar-branch="${esc(e.branch||'')}">WhatsApp</button>`:'';
        const reschedule=e.kind==='Appointment'?`<button type="button" class="btn btn-outline btn-small" data-reschedule-appointment="${esc(e.id)}" data-reschedule-name="${esc(e.title)}" data-reschedule-phone="${esc(e.phone||'')}" data-reschedule-date="${esc(e.date)}" data-reschedule-time="${esc(e.time||'')}" data-reschedule-branch="${esc(e.branch||'')}">Change time</button>`:'';
        const statusControl=e.kind==='Appointment'?`<select class="event-status-select" aria-label="Appointment status" data-appointment-status="${esc(e.id)}">${['Scheduled','Confirmed','Completed','Cancelled','No show'].map(st=>`<option ${st===e.status?'selected':''}>${st}</option>`).join('')}</select>`:`<span class="pill">${esc(e.status||e.kind)}</span>`;
        return `<div class="event-row"><span class="event-date">${fmtDate(e.date)}</span><div class="event-main"><strong>${esc(e.title)}</strong><small>${esc(e.kind)}${e.time?' · '+esc(e.time):''}${e.branch?' · '+esc(e.branch):''}</small></div>${reschedule}${statusControl}${reminder}</div>`;
      }).join(''):emptyState('Nothing scheduled','No calendar items were found for this month.');
    }catch(e){$('calendarEvents').textContent=e.message;}
  }
  $('calendarMonth').addEventListener('change',load);await load();
  if(state.user.role==='admin'){
    const list=$('publicRequestList');
    async function loadPublicRequests(){
      try{
        const data=await api('/api/public/appointment-requests');
        list.innerHTML=data.requests.length?data.requests.map(r=>`<div class="event-row"><span class="event-date">${fmtDate(r.preferred_date)}</span><div class="event-main"><strong>${esc(r.patient_name)}</strong><small>${esc(r.phone)} · ${esc(r.treatment)} · ${esc(r.branch)}${r.preferred_time?' · '+esc(r.preferred_time):''}</small><small>Status: ${esc(r.status)}</small></div>${r.status==='Pending'?`<div class="patient-actions"><button class="btn btn-primary btn-small" data-public-request="${esc(r.id)}" data-request-status="Confirmed">Confirm</button><button class="btn btn-outline btn-small" data-public-request="${esc(r.id)}" data-request-status="Declined">Decline</button></div>`:''}</div>`).join(''):emptyState('No online requests','New patient requests will appear here.');
      }catch(e){list.textContent=e.message;}
    }
    await loadPublicRequests();
    $('refreshPublicRequests')?.addEventListener('click',loadPublicRequests);
    list?.addEventListener('click',async e=>{
      const b=e.target.closest('[data-public-request]');if(!b)return;
      const status=b.dataset.requestStatus;
      if(status==='Confirmed'&&!confirm('Confirm this request and add it to the appointment calendar?'))return;
      b.disabled=true;
      try{await api(`/api/public/appointment-requests/${encodeURIComponent(b.dataset.publicRequest)}`,{method:'PATCH',body:JSON.stringify({status})});toast(status==='Confirmed'?'Appointment confirmed and added to calendar.':'Request declined.');await Promise.all([loadPublicRequests(),load()]);}
      catch(err){toast(err.message,true);b.disabled=false;}
    });
  }
  $('calendarEvents').addEventListener('click',async e=>{
    const change=e.target.closest('[data-reschedule-appointment]');
    if(change){
      const modal=document.createElement('div');modal.className='modal-backdrop';
      modal.innerHTML=`<section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="rescheduleTitle"><div class="modal-icon">◷</div><h2 id="rescheduleTitle">Change appointment time</h2><p class="muted">${esc(change.dataset.rescheduleName)} · ${esc(change.dataset.reschedulePhone)}</p><form id="rescheduleForm" class="form-stack"><div class="field"><label for="newAppointmentDate">New date</label><input id="newAppointmentDate" type="date" required value="${esc(change.dataset.rescheduleDate)}"></div><div class="field"><label for="newAppointmentTime">New time</label><input id="newAppointmentTime" type="time" value="${esc(change.dataset.rescheduleTime)}"></div><p class="helper">Choose a time confirmed with the doctor. You can review a WhatsApp update after saving.</p><div class="form-actions"><button type="button" class="btn btn-outline" id="cancelReschedule">Cancel</button><button type="submit" class="btn btn-primary" id="saveReschedule">Save new time</button></div></form></section>`;
      document.body.appendChild(modal);$('cancelReschedule').addEventListener('click',()=>modal.remove());modal.addEventListener('click',ev=>{if(ev.target===modal)modal.remove();});
      $('rescheduleForm').addEventListener('submit',async ev=>{ev.preventDefault();const button=$('saveReschedule');setBusy(button,true,'Saving…');const date=$('newAppointmentDate').value,time=$('newAppointmentTime').value;
        try{await api(`/api/appointments/${encodeURIComponent(change.dataset.rescheduleAppointment)}`,{method:'PATCH',body:JSON.stringify({appointmentDate:date,appointmentTime:time})});modal.remove();$('calendarMonth').value=date.slice(0,7);await load();toast('Appointment updated. Review the WhatsApp message and press Send to notify the patient.');const template=state.messages.find(m=>/appointment time update/i.test(m.title));openMessageComposer({patientName:change.dataset.rescheduleName,phone:change.dataset.reschedulePhone,appointmentDate:date,appointmentTime:time,branch:change.dataset.rescheduleBranch},template?._id);}catch(err){toast(err.message,true);}finally{if(modal.isConnected)setBusy(button,false);}
      });return;
    }
    const b=e.target.closest('[data-calendar-wa]');if(!b)return;const kind=b.dataset.calendarKind,name=b.dataset.calendarName,date=b.dataset.calendarDate,time=b.dataset.calendarTime,branch=b.dataset.calendarBranch,template=state.messages.find(m=>kind==='Appointment'?m.title.toLowerCase().includes('appointment'):m.title.toLowerCase().includes('follow'));openMessageComposer({patientName:name,phone:b.dataset.calendarWa,appointmentDate:date,appointmentTime:time,branch},template?._id);
  });
  $('calendarEvents').addEventListener('change',async e=>{const select=e.target.closest('[data-appointment-status]');if(!select)return;try{await api(`/api/appointments/${encodeURIComponent(select.dataset.appointmentStatus)}`,{method:'PATCH',body:JSON.stringify({status:select.value})});toast('Appointment status updated.');await load();}catch(err){toast(err.message,true);await load();}});
  let profileTimer;
  $('calendarPatientPhone').addEventListener('input',()=>{
    clearTimeout(profileTimer);$('calendarProfileWrap').classList.add('hidden');$('calendarProfileMatch').replaceChildren();$('calendarPatientName').readOnly=false;
    profileTimer=setTimeout(async()=>{const phone=$('calendarPatientPhone').value.trim();if(phone.replace(/\D/g,'').length<10)return;try{const found=await api(`/api/patient-profiles?phone=${encodeURIComponent(phone)}`),profiles=found.profiles||[];if(!profiles.length)return;$('calendarProfileWrap').classList.remove('hidden');$('calendarProfileMatch').innerHTML='<option value="">＋ Book without linking a profile</option>'+profiles.map(p=>`<option value="${esc(p.id)}">${esc(p.patientName)} · ${esc(p.phone)}</option>`).join('');$('calendarProfileMatch').onchange=()=>{const chosen=profiles.find(p=>p.id===$('calendarProfileMatch').value);if(chosen){$('calendarPatientName').value=chosen.patientName;$('calendarPatientName').readOnly=true;}else{$('calendarPatientName').readOnly=false;}};}catch(err){toast(err.message,true);}},300);
  });
  $('appointmentForm').addEventListener('submit',async e=>{e.preventDefault();const payload=Object.fromEntries(new FormData(e.target).entries());payload.profileId=$('calendarProfileMatch')?.value||'';try{await api('/api/appointments',{method:'POST',body:JSON.stringify(payload)});toast('Appointment saved.');e.target.reset();$('calendarPatientName').readOnly=false;$('calendarProfileWrap').classList.add('hidden');$('calendarMonth').value=payload.appointmentDate.slice(0,7);await load();}catch(err){toast(err.message,true);}});
}

async function renderDiary(root){
  const data=await api('/api/tasks');root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">DAILY FRONT DESK</p><h1>Reception diary</h1><p>Shared admin tasks, call-backs and operational reminders.</p></div></div><section class="panel"><div class="panel-head"><div><h2>Add a task</h2><p>Do not enter diagnoses or sensitive clinical details.</p></div></div><form id="taskForm" class="form-grid"><div class="field"><label>Task title</label><input name="title" required maxlength="120" placeholder="e.g. Call back enquiry"></div><div class="field"><label>Due date</label><input name="dueDate" type="date"></div><div class="field"><label>Assigned to</label><input name="assignedTo" maxlength="80" placeholder="Staff name (optional)"></div><div class="field"><label>Details</label><input name="details" maxlength="500" placeholder="Short reception note"></div><div class="field full"><button class="btn btn-primary">＋ Add task</button></div></form></section><section class="panel"><div class="panel-head"><div><h2>Open and recent tasks</h2><p>${data.tasks.filter(t=>t.status!=='Done').length} tasks still open</p></div></div><div id="taskList" class="task-list">${data.tasks.length?data.tasks.map(taskCard).join(''):emptyState('No tasks yet','Add your first reception reminder above.')}</div></section>`;
  $('taskForm').addEventListener('submit',async e=>{e.preventDefault();const payload=Object.fromEntries(new FormData(e.target).entries());try{await api('/api/tasks',{method:'POST',body:JSON.stringify(payload)});toast('Task added.');await renderDiary(root);}catch(err){toast(err.message,true);}});wireTaskButtons(root);
}
function taskCard(t){return `<article class="task-row"><div><strong>${esc(t.title)}</strong><small>${esc(t.details||'No extra details')} · Due ${fmtDate(t.due_date)} · ${esc(t.created_by_name||'Staff')}</small></div><div class="patient-actions"><span class="pill ${t.status==='Done'?'completed':'pending'}">${esc(t.status)}</span>${t.status!=='Done'?`<button class="btn btn-outline btn-small" data-task-done="${esc(t.id)}">Mark done</button>`:''}</div></article>`;}
function wireTaskButtons(root){root.querySelectorAll('[data-task-done]').forEach(b=>b.addEventListener('click',async()=>{try{await api(`/api/tasks/${encodeURIComponent(b.dataset.taskDone)}`,{method:'PATCH',body:JSON.stringify({status:'Done'})});toast('Task completed.');await showView('diary');}catch(e){toast(e.message,true);}}));}

async function renderMedia(root){
  const data=await api('/api/media');root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">HOSPITAL ASSETS</p><h1>Media library</h1><p>Approved hospital images and posters for staff reference.</p></div></div>${data.uploadAvailable?'<section class="panel"><form id="mediaForm" class="form-grid"><div class="field"><label>Image file</label><input id="mediaFile" type="file" accept="image/jpeg,image/png,image/webp" required></div><div class="field"><label>Category</label><select id="mediaCategory"><option>General</option><option>Treatment information</option><option>Festival greeting</option><option>Hospital promotion</option><option>Patient education</option></select></div><div class="field full"><button class="btn btn-primary">Upload to media library</button></div></form></section>':'<div class="notice warning"><strong>Uploads are currently disabled.</strong> This Cloudflare deployment has no connected file-storage service. We have not asked you to add a payment card. Existing records are unaffected.</div>'}<section class="panel"><div class="panel-head"><div><h2>Saved media</h2><p>${data.media.length} items</p></div></div><div class="media-grid">${data.media.length?data.media.map(m=>`<article class="media-card"><img src="/api/media/${encodeURIComponent(m.id)}/file" alt="${esc(m.file_name)}" loading="lazy"><strong>${esc(m.file_name)}</strong><small>${esc(m.category)} · ${(m.size_bytes/1024).toFixed(0)} KB</small>${state.user.role==='admin'?`<button type="button" class="btn btn-outline btn-small" data-media-delete="${esc(m.id)}">Delete</button>`:''}</article>`).join(''):emptyState('No images saved','Upload an approved hospital image to start the library.')}</div></section>`;
  $('mediaForm')?.addEventListener('submit',async e=>{e.preventDefault();const file=$('mediaFile').files[0];if(!file)return;if(file.size>4*1024*1024){toast('Choose an image under 4 MB.',true);return;}const reader=new FileReader();reader.onload=async()=>{try{const base64=String(reader.result).split(',')[1];await api('/api/media',{method:'POST',body:JSON.stringify({fileName:file.name,mimeType:file.type,category:$('mediaCategory').value,base64})});toast('Image uploaded.');await renderMedia(root);}catch(err){toast(err.message,true);}};reader.readAsDataURL(file);});
  root.querySelectorAll('[data-media-delete]').forEach(b=>b.addEventListener('click',async()=>{if(!window.confirm('Delete this media item?'))return;try{await api(`/api/media/${encodeURIComponent(b.dataset.mediaDelete)}`,{method:'DELETE'});toast('Media item deleted.');await renderMedia(root);}catch(err){toast(err.message,true);}}));
}

async function renderCampaigns(root){
  const [campaignData,mediaData]=await Promise.all([api('/api/campaigns'),api('/api/media')]);state.campaignRecipients=[];state.campaignSelected=new Set();
  root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">WHATSAPP BUSINESS WORKSPACE</p><h1>Campaigns</h1><p>Prepare a message for opted-in patients, preview recipients and keep a campaign record.</p></div></div><div class="notice warning">This version does not automatically send WhatsApp broadcasts. It prepares a consent-filtered recipient list for manual sending/export. Actual automated delivery requires WhatsApp Business Platform credentials, approved templates and provider approval. Images selected below must be attached manually in WhatsApp; this app does not send campaign media automatically.</div><section class="panel"><div class="panel-head"><div><h2>Create campaign</h2><p>Recipients without recorded marketing consent are excluded.</p></div></div><form id="campaignForm" class="form-grid"><div class="field"><label>Campaign name</label><input id="campaignTitle" required maxlength="100" placeholder="e.g. Festival greetings"></div><div class="field"><label>Campaign type</label><select id="campaignKind"><option>General</option><option>Treatment information</option><option>Festival greeting</option><option>Hospital update</option></select></div><div class="field"><label>Recipients</label><select id="campaignMode"><option value="all">All opted-in profiles</option><option value="selected">Selected profiles</option></select></div><div class="field"><label>Attach media reference (optional)</label><select id="campaignMedia"><option value="">No media selected</option>${mediaData.media.map(m=>`<option value="${esc(m.id)}">${esc(m.file_name)}</option>`).join('')}</select></div><div class="field full hidden" id="campaignSearchWrap"><label>Find opted-in patients</label><input id="campaignSearch" class="search-input" placeholder="Search by patient name or phone"><div id="campaignSearchResults" class="selection-list"></div><p class="helper">Tick the people to include. Only profiles with marketing consent are eligible.</p></div><div class="field full"><label>Message</label><textarea id="campaignMessage" rows="4" required maxlength="1500" placeholder="Write your WhatsApp message. Use {name} for a patient name."></textarea></div><div class="field full"><button class="btn btn-secondary" id="previewCampaignBtn" type="button">Preview recipients</button></div></form><div id="campaignPreview" class="hidden"></div></section><section class="panel"><div class="panel-head"><div><h2>Campaign history</h2><p>Drafts and manually prepared recipient lists</p></div></div>${campaignData.campaigns.length?campaignData.campaigns.map(c=>`<div class="message-row"><div><strong>${esc(c.title)}</strong><p>${esc(c.kind)} · ${c.recipient_count} recipients · ${esc(c.status)} · ${fmtDate(c.created_at)}</p></div><div class="patient-actions"><a class="btn btn-outline btn-small" href="/api/campaigns/${encodeURIComponent(c.id)}/recipients.csv">Recipient CSV</a>${c.status==='Draft'?`<button type="button" class="btn btn-secondary btn-small" data-campaign-prepare="${esc(c.id)}">Mark prepared</button>`:''}</div></div>`).join(''):emptyState('No campaigns yet','Your saved campaigns will appear here.')}</section>`;
  $('campaignMode').addEventListener('change',()=>{$('campaignSearchWrap').classList.toggle('hidden',$('campaignMode').value!=='selected');});
  root.querySelectorAll('[data-campaign-prepare]').forEach(b=>b.addEventListener('click',async()=>{try{await api(`/api/campaigns/${encodeURIComponent(b.dataset.campaignPrepare)}/prepared`,{method:'PATCH',body:'{}'});toast('Campaign marked ready for manual WhatsApp sending.');await renderCampaigns(root);}catch(e){toast(e.message,true);}}));
  let searchTimer;$('campaignSearch').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(async()=>{const q=$('campaignSearch').value.trim();if(q.length<2){$('campaignSearchResults').innerHTML='';return;}try{const d=await api(`/api/patient-profiles/search?q=${encodeURIComponent(q)}`);$('campaignSearchResults').innerHTML=d.profiles.filter(p=>p.marketingConsent).map(p=>`<label class="selection-item"><input type="checkbox" data-campaign-person="${esc(p.id)}" ${state.campaignSelected.has(p.id)?'checked':''}><span>${esc(p.patientName)} · ${esc(p.phone)}</span></label>`).join('')||'<span class="helper">No opted-in profile found.</span>'; $('campaignSearchResults').querySelectorAll('[data-campaign-person]').forEach(c=>c.addEventListener('change',()=>{if(c.checked)state.campaignSelected.add(c.dataset.campaignPerson);else state.campaignSelected.delete(c.dataset.campaignPerson);}));}catch(e){toast(e.message,true);}},250);});
  $('previewCampaignBtn').addEventListener('click',async()=>{const mode=$('campaignMode').value;try{const result=await api('/api/campaigns/preview',{method:'POST',body:JSON.stringify({title:$('campaignTitle').value,message:$('campaignMessage').value,kind:$('campaignKind').value,targetMode:mode,profileIds:[...state.campaignSelected]})});state.campaignRecipients=result.recipients;$('campaignPreview').classList.remove('hidden');$('campaignPreview').innerHTML=`<div class="notice"><strong>${result.recipientCount} eligible recipients.</strong> Profiles without opt-in and duplicate phone numbers are excluded. This is a preview only; no messages have been sent.</div><p class="helper">${result.recipients.slice(0,8).map(r=>esc(r.patientName)).join(' · ')}${result.recipientCount>8?' · and more':''}</p><button class="btn btn-primary" id="saveCampaignBtn" ${result.recipientCount?'':'disabled'}>Save campaign draft</button>`;$('saveCampaignBtn').addEventListener('click',saveCampaign);}catch(e){toast(e.message,true);}});
  async function saveCampaign(){try{const result=await api('/api/campaigns',{method:'POST',body:JSON.stringify({title:$('campaignTitle').value,message:$('campaignMessage').value,kind:$('campaignKind').value,targetMode:$('campaignMode').value,mediaAssetId:$('campaignMedia').value,recipients:state.campaignRecipients})});toast(`Campaign draft saved with ${result.recipientCount} recipients.`);await renderCampaigns(root);const row=root.querySelector('.message-row');if(row)row.scrollIntoView({behavior:'smooth',block:'center'});}catch(e){toast(e.message,true);}}
}

async function renderReports(root){const d=await api('/api/reports');const max=Math.max(1,...d.monthly.map(x=>x.visits));root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">HOSPITAL OVERVIEW</p><h1>Reports</h1><p>Reception activity by month, branch and enquiry purpose.</p></div></div><div class="stat-grid">${statCard('Unique profiles',d.profiles,'♙','People saved in Patients')}${statCard('Returning profiles',d.returningProfiles,'↻','Profiles with more than one visit')}${statCard('Marketing opt-ins',d.marketingOptIns,'✉','Recorded WhatsApp consent')}</div><section class="panel"><div class="panel-head"><div><h2>Monthly visits</h2><p>Last 12 months with recorded activity</p></div></div>${d.monthly.map(m=>`<div class="bar-row"><span>${esc(m.month)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(2,(m.visits/max)*100)}%"></div></div><strong>${m.visits}</strong></div>`).join('')||emptyState('No report data','Visit activity will appear here.')}</section><div class="two-col"><section class="panel"><h2>Branch-wise visits</h2>${d.branches.map(b=>`<div class="event-row"><strong>${esc(b.branch)}</strong><span>${b.visits} visits</span></div>`).join('')||'No branch data'}</section><section class="panel"><h2>Enquiry purpose</h2>${d.purposes.map(p=>`<div class="event-row"><strong>${esc(p.purpose)}</strong><span>${p.visits}</span></div>`).join('')||'No purpose data'}</section></div>`;}


async function renderSettings(root) {
  const [branchData, staffData, whatsappStatus] = await Promise.all([api('/api/branches'), api('/api/staff'), api('/api/admin/whatsapp/status')]);
  state.branches = branchData.branches;
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">ADMINISTRATION</p><h1>Settings</h1><p>Manage branch information and staff access.</p></div></div>
    <div class="notice">Patient WhatsApp contact: <strong>+91 70759 11710</strong> · <a href="https://wa.me/917075911710" target="_blank" rel="noopener noreferrer">Open WhatsApp ↗</a>. Set each branch's verified opening hours below.</div>
    <section class="panel"><div class="panel-head"><div><h2>Hospital branches</h2><p>These names appear in the patient registration form.</p></div></div><form id="branchesForm" class="form-grid">${state.branches.map((b,i)=>`<div class="field full"><label>Branch ${i+1} name</label><input name="name" data-branch-index="${i}" value="${esc(b.name)}" required maxlength="70"></div><div class="field"><label>Full address</label><input name="address" data-branch-index="${i}" value="${esc(b.address)}" maxlength="180" placeholder="Street, area, city, PIN"></div><div class="field"><label>Google Maps directions link</label><input name="mapLink" data-branch-index="${i}" value="${esc(b.mapLink)}" maxlength="300" placeholder="https://maps.app.goo.gl/…"></div><div class="field"><label>Google review link</label><input name="reviewLink" data-branch-index="${i}" value="${esc(b.reviewLink||'')}" maxlength="300" placeholder="https://g.page/r/…/review"></div><div class="field"><label>Reception phone</label><input name="phone" data-branch-index="${i}" value="${esc(b.phone||'7075911710')}" maxlength="20" placeholder="Phone number"></div><div class="field"><label>Clinic timings</label><input name="timings" data-branch-index="${i}" value="${esc(b.timings||'')}" maxlength="120" placeholder="Add verified days and hours"></div><div class="field full"><div class="divider"></div></div>`).join('')}<div class="field full"><button type="submit" class="btn btn-primary">Save branch details</button></div></form></section>
    <section class="panel"><div class="panel-head"><div><h2>WhatsApp connection</h2><p>Internal reception alerts and patient contact messaging.</p></div><span class="pill ${whatsappStatus.configured?'completed':'pending'}">${whatsappStatus.configured?'Connected':'Not connected'}</span></div>
      <div class="notice ${whatsappStatus.configured?'':'warning'}">${whatsappStatus.configured?`Alerts are configured for ${esc(whatsappStatus.recipient||'the saved reception number')}. A test sends the approved template to that number.`:'To enable alerts, configure the Meta WhatsApp Cloud API secrets in Cloudflare. No automatic messages are sent until every required setting is valid.'}</div>
      <div class="event-row"><div><strong>Alert template</strong><small>${esc(whatsappStatus.templateName)} · ${esc(whatsappStatus.languageCode)}</small></div><span>${whatsappStatus.configured?'Ready':'Needs setup'}</span></div>
      <div class="event-row"><div><strong>Patient WhatsApp messages</strong><small>Staff can prepare enquiry, confirmation, reminder and reschedule messages. A staff member must review and press Send in WhatsApp; automatic patient sending is not active in this version.</small></div><span class="pill pending">Staff sends</span></div>
      <div class="event-row"><div><strong>Patient privacy</strong><small>Internal alerts contain the event type and branch only—not patient names, phone numbers or clinical details.</small></div></div>
      <div class="form-actions"><button type="button" class="btn btn-secondary" id="testWhatsAppAlert" ${whatsappStatus.configured?'':'disabled'}>Send test alert</button></div>
      <p class="helper">A successful API response means Meta accepted the alert request; it does not by itself confirm delivery. The destination should be a staff/reception WhatsApp number, preferably different from the API sender number.</p>
    </section>
    <section class="panel"><div class="panel-head"><div><h2>Staff accounts</h2><p>Create separate logins for your aunty and sister. Never share one login.</p></div></div><form id="staffForm" class="form-grid"><div class="field"><label for="staffName">Staff member name</label><input id="staffName" required maxlength="60" placeholder="e.g. Reception Staff"></div><div class="field"><label for="staffUsername">Username</label><input id="staffUsername" required maxlength="40" placeholder="e.g. reception1"></div><div class="field full"><label for="staffPassword">Temporary password (12+ characters)</label><input id="staffPassword" type="password" required minlength="12" autocomplete="new-password"></div><div class="field full"><button type="submit" class="btn btn-primary">＋ Create staff login</button></div></form><div class="divider"></div><div id="staffList">${staffData.users.map(u => `<div class="staff-row"><div><strong>${esc(u.displayName)} ${u.role==='admin'?'(Admin)':''}</strong><small>@${esc(u.username)} · ${u.active?'Active':'Disabled'}</small></div>${u.role==='staff'?`<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-outline btn-small" data-reset-staff="${esc(u._id)}">Reset password</button><button class="btn ${u.active?'btn-outline':'btn-secondary'} btn-small" data-toggle-staff="${esc(u._id)}" data-active="${u.active}">${u.active?'Disable':'Enable'}</button></div>`:''}</div>`).join('')}</div></section>
    <section class="panel"><div class="panel-head"><div><h2>Data export</h2><p>Download a CSV copy of the patient register for your own backup.</p></div></div><div class="form-actions"><a class="btn btn-outline" href="/api/export.csv">⬇ Download patient CSV</a><a class="btn btn-primary" href="/api/export/backup.json">⬇ Download full JSON backup</a></div><p class="helper">Keep the JSON backup private. It contains patient contact data and password hashes.</p></section>
    <section class="panel"><div class="panel-head"><div><h2>Backup status</h2><p>Manual backup is available without adding a payment card.</p></div></div><div class="notice warning">Automatic cloud backups are not enabled because this Cloudflare deployment has no R2 storage connected. Use the full JSON backup above regularly and keep it in a private, secure location.</div></section>
    <section class="panel"><div class="panel-head"><div><h2>Activity history</h2><p>Recent administrative actions, not clinical records.</p></div></div><div id="auditList" class="event-list">Loading activity…</div></section>`;
  $('branchesForm').addEventListener('submit', saveBranches);
  $('staffForm').addEventListener('submit', createStaff);
  $('testWhatsAppAlert')?.addEventListener('click', async () => {
    const button=$('testWhatsAppAlert');setBusy(button,true,'Sending test…');
    try {
      const result=await api('/api/admin/whatsapp/test',{method:'POST',body:'{}'});
      toast(result.accepted?'Meta accepted the test alert request. Check the reception WhatsApp.':'Test alert was not accepted.',!result.accepted);
    } catch(error) { toast(error.message,true); }
    finally { setBusy(button,false); }
  });
  root.querySelectorAll('[data-toggle-staff]').forEach(btn => btn.addEventListener('click', async () => {
    try { const active = btn.dataset.active !== 'true'; await api(`/api/staff/${btn.dataset.toggleStaff}/active`,{method:'PATCH',body:JSON.stringify({active})}); toast(active?'Staff account enabled.':'Staff account disabled.'); await showView('settings'); }
    catch(err){toast(err.message,true);}
  }));
  root.querySelectorAll('[data-reset-staff]').forEach(btn => btn.addEventListener('click', async () => {
    const temporaryPassword = window.prompt('Enter a new temporary password (at least 12 characters). Share it privately with this staff member.');
    if (temporaryPassword === null) return;
    try { await api(`/api/staff/${btn.dataset.resetStaff}/password`,{method:'PATCH',body:JSON.stringify({password:temporaryPassword})}); toast('Password reset. The staff member must change it at next sign-in.'); }
    catch(err){toast(err.message,true);}
  }));
  async function loadBackups(){const target=$('backupList');if(!target)return;try{const b=await api('/api/backups');target.innerHTML=b.backups.length?b.backups.map(x=>`<div class="event-row"><span>${esc(x.key)}</span><a class="btn btn-outline btn-small" href="/api/backups/download?key=${encodeURIComponent(x.key)}">Download</a></div>`).join(''):'No backups found yet.';}catch(e){target.textContent=e.message;}}
  async function loadAudit(){try{const a=await api('/api/audit');$('auditList').innerHTML=a.logs.length?a.logs.slice(0,20).map(x=>`<div class="event-row"><div><strong>${esc(x.action)}</strong><small>${esc(x.user_name)} · ${esc(x.details)}</small></div><span>${fmtDate(x.created_at)}</span></div>`).join(''):'No activity recorded yet.';}catch(e){$('auditList').textContent=e.message;}}
  $('runBackupBtn')?.addEventListener('click',async()=>{const b=$('runBackupBtn');setBusy(b,true,'Creating…');try{const out=await api('/api/backups/run',{method:'POST',body:'{}'});toast(`Backup created: ${out.key}`);await loadBackups();}catch(e){toast(e.message,true);}finally{setBusy(b,false);}});
  await loadAudit();
}
async function saveBranches(event) {
  event.preventDefault();
  const inputs = [...$('branchesForm').querySelectorAll('[data-branch-index]')];
  const branches = state.branches.map((b,i) => {
    const get = name => inputs.find(el => Number(el.dataset.branchIndex)===i && el.name===name)?.value || '';
    return { name:get('name'), address:get('address'), mapLink:get('mapLink'), reviewLink:get('reviewLink'), phone:get('phone'), timings:get('timings') };
  });
  const button = event.submitter; setBusy(button,true,'Saving…');
  try { const result = await api('/api/branches',{method:'PUT',body:JSON.stringify({branches})}); state.branches=result.branches; toast('Branch details saved.'); }
  catch(err){toast(err.message,true);} finally{setBusy(button,false);}
}
async function createStaff(event) {
  event.preventDefault(); const button=event.submitter; setBusy(button,true,'Creating…');
  try { await api('/api/staff',{method:'POST',body:JSON.stringify({displayName:$('staffName').value,username:$('staffUsername').value,password:$('staffPassword').value})}); toast('Staff login created. Share the username and temporary password privately.'); await showView('settings'); }
  catch(err){toast(err.message,true);} finally{setBusy(button,false);}
}

start();
