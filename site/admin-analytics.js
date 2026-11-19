// Owner-only reports. The server verifies the owner session on every data request.
const $ = (id) => document.getElementById(id);
const number = (value) => Number(value || 0).toLocaleString('en-IN');
let page = 0, sequence = 0, csrf = '';
const status = (text = '', error = false) => { $('status').textContent = text; $('status').classList.toggle('error', error); };
const node = (tag, text, className) => { const el = document.createElement(tag); if (text !== undefined) el.textContent = text; if (className) el.className = className; return el; };

async function api(action, body) {
  if (body) body = { ...body, csrf };
  const query = new URLSearchParams({ admin: action });
  if (action === 'report') { query.set('days', $('period').value); query.set('name', $('invitation').value); query.set('page', page); }
  const response = await fetch('/api/site?' + query, { method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(data.error || 'The request could not be completed.'); error.status = response.status; throw error; }
  return data;
}

function hideReport() {
  $('dashboard').hidden = true;
  $('owner-email').textContent = '';
  $('logout').hidden = true;
  for (const id of ['timeline', 'devices', 'systems', 'browsers', 'countries', 'sources', 'links', 'visit-rows']) $(id).replaceChildren();
  for (const id of ['views', 'sessions', 'opens', 'directions', 'calendar']) $(id).textContent = '—';
}

async function signIn(body) {
  status('Signing in…');
  try { await api('login', body); $('owner-key').value = ''; await boot(); }
  catch (error) { $('owner-key').value = ''; status(error.message, true); }
}

async function googleButton(clientId) {
  $('google-signin').replaceChildren();
  if (!clientId) return;
  try {
    if (!window.google?.accounts?.id) await new Promise((resolve, reject) => {
      const script = document.createElement('script'); script.src = 'https://accounts.google.com/gsi/client'; script.async = true; script.onload = resolve; script.onerror = reject; document.head.append(script);
    });
    window.google.accounts.id.initialize({ client_id: clientId, nonce: csrf, auto_select: false, callback: ({ credential }) => signIn({ credential }) });
    window.google.accounts.id.renderButton($('google-signin'), { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 280 });
  } catch { status('Google sign-in could not load. You can use your owner access key below.', true); }
}

async function boot() {
  try {
    const config = await api('status');
    csrf = config.csrf || '';
    if (!config.owner) {
      hideReport(); $('login').hidden = false;
      $('key-login').hidden = !config.keyAvailable;
      $('key-login').open = !config.googleClientId;
      status(config.configured ? '' : 'Owner sign-in is not configured yet.');
      await googleButton(config.googleClientId);
      return;
    }
    $('login').hidden = true; $('dashboard').hidden = false; $('logout').hidden = false;
    $('owner-email').textContent = config.owner.email;
    $('tracking-state').textContent = config.enabled ? 'TRACKING ACTIVE · OWNER ONLY' : 'TRACKING PAUSED';
    await load();
  } catch (error) { hideReport(); status(error.message || 'The owner dashboard could not load.', true); }
}

function breakdown(id, rows, total) {
  const container = $(id); container.replaceChildren();
  if (!rows.length) return container.append(node('p', 'No views in this period.', 'empty'));
  for (const row of rows) {
    let label = row.label;
    if (id === 'countries' && /^[A-Z]{2}$/.test(label)) try { label = new Intl.DisplayNames(['en'], { type: 'region' }).of(label); } catch {}
    const name = node('span', label); name.title = label;
    const line = node('div', undefined, 'breakdown-label'); line.append(name, node('span', number(row.count)));
    const track = node('div', undefined, 'track'), fill = node('div', undefined, 'fill'); fill.style.width = Math.max(1, Math.min(100, Number(row.count) / Math.max(total, 1) * 100)) + '%'; track.append(fill);
    const group = node('div', undefined, 'breakdown'); group.append(line, track); container.append(group);
  }
}

function timeline(report) {
  const dateKey = (date) => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date).map((part) => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  };
  const counts = new Map(report.daily.map((d) => [d.day, Number(d.count)]));
  const max = Math.max(1, ...counts.values());
  $('timeline').replaceChildren();
  for (let i = report.days - 1; i >= 0; i--) {
    const key = dateKey(new Date(new Date(report.generatedAt).getTime() - i * 864e5)), count = counts.get(key) || 0;
    const day = node('div', undefined, 'chart-day'); day.title = `${key}: ${number(count)} views`;
    const bar = node('div', undefined, 'chart-bar'); bar.style.height = Math.max(3, count / max * 118) + 'px';
    const label = report.days > 7 && i % 5 && i !== 0 ? '' : key.slice(8) + '/' + key.slice(5, 7);
    day.append(node('span', count ? number(count) : '', 'count'), bar, node('small', label)); $('timeline').append(day);
  }
}

