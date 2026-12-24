const $ = (id) => document.getElementById(id);
const state = { user: null, branches: [], messages: [], view: 'dashboard', lastSaved: null, campaignRecipients: [], campaignSelected: new Set() };
let currentPatients = [];
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDate = (v) => {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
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
  $('mobileMenuBtn').addEventListener('click', () => $('mobileMenu').classList.toggle('open'));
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
    const [branches, messages] = await Promise.all([api('/api/branches'), api('/api/messages')]);
    state.branches = branches.branches;
    state.messages = messages.messages;
  } catch (err) { toast(err.message, true); }
  await showView('dashboard');
  if (state.user.mustChangePassword) $('passwordModal').classList.remove('hidden');
}
function buildMobileMenu() {
  const nav = [ ['dashboard','Dashboard'], ['add','Add patient'], ['patients','Patient records'], ['followups','Follow-ups'], ['connect','Patient Connect'], ['calendar','Calendar'], ['diary','Reception diary'], ['messages','WhatsApp messages'], ['campaigns','Campaigns'], ['media','Media library'], ['reports','Reports'] ];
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
  if (view === 'settings' && state.user.role !== 'admin') return;
  $('mobileMenu').classList.remove('open');
  showView(view);
}
async function showView(view) {
  state.view = view;
  const titles = { dashboard:'Dashboard', add:'Add patient', patients:'Patient records', followups:'Follow-ups', connect:'Patient Connect', calendar:'Calendar', diary:'Reception diary', messages:'WhatsApp messages', campaigns:'WhatsApp campaigns', media:'Media library', reports:'Reports', settings:'Settings' };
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
    if (view === 'diary') await renderDiary(root);
    if (view === 'messages') renderMessages(root);
    if (view === 'campaigns') await renderCampaigns(root);
    if (view === 'media') await renderMedia(root);
    if (view === 'reports') await renderReports(root);
    if (view === 'settings') await renderSettings(root);
    root.focus({ preventScroll:true });
  } catch (err) { root.innerHTML = `<div class="notice warning">${esc(err.message)}</div>`; }
}

async function renderDashboard(root) {
  const [summary, patientData] = await Promise.all([api('/api/summary'), api('/api/patients')]);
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
    <section class="panel"><div class="panel-head"><div><h2>Quick actions</h2><p>Common reception tasks</p></div></div><div class="quick-grid">
      <button class="quick-action" data-action="go-add"><span class="quick-icon">＋</span><span><strong>Register a patient</strong><small>Add a new visitor or enquiry</small></span></button>
      <button class="quick-action" data-action="go-patients"><span class="quick-icon">▤</span><span><strong>Find a patient</strong><small>Search saved records</small></span></button>
      <button class="quick-action" data-action="go-messages"><span class="quick-icon">✉</span><span><strong>WhatsApp messages</strong><small>Choose a saved message</small></span></button>
      <button class="quick-action" data-action="go-calendar"><span class="quick-icon">▦</span><span><strong>Calendar</strong><small>Appointments, birthdays and follow-ups</small></span></button>
      <button class="quick-action" data-action="go-connect"><span class="quick-icon">♙</span><span><strong>Patient Connect</strong><small>Find a person and view visit history</small></span></button>
    </div></section>
    <section class="panel"><div class="panel-head"><div><h2>Recent registrations</h2><p>Latest patient enquiry records</p></div><button class="btn btn-outline btn-small" data-action="go-patients">View all</button></div>${recent.length ? `<div class="patient-list">${recent.map(patientCard).join('')}</div>` : emptyState('No patients yet','Your first patient registration will appear here.')}</section>`;
  root.querySelectorAll('[data-action="go-add"]').forEach(b => b.addEventListener('click', () => showView('add')));
  root.querySelectorAll('[data-action="go-patients"]').forEach(b => b.addEventListener('click', () => showView('patients')));
  root.querySelectorAll('[data-action="go-messages"]').forEach(b => b.addEventListener('click', () => showView('messages')));
  root.querySelectorAll('[data-action="go-calendar"]').forEach(b => b.addEventListener('click', () => showView('calendar')));
  root.querySelectorAll('[data-action="go-connect"]').forEach(b => b.addEventListener('click', () => showView('connect')));
  wirePatientCardActions(root);
}
function statCard(label, value, icon, foot, warning = false) {
  return `<div class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon">${icon}</span></div><div class="stat-number">${Number(value || 0).toLocaleString('en-IN')}</div><div class="stat-foot">${warning ? '<span class="pill pending">Needs follow-up</span>' : foot}</div></div>`;
}
function emptyState(title, text) { return `<div class="empty-state"><div class="empty-icon">☘</div><strong>${title}</strong><span>${text}</span></div>`; }

