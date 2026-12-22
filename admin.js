const cfg = window.DRELVO_AUTH || {};
if (typeof supabase === 'undefined' || !cfg.url) {
  document.getElementById('msg').textContent =
    'Admin could not load its sign-in library. Check your connection and reload.';
  throw new Error('supabase library unavailable');
}
const sb = supabase.createClient(cfg.url, cfg.anonKey);
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function msg(t, ok){ $('msg').textContent = t; $('msg').className = ok ? 'ok' : 'err'; }
const validEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
// One in-flight action per button: a double-click (or Enter held
// down) must not grant/record/publish twice.
const busyButtons = new Set();
async function once(id, fn){
  if (busyButtons.has(id)) return;
  busyButtons.add(id);
  const b = $(id); if (b) b.disabled = true;
  try { await fn(); }
  finally { busyButtons.delete(id); if (b) b.disabled = false; }
}
const onSubmit = (formId, fn) => $(formId).addEventListener('submit', e => {
  e.preventDefault(); fn();
});
async function rpc(name, args){
  const {data, error} = await sb.rpc(name, args || {});
  if (error) throw new Error(error.message);
  return data;
}
function table(id, heads, rows){
  $(id).innerHTML = '<tr>' + heads.map(h=>'<th>'+esc(h)+'</th>').join('') +
    '</tr>' + (rows.length ? rows.join('') :
    '<tr><td colspan="'+heads.length+'" class="note">No records yet.</td></tr>');
}
async function loadAll(){
  try{
    const o = await rpc('admin_overview');
    const cards = [
      ['Accounts', o.auth_users], ['Entitlements', o.entitlements],
      ['Active entitlements', o.entitlements_active],
      ['Cloud licences seen', o.cloud_licences],
      ['Cloud turns today', o.cloud_turns_today],
      ['Cloud turns month', o.cloud_turns_month],
      ['Revenue recorded USD', o.revenue_total_usd],
      ['Revenue records', o.revenue_records],
      ['Support open', o.support_open],
      ['Active announcements', o.announcements_active]];
    $('overview').innerHTML = cards.map(c =>
      '<div class="card"><div class="num">'+esc(c[1])+
      '</div><div class="lbl">'+esc(c[0])+'</div></div>').join('') +
      (o.cloud_by_tier||[]).map(t =>
      '<div class="card"><div class="num">'+esc(t.today)+
      '</div><div class="lbl">Turns today · '+esc(t.tier)+' · '+
      esc(t.licences)+' licences · '+esc(t.month_turns)+' this month</div></div>').join('');
    await loadUsers('');
    const lic = await rpc('admin_licences');
    table('licences', ['ID','User','Kind','Pack','Expires',''],
      lic.map(l=>'<tr><td>'+l.id+'</td><td>'+esc(l.user_email)+'</td><td>'+
        esc(l.kind)+'</td><td>'+esc(l.pack)+'</td><td>'+
        esc(l.expires_at||'—')+'</td><td><button class="ghost" '+
        'data-action="revoke" data-id="'+l.id+'">Revoke…</button></td></tr>'));
    const rev = await rpc('admin_revenue');
    table('revenue', ['Date','Source','Plan','USD','Reference','Note'],
      rev.map(r=>'<tr><td>'+esc((r.created_at||'').slice(0,10))+'</td><td>'+
        esc(r.source)+'</td><td>'+esc(r.plan)+'</td><td>'+esc(r.amount_usd)+
        '</td><td>'+esc(r.reference)+'</td><td>'+esc(r.note)+'</td></tr>'));
    const fl = await rpc('admin_flags');
    table('flags', ['Key','Enabled','Description','Updated by',''],
      fl.map(f=>'<tr><td>'+esc(f.key)+'</td><td>'+(f.enabled?'ON':'off')+
        '</td><td>'+esc(f.description)+'</td><td>'+esc(f.updated_by||'—')+
        '</td><td><button class="ghost" data-action="flag" data-key="'+esc(f.key)+'" data-on="'+(!f.enabled)+'">Turn '+(f.enabled?'off':'on')+'…</button></td></tr>'));
    const an = await rpc('admin_announcements');
    table('ann', ['Title','Body','Active','Created',''],
      an.map(a=>'<tr><td>'+esc(a.title)+'</td><td>'+esc(a.body)+'</td><td>'+
        (a.active?'yes':'no')+'</td><td>'+esc((a.created_at||'').slice(0,10))+
        '</td><td><button class="ghost" data-action="ann" data-id="'+a.id+'" data-on="'+(!a.active)+'">'+(a.active?'Deactivate':'Activate')+'…</button></td></tr>'));
    const sup = await rpc('admin_support');
    table('support', ['Source','Email','Subject','Status','Created',''],
      sup.map(t=>'<tr><td>'+esc(t.source)+'</td><td>'+esc(t.email)+
        '</td><td>'+esc(t.subject)+'</td><td>'+esc(t.status)+'</td><td>'+
        esc((t.created_at||'').slice(0,10))+'</td><td>'+
        ['waiting','resolved','closed'].map(s=>'<button type="button" class="ghost" '+
          'data-action="support" data-id="'+t.id+'" data-status="'+s+'">'+s+'</button>').join('')+
        '</td></tr>'));
    const au = await rpc('admin_audit', {p_limit: 100});
    table('audit', ['When','Actor','Action','Detail'],
      au.map(l=>'<tr><td>'+esc((l.created_at||'').replace('T',' ').slice(0,19))+
        '</td><td>'+esc(l.actor_email)+'</td><td>'+esc(l.action)+
        '</td><td>'+esc(JSON.stringify(l.detail))+'</td></tr>'));
    msg('Loaded real data.', true);
  }catch(e){ msg('Access denied or load failed: ' + e.message, false); }
}
async function loadUsers(q){
  const us = await rpc('admin_users', {p_search: q});
  table('users', ['Email','Created','Last sign-in','Entitlements'],
    us.map(u=>'<tr><td>'+esc(u.email)+'</td><td>'+
      esc((u.created_at||'').slice(0,10))+'</td><td>'+
      esc((u.last_sign_in_at||'—').slice(0,10))+'</td><td>'+
      esc(u.entitlements)+'</td></tr>'));
}
const revokeLic = async id => {
  if(!confirm('Revoke entitlement '+id+'? This expires it now and is logged.')) return;
  try{ await rpc('admin_revoke_entitlement',{p_id:id}); loadAll(); }
  catch(e){ msg(e.message,false); } };