function visits(report) {
  $('visit-rows').replaceChildren();
  if (!report.visits.length) { const row = node('tr'), cell = node('td', 'No browser visits recorded in this period. Tracking starts when enabled.', 'empty'); cell.colSpan = 8; row.append(cell); $('visit-rows').append(row); }
  for (const visit of report.visits) {
    const row = node('tr');
    const time = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(visit.created_at));
    const location = [visit.city, visit.country].filter(Boolean).join(', ') || 'Unknown';
    const values = [time, visit.site_name, visit.device, visit.os, visit.browser, location, visit.ip || 'Unavailable', visit.source || visit.referrer || 'Direct / unknown'];
    values.forEach((value, index) => {
      const cell = node('td', value, index === 6 ? 'ip' : undefined); cell.title = String(value);
      if (index === 1) { const link = node('a', value); link.href = '/' + encodeURIComponent(visit.site_name); link.target = '_blank'; link.rel = 'noopener'; cell.replaceChildren(link); }
      row.append(cell);
    });
    $('visit-rows').append(row);
  }
  $('page-label').textContent = `${number(report.summary.views)} views · page ${page + 1}`;
  $('previous').disabled = page === 0; $('next').disabled = (page + 1) * 50 >= Number(report.summary.views);
}

async function load() {
  const ticket = ++sequence; status('Loading analytics…'); $('refresh').disabled = true;
  try {
    const report = await api('report'); if (ticket !== sequence) return;
    for (const id of ['views', 'sessions', 'opens', 'directions', 'calendar']) $(id).textContent = number(report.summary[id]);
    const selection = $('invitation').value;
    $('invitation').replaceChildren(new Option('All invitations', ''), ...report.choices.map((item) => new Option(item.name, item.name)));
    $('invitation').value = selection;
    timeline(report);
    for (const id of ['devices', 'systems', 'browsers', 'countries', 'sources', 'links']) breakdown(id, report[id], Number(report.summary.views));
    visits(report);
    $('export').href = '/api/site?' + new URLSearchParams({ admin: 'export', days: $('period').value, name: selection });
    $('updated').textContent = 'Updated ' + new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(new Date(report.generatedAt)) + ' IST';
    status();
  } catch (error) {
    if (error.status === 401) { hideReport(); $('login').hidden = false; status('Your owner session ended. Please sign in again.'); }
    else status(error.message, true);
  } finally { if (ticket === sequence) $('refresh').disabled = false; }
}

$('login-form').addEventListener('submit', (event) => { event.preventDefault(); const key = $('owner-key').value; $('owner-key').value = ''; signIn({ key }); });
$('logout').addEventListener('click', async () => { try { await api('logout', {}); } finally { hideReport(); location.reload(); } });
$('refresh').addEventListener('click', load);
for (const id of ['invitation', 'period']) $(id).addEventListener('change', () => { page = 0; load(); });
$('previous').addEventListener('click', () => { if (page > 0) { page--; load(); } });
$('next').addEventListener('click', () => { page++; load(); });
window.addEventListener('pageshow', (event) => { if (event.persisted) { hideReport(); boot(); } });
boot();