function renderAddPatient(root) {
  const branches = state.branches.length ? state.branches : [{name:'Main Branch',address:'Tirupati, Andhra Pradesh, India',mapLink:''}];
  const messageOptions = state.messages.map(m => `<option value="${esc(m._id)}">${esc(m.title)}</option>`).join('');
  root.innerHTML = `
    <div class="page-heading"><div><p class="eyebrow">NEW REGISTRATION</p><h1>Add patient</h1><p>Enter the visitor's basic details. Avoid recording diagnoses or unnecessary medical details here.</p></div></div>
    <div class="two-col"><section class="panel"><div class="panel-head"><div><h2>Patient details</h2><p>Fields marked * are required.</p></div></div>
      <form id="patientForm" class="form-grid">
        <div class="field"><label for="patientName">Patient name *</label><input id="patientName" required maxlength="90" placeholder="Full name"></div>
        <div class="field"><label for="patientPhone">WhatsApp / phone number *</label><input id="patientPhone" required inputmode="tel" maxlength="20" placeholder="10-digit number or +country code"><p class="helper">For Indian numbers, enter the 10-digit mobile number or +91 followed by it.</p></div>
        <div class="field full hidden" id="profileMatchWrap"><label for="profileMatch">Existing profiles on this number</label><select id="profileMatch" class="search-input"></select><p class="helper">A family may share one phone number. Choose the correct person, or create a separate profile.</p></div>
        <div class="field"><label for="birthday">Birthday (optional)</label><input id="birthday" type="date"></div>
        <div class="field"><label for="anniversary">Anniversary (optional)</label><input id="anniversary" type="date"></div>
        <div class="field full"><label class="check-field"><input id="marketingConsent" type="checkbox"> Patient has agreed to receive hospital updates and offers on WhatsApp.</label><p class="helper">Leave unchecked unless the patient has clearly opted in. Appointment and care-related communication is handled separately.</p></div>
        <div class="field"><label for="visitDate">Visit date *</label><input id="visitDate" type="date" required value="${today()}"></div>
        <div class="field"><label for="purpose">Purpose of visit *</label><select id="purpose" required><option value="">Select purpose</option><option>General Enquiry</option><option>Treatment Enquiry</option><option>Appointment</option><option>Existing Patient</option><option>Other</option></select></div>
        <div class="field"><label for="branch">Hospital branch *</label><select id="branch" required>${branches.map(b => `<option value="${esc(b.name)}">${esc(b.name)}</option>`).join('')}</select></div>
        <div class="field"><label for="patientLocation">Patient's area / city</label><input id="patientLocation" maxlength="100" placeholder="e.g. Tirupati"></div>
        <div class="field"><label for="appointmentDate">Appointment date (if any)</label><input id="appointmentDate" type="date"></div>
        <div class="field"><label for="followUpDate">Follow-up date (if needed)</label><input id="followUpDate" type="date"></div>
        <div class="field"><label for="followUpStatus">Follow-up status</label><select id="followUpStatus"><option>Not needed</option><option>Pending</option><option>Contacted</option><option>Completed</option></select></div>
        <div class="field"><label for="messageChoice">WhatsApp message</label><select id="messageChoice"><option value="">Don't prepare a message</option>${messageOptions}</select></div>
        <div class="field full"><label for="shortNote">Short reception note (optional)</label><textarea id="shortNote" maxlength="240" placeholder="Only a brief administrative note; do not enter diagnosis or sensitive medical details."></textarea></div>
        <div class="field full"><div class="form-actions"><button type="button" class="btn btn-outline" id="clearPatientForm">Clear form</button><button type="submit" class="btn btn-primary" id="savePatientBtn">Save patient</button></div></div>
      </form>
      <div id="saveSuccess" class="notice hidden" style="margin-top:16px"></div>
    </section>
    <aside><section class="panel"><div class="panel-head"><div><h2>WhatsApp preview</h2><p>Personalised using patient details</p></div></div><div id="messagePreview" class="message-preview">Select a message template to preview it here.</div><p class="helper">WhatsApp opens with the message ready. Staff must check it and press Send.</p></section><section class="panel"><h2 style="font-size:14px;margin:0 0 8px">Quick reminder</h2><p class="helper">Save only the information needed for reception and follow-up. Keep patient records private and sign out on shared phones.</p></section></aside></div>`;
  const form = $('patientForm');
  let profileLookupTimer;
  $('patientPhone').addEventListener('input', () => {
    clearTimeout(profileLookupTimer);
    profileLookupTimer = setTimeout(async () => {
      const phone=$('patientPhone').value.trim();
      if(phone.replace(/\D/g,'').length<10){$('profileMatchWrap').classList.add('hidden');return;}
      try {
        const found=await api(`/api/patient-profiles?phone=${encodeURIComponent(phone)}`),matches=found.profiles||[];
        $('profileMatchWrap').classList.toggle('hidden',!matches.length);
        if(matches.length){
          $('profileMatch').innerHTML='<option value="">＋ Create a separate patient profile</option>'+matches.map(p=>`<option value="${esc(p.id)}">${esc(p.patientName)} · ${esc(p.phone)} · ${p.marketingConsent?'Updates opted-in':'No marketing consent'}</option>`).join('');
          $('profileMatch').onchange=()=>{const p=matches.find(x=>x.id===$('profileMatch').value);if(p){$('patientName').value=p.patientName;$('patientLocation').value=p.patientLocation||'';$('birthday').value=(p.birthday||'').slice(0,10);$('anniversary').value=(p.anniversary||'').slice(0,10);$('marketingConsent').checked=p.marketingConsent;}};
        }
      } catch(err){toast(err.message,true);}
    },350);
  });
  ['patientName','appointmentDate','branch','messageChoice'].forEach(id => $(id).addEventListener('input', updateMessagePreview));
  $('followUpDate').addEventListener('change', () => {
    if ($('followUpDate').value && $('followUpStatus').value === 'Not needed') $('followUpStatus').value = 'Pending';
    if (!$('followUpDate').value && $('followUpStatus').value === 'Pending') $('followUpStatus').value = 'Not needed';
  });
  $('clearPatientForm').addEventListener('click', () => { form.reset(); $('visitDate').value = today(); $('messagePreview').textContent = 'Select a message template to preview it here.'; });
  form.addEventListener('submit', savePatient);
  updateMessagePreview();
}
function selectedMessage(id) { return state.messages.find(m => String(m._id) === String(id)); }
function messageText(template, patient, branch) {
  if (!template) return '';
  const date = patient.appointmentDate ? fmtDate(patient.appointmentDate) : '[appointment date]';
  return String(template.body || '').replaceAll('{name}', patient.patientName || '[patient name]')
    .replaceAll('{appointmentDate}', date)
    .replaceAll('{branchAddress}', branch?.address || 'Please contact us for the full address')
    .replaceAll('{mapLink}', branch?.mapLink || 'Please reply and we will share the map pin');
}
function waUrl(phone, text) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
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
  const button = $('savePatientBtn');
  setBusy(button, true, 'Saving…');
  try {
    const payload = {
      patientName:$('patientName').value, phone:$('patientPhone').value, visitDate:$('visitDate').value,
      purpose:$('purpose').value, branch:$('branch').value, patientLocation:$('patientLocation').value,
      appointmentDate:$('appointmentDate').value || null, followUpDate:$('followUpDate').value || null,
      followUpStatus:$('followUpStatus').value, shortNote:$('shortNote').value,
      profileId:$('profileMatch')?.value || '', birthday:$('birthday')?.value || null, anniversary:$('anniversary')?.value || null, marketingConsent:$('marketingConsent')?.checked === true
    };
    const result = await api('/api/patients', { method:'POST', body:JSON.stringify(payload) });
    const record = result.patient;
    state.lastSaved = record;
    const message = selectedMessage($('messageChoice').value);
    const branch = state.branches.find(b => b.name === record.branch);
    const text = messageText(message, { patientName:record.patientName, appointmentDate:record.appointmentDate }, branch);
    const success = $('saveSuccess');
    success.classList.remove('hidden');
    success.innerHTML = `<strong>Patient saved successfully.</strong> ${esc(record.patientName)} has been added to the shared register.${text ? ` <button type="button" class="btn btn-secondary btn-small" id="openSavedWhatsApp" style="margin-top:9px">Open WhatsApp message ↗</button>` : ''}`;
    if (text) $('openSavedWhatsApp').addEventListener('click', () => window.open(waUrl(record.phone, text), '_blank', 'noopener,noreferrer'));
    toast('Patient saved. Other staff can now see this record.');
    $('patientForm').reset();
    $('visitDate').value = today();
    $('followUpStatus').value = 'Not needed';
    $('profileMatchWrap')?.classList.add('hidden'); $('profileMatch')?.replaceChildren(); $('marketingConsent').checked=false;
    $('messagePreview').textContent = 'Select a message template to preview it here.';
  } catch (err) { toast(err.message, true); }
  finally { setBusy(button, false); }
}