const toggleFlag = async (key,on) => {
  if(!confirm('Turn flag "'+key+'" '+(on?'ON':'OFF')+'? Logged.')) return;
  try{ await rpc('admin_set_flag',{p_key:key,p_enabled:on}); loadAll(); }
  catch(e){ msg(e.message,false); } };
const toggleAnn = async (id,on) => {
  if(!confirm((on?'Activate':'Deactivate')+' announcement '+id+'? Logged.')) return;
  try{ await rpc('admin_set_announcement_active',{p_id:id,p_active:on}); loadAll(); }
  catch(e){ msg(e.message,false); } };
const supStatus = async (id,s) => {
  try{ await rpc('admin_set_support_status',{p_id:id,p_status:s}); loadAll(); }
  catch(e){ msg(e.message,false); } };
onSubmit('grant-form', () => once('grant', async () => {
  const email=$('g_email').value.trim(), kind=$('g_kind').value.trim(),
        pack=$('g_pack').value.trim(), exp=$('g_exp').value;
  if(!validEmail(email) || !kind || !pack){ msg('Grant needs a valid email, kind and pack.',false); return; }
  if(!confirm('Grant '+kind+'/'+pack+' to '+email+'? Logged.')) return;
  try{ await rpc('admin_grant_entitlement',{p_email:email,p_kind:kind,
    p_pack:pack,p_expires_at:exp?new Date(exp).toISOString():null});
    $('g_email').value=''; $('g_pack').value=''; $('g_exp').value='';
    msg('Granted.',true); await loadAll(); }catch(e){ msg(e.message,false); } }));
