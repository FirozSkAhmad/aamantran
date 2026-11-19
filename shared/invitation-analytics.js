// Non-blocking, first-party invitation analytics. Metadata/image fetches never
// execute this script. Only the application's owner can read the stored reports.
const tag = document.querySelector('script[data-invitation-analytics]');
const name = tag?.dataset.invitationAnalytics;
const ua = navigator.userAgent || '';
const bot = /bot\b|crawler|spider|preview|headlesschrome|^whatsapp\/|^facebookexternalhit|^facebot/i.test(ua);
if (name && !navigator.webdriver && !bot && navigator.doNotTrack !== '1' && navigator.globalPrivacyControl !== true) {
  const uuid = () => {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join('');
  };
  let session;
  try { session = sessionStorage.getItem('lf:visit:' + name); if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(session || '')) session = uuid(); sessionStorage.setItem('lf:visit:' + name, session); } catch { session = uuid(); }
  const source = (new URL(location.href).searchParams.get('utm_source') || '').slice(0, 80);
  let referrer = '';
  try { referrer = new URL(document.referrer).origin; } catch {}
  const send = (event) => {
    try {
      const url = '/api/site?event=1&name=' + encodeURIComponent(name);
      const body = JSON.stringify({ id: uuid(), session, event, referrer, source, touch: navigator.maxTouchPoints > 1 });
      const accepted = navigator.sendBeacon?.(url, new Blob([body], { type: 'application/json' }));
      if (!accepted) fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true, credentials: 'same-origin' }).catch(() => {});
    } catch {} // Analytics must never interrupt a guest's invitation.
  };
  let viewed = false;
  const view = () => { if (!viewed && document.visibilityState === 'visible') { viewed = true; send('view'); } };
  view(); document.addEventListener('visibilitychange', view);
  document.addEventListener('click', (event) => {
    if (!event.isTrusted) return;
    const target = event.target.closest?.('#open, #dir, #cal, [data-analytics-event]');
    if (!target) return;
    const type = target.dataset.analyticsEvent || ({ open: 'open', dir: 'directions', cal: 'calendar' })[target.id];
    if (['open', 'directions', 'calendar'].includes(type)) send(type);
  }, true);
}