async function renderPatients(root, onlyFollowups) {
  const [result, branchResult] = await Promise.all([api(`/api/patients${onlyFollowups ? '?followUp=pending' : ''}`), api('/api/branches')]);
  setCurrentPatients(result.patients);
  state.branches = branchResult.branches;
  const branchFilter = `<select id="branchFilter" class="search-input" style="max-width:190px"><option value="">All branches</option>${state.branches.map(b => `<option>${esc(b.name)}</option>`).join('')}</select>`;
  root.innerHTML = `
    <div class="page-heading"><div><p class="eyebrow">${onlyFollowups ? 'PATIENT CARE COORDINATION' : 'SHARED REGISTER'}</p><h1>${onlyFollowups ? 'Follow-ups' : 'Patient records'}</h1><p>${onlyFollowups ? 'Visitors marked for a follow-up.' : 'Search patients added by you or other staff.'}</p></div>${!onlyFollowups ? '<button class="btn btn-primary" id="addPatientTop">＋ Add patient</button>' : ''}</div>
    <section class="panel"><div class="toolbar"><input id="patientSearch" class="search-input" placeholder="Search by patient name, phone or area…" aria-label="Search patient records">${branchFilter}</div><div id="patientsResult" class="patient-list">${result.patients.length ? result.patients.map(patientCard).join('') : emptyState(onlyFollowups ? 'No pending follow-ups' : 'No patient records yet', onlyFollowups ? 'Patients marked as pending will appear here.' : 'Add your first patient to start the register.')}</div><p class="helper">Showing up to 250 records. Use search to find a patient.</p></section>`;
  $('addPatientTop')?.addEventListener('click', () => showView('add'));
  const renderList = async () => {
    const q = $('patientSearch').value.trim();
    const branch = $('branchFilter').value;
    const params = new URLSearchParams(); if (q) params.set('q', q); if (branch) params.set('branch', branch); if (onlyFollowups) params.set('followUp','pending');
    try {
      const data = await api(`/api/patients?${params.toString()}`);
      setCurrentPatients(data.patients);
      $('patientsResult').innerHTML = data.patients.length ? data.patients.map(patientCard).join('') : emptyState('No matching patients','Try another name, phone number or area.');
      wirePatientCardActions($('patientsResult'));
    } catch (err) { toast(err.message, true); }
  };
  let searchTimer;
  $('patientSearch').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderList, 250); });
  $('branchFilter').addEventListener('change', renderList);
  wirePatientCardActions(root);
}
function patientCard(p) {
  return `<article class="patient-card" data-patient-id="${esc(p._id)}">
    <div><h3>${esc(p.patientName)}</h3><p>☎ ${esc(p.phone)} · ${esc(p.patientLocation || 'Location not added')}</p><p>${esc(p.purpose)} · ${esc(p.branch)}</p></div>
    <div class="patient-meta">Visit: ${fmtDate(p.visitDate)}<br>Appointment: ${fmtDate(p.appointmentDate)}<br>Follow-up: <span class="pill ${p.followUpStatus === 'Pending' ? 'pending' : p.followUpStatus === 'Completed' ? 'completed' : ''}">${esc(p.followUpStatus || 'Not needed')}</span></div>
    <div class="patient-actions"><select class="search-input patient-message" aria-label="Choose WhatsApp message">${state.messages.map(m => `<option value="${esc(m._id)}" ${m.title.toLowerCase().includes('thank you') ? 'selected' : ''}>${esc(m.title)}</option>`).join('')}</select><button class="btn btn-secondary btn-small" data-wa="${esc(p._id)}">WhatsApp ↗</button>${p.followUpStatus === 'Pending' ? `<button class="btn btn-outline btn-small" data-done="${esc(p._id)}">Mark contacted</button>` : ''}</div>
  </article>`;
}
function wirePatientCardActions(root) {
  root.querySelectorAll('[data-wa]').forEach(btn => btn.addEventListener('click', () => {
    const card = btn.closest('[data-patient-id]');
    const patientId = btn.dataset.wa;
    // Patient cards are rendered from the most recent list in the DOM; all data is also carried in data attributes below.
    const patient = currentPatients.find(p => String(p._id) === String(patientId));
    if (!patient) { toast('Please refresh the patient list and try again.', true); return; }
    const templateId = card.querySelector('.patient-message')?.value;
    const template = selectedMessage(templateId);
    const branch = state.branches.find(b => b.name === patient.branch);
    window.open(waUrl(patient.phone, messageText(template, { patientName:patient.patientName, appointmentDate:patient.appointmentDate }, branch)), '_blank', 'noopener,noreferrer');
  }));
  root.querySelectorAll('[data-done]').forEach(btn => btn.addEventListener('click', async () => {
    try { await api(`/api/patients/${btn.dataset.done}/follow-up`, { method:'PATCH', body:JSON.stringify({ status:'Contacted' }) }); toast('Follow-up updated.'); await showView(state.view); }
    catch (err) { toast(err.message, true); }
  }));
}
// Keep the current record list available for WhatsApp actions on rendered patient cards.
function setCurrentPatients(list) { currentPatients = list || []; }