onSubmit('revenue-form', () => once('addrev', async () => {
  const amt=parseFloat($('r_amount').value);
  const plan=$('r_plan').value.trim(), ref=$('r_ref').value.trim();
  if(!isFinite(amt) || amt<=0 || !plan || !ref){
    msg('Revenue needs plan, an amount above 0, and the payment reference.',false); return; }
  if(!confirm('Record revenue $'+amt+' ('+$('r_source').value+', ref '+ref+')? Logged.')) return;
  try{ await rpc('admin_add_revenue',{p_source:$('r_source').value,
    p_plan:plan,p_amount:amt,p_reference:ref,
    p_note:$('r_note').value.trim()});
    $('r_plan').value=''; $('r_amount').value=''; $('r_ref').value=''; $('r_note').value='';
    msg('Revenue recorded.',true); await loadAll(); }catch(e){ msg(e.message,false); } }));
onSubmit('ann-form', () => once('pubann', async () => {
  const title=$('a_title').value.trim(), body=$('a_body').value.trim();
  if(!title || !body){
    msg('Announcement needs a title and body.',false); return; }
  if(!confirm('Publish announcement to apps? Logged.')) return;
  try{ await rpc('admin_publish_announcement',{p_title:title,p_body:body});
    $('a_title').value=''; $('a_body').value='';
    msg('Announcement published.',true); await loadAll(); }catch(e){ msg(e.message,false); } }));
onSubmit('support-form', () => once('addsup', async () => {
  const email=$('s_email').value.trim();
  const subject=$('s_subject').value.trim(), body=$('s_body').value.trim();
  if(!subject && !body){
    msg('Support entry needs a subject or details.',false); return; }
  if(email && !validEmail(email)){
    msg('Support email does not look valid — fix it or leave it blank.',false); return; }
  try{ await rpc('admin_add_support',{p_source:$('s_source').value,
    p_email:email,p_subject:subject,p_body:body});
    $('s_email').value=''; $('s_subject').value=''; $('s_body').value='';
    msg('Support entry added.',true); await loadAll(); }catch(e){ msg(e.message,false); } }));
onSubmit('usearch-form', () => once('usearchbtn', async () => {
  try{ await loadUsers($('usearch').value.trim()); }
  catch(e){ msg(e.message,false); } }));
$('refresh').onclick = () => once('refresh', loadAll);
$('google').onclick = () => sb.auth.signInWithOAuth({provider:'google',
  options:{redirectTo: location.href}});
onSubmit('auth-form', () => once('signin', async () => {
  const email = $('email').value.trim();
  if(!validEmail(email) || !$('password').value){
    $('authmsg').textContent = 'Enter a valid email and your password.'; return; }
  $('authmsg').textContent = 'Signing in…';
  const {error} = await sb.auth.signInWithPassword(
    {email, password:$('password').value});
  if(error) $('authmsg').textContent = error.message;
  else $('password').value = ''; }));
$('signout').onclick = () => sb.auth.signOut();
sb.auth.onAuthStateChange((_e, session) => {
  $('auth').style.display = session ? 'none' : 'block';
  $('app').style.display = session ? 'block' : 'none';
  if(session){ $('who').textContent = session.user.email; loadAll(); }
});
// Delegated clicks for dynamically rendered row buttons (no inline
// onclick attributes, so CSP script-src needs no 'unsafe-inline').
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-action]');
  if (!b || b.disabled) return;
  b.disabled = true;
  const d = b.dataset;
  const run = d.action === 'revoke' ? revokeLic(Number(d.id))
    : d.action === 'flag' ? toggleFlag(d.key, d.on === 'true')
    : d.action === 'ann' ? toggleAnn(Number(d.id), d.on === 'true')
    : d.action === 'support' ? supStatus(Number(d.id), d.status)
    : null;
  // loadAll() re-renders rows on success; re-enable this node in
  // case the confirm() was cancelled or the action failed.
  Promise.resolve(run).finally(() => { b.disabled = false; });
});