function renderMessages(root) {
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">READY-TO-USE TEMPLATES</p><h1>WhatsApp messages</h1><p>Choose a saved message when registering a patient or from their record.</p></div></div>
  <div class="notice">Messages are prepared with the patient's name and relevant branch details. WhatsApp opens with the text filled in; staff must review it and tap Send. This app does not send messages silently.</div>
  <section class="panel"><div class="panel-head"><div><h2>Saved message library</h2><p>${state.messages.length} templates available</p></div></div>${state.messages.map(m => `<div class="message-row"><div><strong>${esc(m.title)}</strong><p>${esc(m.body)}</p></div><button class="btn btn-outline btn-small" data-copy-message="${esc(m._id)}">Copy</button></div>`).join('')}</section>
  ${state.user.role === 'admin' ? `<section class="panel"><div class="panel-head"><div><h2>Add a custom message</h2><p>Use {name}, {appointmentDate}, {branchAddress} or {mapLink} as placeholders.</p></div></div><form id="newMessageForm" class="form-grid"><div class="field"><label for="newMessageTitle">Message name</label><input id="newMessageTitle" required maxlength="60" placeholder="e.g. Holiday hours"></div><div class="field full"><label for="newMessageBody">Message text</label><textarea id="newMessageBody" required maxlength="1000" placeholder="Dear {name}, ..."></textarea></div><div class="field full"><button class="btn btn-primary" type="submit">Save message template</button></div></form></section>` : ''}`;
  root.querySelectorAll('[data-copy-message]').forEach(btn => btn.addEventListener('click', async () => {
    const m = selectedMessage(btn.dataset.copyMessage); if (!m) return;
    try { await navigator.clipboard.writeText(m.body); toast('Message template copied.'); } catch { toast('Clipboard access is unavailable on this browser.', true); }
  }));
  $('newMessageForm')?.addEventListener('submit', async e => {
    e.preventDefault(); const b = e.submitter; setBusy(b,true,'Saving…');
    try { const result = await api('/api/messages',{method:'POST',body:JSON.stringify({title:$('newMessageTitle').value,body:$('newMessageBody').value})}); state.messages.push(result.message); toast('Message template saved.'); renderMessages(root); }
    catch(err){toast(err.message,true);} finally{setBusy(b,false);}
  });
}

// -------------------------- V2.0 screens --------------------------
function renderPatientConnect(root) {
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">PATIENT RELATIONSHIP</p><h1>Patient Connect</h1><p>Find a person by name or phone and see their visit history. Shared family numbers remain separate profiles.</p></div><button class="btn btn-primary" data-open-add>＋ New visit</button></div>
  <section class="panel"><div class="toolbar"><input id="connectSearch" class="search-input" placeholder="Enter a patient name or phone number…" aria-label="Search patient profiles"></div><div id="connectResults" class="patient-list">Enter at least two characters to search patient profiles.</div></section><div id="connectDetail"></div>`;
  root.querySelector('[data-open-add]').addEventListener('click',()=>showView('add'));
  let timer; $('connectSearch').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(search,250);});
  async function search(){const q=$('connectSearch').value.trim();if(q.length<2){$('connectResults').textContent='Enter at least two characters to search patient profiles.';return;}try{const data=await api(`/api/patient-profiles/search?q=${encodeURIComponent(q)}`);$('connectResults').innerHTML=data.profiles.length?data.profiles.map(p=>`<article class="patient-card"><div><h3>${esc(p.patientName)}</h3><p>☎ ${esc(p.phone)} · ${esc(p.patientLocation||'Location not added')}</p><p>${p.marketingConsent?'<span class="pill completed">WhatsApp updates opted-in</span>':'<span class="pill">No marketing consent</span>'}</p></div><div class="patient-meta">Birthday: ${fmtDate(p.birthday)}<br>Anniversary: ${fmtDate(p.anniversary)}</div><div class="patient-actions"><button class="btn btn-secondary btn-small" data-profile-detail="${esc(p.id)}">View profile & history</button></div></article>`).join(''):emptyState('No matching profile','Try another name or phone number.');$('connectResults').querySelectorAll('[data-profile-detail]').forEach(b=>b.addEventListener('click',()=>detail(b.dataset.profileDetail)));}catch(e){toast(e.message,true);}}
  async function detail(id){try{const d=await api(`/api/patient-profiles/${encodeURIComponent(id)}`),p=d.profile,visits=d.visits||[];$('connectDetail').innerHTML=`<section class="panel"><div class="panel-head"><div><h2>${esc(p.patientName)}</h2><p>Profile · ${esc(p.phone)}</p></div><span class="pill">${visits.length} visits</span></div><form id="profileEdit" class="form-grid"><div class="field"><label>Patient name</label><input name="patientName" value="${esc(p.patientName)}" required maxlength="90"></div><div class="field"><label>Phone</label><input name="phone" value="${esc(p.phone)}" required></div><div class="field"><label>Area / city</label><input name="patientLocation" value="${esc(p.patientLocation)}" maxlength="100"></div><div class="field"><label>Birthday</label><input name="birthday" type="date" value="${esc((p.birthday||'').slice(0,10))}"></div><div class="field"><label>Anniversary</label><input name="anniversary" type="date" value="${esc((p.anniversary||'').slice(0,10))}"></div><div class="field full"><label class="check-field"><input name="marketingConsent" type="checkbox" ${p.marketingConsent?'checked':''}> Agreed to receive hospital updates and offers on WhatsApp</label><p class="helper">Only opted-in profiles are included in marketing campaigns. Untick to withdraw consent.</p></div><div class="field full"><button class="btn btn-primary" type="submit">Save profile</button></div></form><div class="divider"></div><div class="panel-head"><div><h2>Visit history</h2><p>Reception history only; not a clinical medical record.</p></div></div>${visits.length?`<div class="table-wrap"><table class="simple-table"><thead><tr><th>Date</th><th>Purpose</th><th>Branch</th><th>Follow-up</th></tr></thead><tbody>${visits.map(v=>`<tr><td>${fmtDate(v.visitDate)}</td><td>${esc(v.purpose)}</td><td>${esc(v.branch)}</td><td>${esc(v.followUpStatus)}</td></tr>`).join('')}</tbody></table></div>`:emptyState('No visit history','This profile has no linked visits yet.')}</section>`;
      $('profileEdit').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target);try{await api(`/api/patient-profiles/${encodeURIComponent(id)}`,{method:'PATCH',body:JSON.stringify({patientName:f.get('patientName'),phone:f.get('phone'),patientLocation:f.get('patientLocation'),birthday:f.get('birthday')||null,anniversary:f.get('anniversary')||null})});await api(`/api/patient-profiles/${encodeURIComponent(id)}/consent`,{method:'PATCH',body:JSON.stringify({consent:f.get('marketingConsent')==='on',source:'Patient Connect'})});toast('Patient profile updated.');await detail(id);}catch(err){toast(err.message,true);}});
    }catch(e){toast(e.message,true);}}
}

async function renderCalendar(root){
  const month=today().slice(0,7);root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">SCHEDULE & REMINDERS</p><h1>Calendar</h1><p>Appointments, follow-ups, birthdays and anniversaries.</p></div></div><section class="panel"><div class="toolbar"><label for="calendarMonth">Month</label><input id="calendarMonth" type="month" class="search-input" value="${month}" style="max-width:190px"></div><div id="calendarEvents" class="event-list">Loading calendar…</div></section><section class="panel"><div class="panel-head"><div><h2>Add appointment</h2><p>Administrative appointment details only.</p></div></div><form id="appointmentForm" class="form-grid"><div class="field"><label>Patient name</label><input name="patientName" required maxlength="90"></div><div class="field"><label>Phone</label><input name="phone" required inputmode="tel"></div><div class="field"><label>Date</label><input name="appointmentDate" type="date" required value="${today()}"></div><div class="field"><label>Time</label><input name="appointmentTime" type="time"></div><div class="field"><label>Branch</label><select name="branch">${state.branches.map(b=>`<option>${esc(b.name)}</option>`).join('')}</select></div><div class="field"><label>Reception note</label><input name="note" maxlength="240"></div><div class="field full"><button class="btn btn-primary" type="submit">＋ Save appointment</button></div></form></section>`;
  async function load(){const m=$('calendarMonth').value||month;try{const data=await api(`/api/calendar?month=${encodeURIComponent(m)}`);$('calendarEvents').innerHTML=data.events.length?data.events.map(e=>{const canMessage=['Appointment','Follow-up'].includes(e.kind)||(['Birthday','Anniversary'].includes(e.kind)&&e.marketingConsent);const reminder=canMessage&&e.phone?`<button type="button" class="btn btn-outline btn-small" data-calendar-wa="${esc(e.phone)}" data-calendar-kind="${esc(e.kind)}" data-calendar-name="${esc(e.title)}" data-calendar-date="${esc(e.date)}">WhatsApp</button>`:'';return `<div class="event-row"><span class="event-date">${fmtDate(e.date)}</span><div><strong>${esc(e.title)}</strong><small>${esc(e.kind)}${e.time?' · '+esc(e.time):''}${e.branch?' · '+esc(e.branch):''}</small></div><span class="pill">${esc(e.status||e.kind)}</span>${reminder}</div>`;}).join(''):emptyState('Nothing scheduled','No calendar items were found for this month.');}catch(e){$('calendarEvents').textContent=e.message;}}
  $('calendarMonth').addEventListener('change',load);await load();$('calendarEvents').addEventListener('click',e=>{const b=e.target.closest('[data-calendar-wa]');if(!b)return;const kind=b.dataset.calendarKind,name=b.dataset.calendarName,date=fmtDate(b.dataset.calendarDate);const message=kind==='Birthday'?`Dear ${name}, warm birthday wishes from Saviour Ayush Hospital! 🎂🙏`:kind==='Anniversary'?`Dear ${name}, warm anniversary wishes from Saviour Ayush Hospital! 🙏`:`Dear ${name}, this is a friendly reminder from Saviour Ayush Hospital about your ${kind.toLowerCase()} on ${date}. Please reply if you need any assistance. 🙏`;window.open(waUrl(b.dataset.calendarWa,message),'_blank','noopener,noreferrer');});$('appointmentForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target),payload=Object.fromEntries(f.entries());try{await api('/api/appointments',{method:'POST',body:JSON.stringify(payload)});toast('Appointment saved.');e.target.reset();$('calendarMonth').value=payload.appointmentDate.slice(0,7);await load();}catch(err){toast(err.message,true);}});
}

async function renderDiary(root){
  const data=await api('/api/tasks');root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">DAILY FRONT DESK</p><h1>Reception diary</h1><p>Shared admin tasks, call-backs and operational reminders.</p></div></div><section class="panel"><div class="panel-head"><div><h2>Add a task</h2><p>Do not enter diagnoses or sensitive clinical details.</p></div></div><form id="taskForm" class="form-grid"><div class="field"><label>Task title</label><input name="title" required maxlength="120" placeholder="e.g. Call back enquiry"></div><div class="field"><label>Due date</label><input name="dueDate" type="date"></div><div class="field"><label>Assigned to</label><input name="assignedTo" maxlength="80" placeholder="Staff name (optional)"></div><div class="field"><label>Details</label><input name="details" maxlength="500" placeholder="Short reception note"></div><div class="field full"><button class="btn btn-primary">＋ Add task</button></div></form></section><section class="panel"><div class="panel-head"><div><h2>Open and recent tasks</h2><p>${data.tasks.filter(t=>t.status!=='Done').length} tasks still open</p></div></div><div id="taskList" class="task-list">${data.tasks.length?data.tasks.map(taskCard).join(''):emptyState('No tasks yet','Add your first reception reminder above.')}</div></section>`;
  $('taskForm').addEventListener('submit',async e=>{e.preventDefault();const payload=Object.fromEntries(new FormData(e.target).entries());try{await api('/api/tasks',{method:'POST',body:JSON.stringify(payload)});toast('Task added.');await renderDiary(root);}catch(err){toast(err.message,true);}});wireTaskButtons(root);
}
function taskCard(t){return `<article class="task-row"><div><strong>${esc(t.title)}</strong><small>${esc(t.details||'No extra details')} · Due ${fmtDate(t.due_date)} · ${esc(t.created_by_name||'Staff')}</small></div><div class="patient-actions"><span class="pill ${t.status==='Done'?'completed':'pending'}">${esc(t.status)}</span>${t.status!=='Done'?`<button class="btn btn-outline btn-small" data-task-done="${esc(t.id)}">Mark done</button>`:''}</div></article>`;}
function wireTaskButtons(root){root.querySelectorAll('[data-task-done]').forEach(b=>b.addEventListener('click',async()=>{try{await api(`/api/tasks/${encodeURIComponent(b.dataset.taskDone)}`,{method:'PATCH',body:JSON.stringify({status:'Done'})});toast('Task completed.');await showView('diary');}catch(e){toast(e.message,true);}}));}

async function renderMedia(root){
  const data=await api('/api/media');root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">HOSPITAL ASSETS</p><h1>Media library</h1><p>Store approved treatment photographs, festival greetings and hospital posters.</p></div></div><div class="notice warning">On Cloudflare, media uploads need a private R2 bucket bound as MEDIA. On Koyeb, small images are stored in MongoDB. JPG, PNG and WEBP images under 4 MB are supported.</div><section class="panel"><form id="mediaForm" class="form-grid"><div class="field"><label>Image file</label><input id="mediaFile" type="file" accept="image/jpeg,image/png,image/webp" required></div><div class="field"><label>Category</label><select id="mediaCategory"><option>General</option><option>Treatment information</option><option>Festival greeting</option><option>Hospital promotion</option><option>Patient education</option></select></div><div class="field full"><button class="btn btn-primary">Upload to media library</button></div></form></section><section class="panel"><div class="panel-head"><div><h2>Saved media</h2><p>${data.media.length} items</p></div></div><div class="media-grid">${data.media.length?data.media.map(m=>`<article class="media-card"><img src="/api/media/${encodeURIComponent(m.id)}/file" alt="${esc(m.file_name)}" loading="lazy"><strong>${esc(m.file_name)}</strong><small>${esc(m.category)} · ${(m.size_bytes/1024).toFixed(0)} KB</small>${state.user.role==='admin'?`<button type="button" class="btn btn-outline btn-small" data-media-delete="${esc(m.id)}">Delete</button>`:''}</article>`).join(''):emptyState('No images saved','Upload an approved hospital image to start the library.')}</div></section>`;
  $('mediaForm').addEventListener('submit',async e=>{e.preventDefault();const file=$('mediaFile').files[0];if(!file)return;if(file.size>4*1024*1024){toast('Choose an image under 4 MB.',true);return;}const reader=new FileReader();reader.onload=async()=>{try{const base64=String(reader.result).split(',')[1];await api('/api/media',{method:'POST',body:JSON.stringify({fileName:file.name,mimeType:file.type,category:$('mediaCategory').value,base64})});toast('Image uploaded.');await renderMedia(root);}catch(err){toast(err.message,true);}};reader.readAsDataURL(file);});
  root.querySelectorAll('[data-media-delete]').forEach(b=>b.addEventListener('click',async()=>{if(!window.confirm('Delete this media item?'))return;try{await api(`/api/media/${encodeURIComponent(b.dataset.mediaDelete)}`,{method:'DELETE'});toast('Media item deleted.');await renderMedia(root);}catch(err){toast(err.message,true);}}));
}

async function renderCampaigns(root){
  const [campaignData,mediaData]=await Promise.all([api('/api/campaigns'),api('/api/media')]);state.campaignRecipients=[];state.campaignSelected=new Set();
  root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">WHATSAPP BUSINESS WORKSPACE</p><h1>Campaigns</h1><p>Prepare a message for opted-in patients, preview recipients and keep a campaign record.</p></div></div><div class="notice warning">This version does not automatically send WhatsApp broadcasts. It prepares a consent-filtered recipient list for manual sending/export. Actual automated delivery requires WhatsApp Business Platform credentials, approved templates and provider approval. Images selected below must be attached manually in WhatsApp; this app does not send campaign media automatically.</div><section class="panel"><div class="panel-head"><div><h2>Create campaign</h2><p>Recipients without recorded marketing consent are excluded.</p></div></div><form id="campaignForm" class="form-grid"><div class="field"><label>Campaign name</label><input id="campaignTitle" required maxlength="100" placeholder="e.g. Festival greetings"></div><div class="field"><label>Campaign type</label><select id="campaignKind"><option>General</option><option>Treatment information</option><option>Festival greeting</option><option>Birthday greeting</option><option>Hospital update</option></select></div><div class="field"><label>Recipients</label><select id="campaignMode"><option value="all">All opted-in profiles</option><option value="birthdays">Upcoming birthdays (next 7 days)</option><option value="selected">Selected profiles</option></select></div><div class="field"><label>Attach media reference (optional)</label><select id="campaignMedia"><option value="">No media selected</option>${mediaData.media.map(m=>`<option value="${esc(m.id)}">${esc(m.file_name)}</option>`).join('')}</select></div><div class="field full hidden" id="campaignSearchWrap"><label>Find opted-in patients</label><input id="campaignSearch" class="search-input" placeholder="Search by patient name or phone"><div id="campaignSearchResults" class="selection-list"></div><p class="helper">Tick the people to include. Only profiles with marketing consent are eligible.</p></div><div class="field full"><label>Message</label><textarea id="campaignMessage" rows="4" required maxlength="1500" placeholder="Write your WhatsApp message. Use {name} for a patient name."></textarea></div><div class="field full"><button class="btn btn-secondary" id="previewCampaignBtn" type="button">Preview recipients</button></div></form><div id="campaignPreview" class="hidden"></div></section><section class="panel"><div class="panel-head"><div><h2>Campaign history</h2><p>Drafts and manually prepared recipient lists</p></div></div>${campaignData.campaigns.length?campaignData.campaigns.map(c=>`<div class="message-row"><div><strong>${esc(c.title)}</strong><p>${esc(c.kind)} · ${c.recipient_count} recipients · ${esc(c.status)} · ${fmtDate(c.created_at)}</p></div><div class="patient-actions"><a class="btn btn-outline btn-small" href="/api/campaigns/${encodeURIComponent(c.id)}/recipients.csv">Recipient CSV</a>${c.status==='Draft'?`<button type="button" class="btn btn-secondary btn-small" data-campaign-prepare="${esc(c.id)}">Mark prepared</button>`:''}</div></div>`).join(''):emptyState('No campaigns yet','Your saved campaigns will appear here.')}</section>`;
  $('campaignMode').addEventListener('change',()=>{$('campaignSearchWrap').classList.toggle('hidden',$('campaignMode').value!=='selected');});
  root.querySelectorAll('[data-campaign-prepare]').forEach(b=>b.addEventListener('click',async()=>{try{await api(`/api/campaigns/${encodeURIComponent(b.dataset.campaignPrepare)}/prepared`,{method:'PATCH',body:'{}'});toast('Campaign marked ready for manual WhatsApp sending.');await renderCampaigns(root);}catch(e){toast(e.message,true);}}));
  let searchTimer;$('campaignSearch').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(async()=>{const q=$('campaignSearch').value.trim();if(q.length<2){$('campaignSearchResults').innerHTML='';return;}try{const d=await api(`/api/patient-profiles/search?q=${encodeURIComponent(q)}`);$('campaignSearchResults').innerHTML=d.profiles.filter(p=>p.marketingConsent).map(p=>`<label class="selection-item"><input type="checkbox" data-campaign-person="${esc(p.id)}" ${state.campaignSelected.has(p.id)?'checked':''}><span>${esc(p.patientName)} · ${esc(p.phone)}</span></label>`).join('')||'<span class="helper">No opted-in profile found.</span>'; $('campaignSearchResults').querySelectorAll('[data-campaign-person]').forEach(c=>c.addEventListener('change',()=>{if(c.checked)state.campaignSelected.add(c.dataset.campaignPerson);else state.campaignSelected.delete(c.dataset.campaignPerson);}));}catch(e){toast(e.message,true);}},250);});
  $('previewCampaignBtn').addEventListener('click',async()=>{const mode=$('campaignMode').value;try{const result=await api('/api/campaigns/preview',{method:'POST',body:JSON.stringify({title:$('campaignTitle').value,message:$('campaignMessage').value,kind:$('campaignKind').value,targetMode:mode,profileIds:[...state.campaignSelected]})});state.campaignRecipients=result.recipients;$('campaignPreview').classList.remove('hidden');$('campaignPreview').innerHTML=`<div class="notice"><strong>${result.recipientCount} eligible recipients.</strong> Profiles without opt-in and duplicate phone numbers are excluded. This is a preview only; no messages have been sent.</div><p class="helper">${result.recipients.slice(0,8).map(r=>esc(r.patientName)).join(' · ')}${result.recipientCount>8?' · and more':''}</p><button class="btn btn-primary" id="saveCampaignBtn" ${result.recipientCount?'':'disabled'}>Save campaign draft</button>`;$('saveCampaignBtn').addEventListener('click',saveCampaign);}catch(e){toast(e.message,true);}});
  async function saveCampaign(){try{const result=await api('/api/campaigns',{method:'POST',body:JSON.stringify({title:$('campaignTitle').value,message:$('campaignMessage').value,kind:$('campaignKind').value,targetMode:$('campaignMode').value,mediaAssetId:$('campaignMedia').value,recipients:state.campaignRecipients})});toast(`Campaign draft saved with ${result.recipientCount} recipients.`);await renderCampaigns(root);const row=root.querySelector('.message-row');if(row)row.scrollIntoView({behavior:'smooth',block:'center'});}catch(e){toast(e.message,true);}}
}

async function renderReports(root){const d=await api('/api/reports');const max=Math.max(1,...d.monthly.map(x=>x.visits));root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">HOSPITAL OVERVIEW</p><h1>Reports</h1><p>Reception activity by month, branch and enquiry purpose.</p></div></div><div class="stat-grid">${statCard('Unique profiles',d.profiles,'♙','People saved in Patient Connect')}${statCard('Returning profiles',d.returningProfiles,'↻','Profiles with more than one visit')}${statCard('Marketing opt-ins',d.marketingOptIns,'✉','Recorded WhatsApp consent')}</div><section class="panel"><div class="panel-head"><div><h2>Monthly visits</h2><p>Last 12 months with recorded activity</p></div></div>${d.monthly.map(m=>`<div class="bar-row"><span>${esc(m.month)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(2,(m.visits/max)*100)}%"></div></div><strong>${m.visits}</strong></div>`).join('')||emptyState('No report data','Visit activity will appear here.')}</section><div class="two-col"><section class="panel"><h2>Branch-wise visits</h2>${d.branches.map(b=>`<div class="event-row"><strong>${esc(b.branch)}</strong><span>${b.visits} visits</span></div>`).join('')||'No branch data'}</section><section class="panel"><h2>Enquiry purpose</h2>${d.purposes.map(p=>`<div class="event-row"><strong>${esc(p.purpose)}</strong><span>${p.visits}</span></div>`).join('')||'No purpose data'}</section></div>`;}


async function renderSettings(root) {
  const [branchData, staffData] = await Promise.all([api('/api/branches'), api('/api/staff')]);
  state.branches = branchData.branches;
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">ADMINISTRATION</p><h1>Settings</h1><p>Manage branch information and staff access.</p></div></div>
    <div class="notice warning">Use the exact branch address and Google Maps share link. These details can appear in WhatsApp direction messages. Do not enter real patient information in screenshots or public places.</div>
    <section class="panel"><div class="panel-head"><div><h2>Hospital branches</h2><p>These names appear in the patient registration form.</p></div></div><form id="branchesForm" class="form-grid">${state.branches.map((b,i)=>`<div class="field full"><label>Branch ${i+1} name</label><input name="name" data-branch-index="${i}" value="${esc(b.name)}" required maxlength="70"></div><div class="field"><label>Full address</label><input name="address" data-branch-index="${i}" value="${esc(b.address)}" maxlength="180" placeholder="Street, area, city, PIN"></div><div class="field"><label>Google Maps link</label><input name="mapLink" data-branch-index="${i}" value="${esc(b.mapLink)}" maxlength="300" placeholder="https://maps.app.goo.gl/…"></div><div class="field"><label>Reception phone</label><input name="phone" data-branch-index="${i}" value="${esc(b.phone)}" maxlength="20" placeholder="Phone number"></div><div class="field full"><div class="divider"></div></div>`).join('')}<div class="field full"><button type="submit" class="btn btn-primary">Save branch details</button></div></form></section>
    <section class="panel"><div class="panel-head"><div><h2>Staff accounts</h2><p>Create separate logins for your aunty and sister. Never share one login.</p></div></div><form id="staffForm" class="form-grid"><div class="field"><label for="staffName">Staff member name</label><input id="staffName" required maxlength="60" placeholder="e.g. Reception Staff"></div><div class="field"><label for="staffUsername">Username</label><input id="staffUsername" required maxlength="40" placeholder="e.g. reception1"></div><div class="field full"><label for="staffPassword">Temporary password (12+ characters)</label><input id="staffPassword" type="password" required minlength="12" autocomplete="new-password"></div><div class="field full"><button type="submit" class="btn btn-primary">＋ Create staff login</button></div></form><div class="divider"></div><div id="staffList">${staffData.users.map(u => `<div class="staff-row"><div><strong>${esc(u.displayName)} ${u.role==='admin'?'(Admin)':''}</strong><small>@${esc(u.username)} · ${u.active?'Active':'Disabled'}</small></div>${u.role==='staff'?`<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-outline btn-small" data-reset-staff="${esc(u._id)}">Reset password</button><button class="btn ${u.active?'btn-outline':'btn-secondary'} btn-small" data-toggle-staff="${esc(u._id)}" data-active="${u.active}">${u.active?'Disable':'Enable'}</button></div>`:''}</div>`).join('')}</div></section>
    <section class="panel"><div class="panel-head"><div><h2>Data export</h2><p>Download a CSV copy of the patient register for your own backup.</p></div></div><a class="btn btn-outline" href="/api/export.csv">⬇ Download patient CSV</a></section>
    <section class="panel"><div class="panel-head"><div><h2>Automatic database backups</h2><p>Private daily snapshots, with a 45-day retention policy.</p></div><button class="btn btn-secondary btn-small" id="runBackupBtn">Create backup now</button></div><div class="notice warning">Cloudflare needs a private R2 bucket bound as BACKUPS. Koyeb needs the S3/R2 backup environment variables from the README. Without the matching storage setup, no automatic cloud backup is stored.</div><div id="backupList" class="helper">Loading backup list…</div></section>
    <section class="panel"><div class="panel-head"><div><h2>Activity history</h2><p>Recent administrative actions, not clinical records.</p></div></div><div id="auditList" class="event-list">Loading activity…</div></section>`;
  $('branchesForm').addEventListener('submit', saveBranches);
  $('staffForm').addEventListener('submit', createStaff);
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
  async function loadBackups(){try{const b=await api('/api/backups');$('backupList').innerHTML=b.backups.length?b.backups.map(x=>`<div class="event-row"><span>${esc(x.key)}</span><a class="btn btn-outline btn-small" href="/api/backups/download?key=${encodeURIComponent(x.key)}">Download</a></div>`).join(''):'No backups found yet.';}catch(e){$('backupList').textContent=e.message;}}
  async function loadAudit(){try{const a=await api('/api/audit');$('auditList').innerHTML=a.logs.length?a.logs.slice(0,20).map(x=>`<div class="event-row"><div><strong>${esc(x.action)}</strong><small>${esc(x.user_name)} · ${esc(x.details)}</small></div><span>${fmtDate(x.created_at)}</span></div>`).join(''):'No activity recorded yet.';}catch(e){$('auditList').textContent=e.message;}}
  $('runBackupBtn').addEventListener('click',async()=>{const b=$('runBackupBtn');setBusy(b,true,'Creating…');try{const out=await api('/api/backups/run',{method:'POST',body:'{}'});toast(`Backup created: ${out.key}`);await loadBackups();}catch(e){toast(e.message,true);}finally{setBusy(b,false);}});
  await Promise.all([loadBackups(),loadAudit()]);
}
async function saveBranches(event) {
  event.preventDefault();
  const inputs = [...$('branchesForm').querySelectorAll('[data-branch-index]')];
  const branches = state.branches.map((b,i) => {
    const get = name => inputs.find(el => Number(el.dataset.branchIndex)===i && el.name===name)?.value || '';
    return { name:get('name'), address:get('address'), mapLink:get('mapLink'), phone:get('phone') };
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
