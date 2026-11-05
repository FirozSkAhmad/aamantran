// Where a template gets its invitation details from:
// - inside the studio (an iframe opened with ?studio=1) the studio sends them by
//   message, and keeps sending fresh ones while the customer types;
// - a draft preview (?draft=id, the link behind the studio's QR code) fetches them
//   from the drafts API;
// - a published link on the hosted site (api/site.js) has them inlined in the page
//   as <script id="invite-data">, so the phone makes no second request;
// - otherwise invite.json next to the page. On a customer's own link the dev
//   server answers that request with their invitation.
const params = new URLSearchParams(location.search);

export const inStudio = params.get('studio') === '1' && window.parent !== window;

const fromStudio = (e) => e.source === window.parent && e.origin === location.origin && typeof e.data?.type === 'string';

export function tellStudio(msg) {
  if (inStudio) window.parent.postMessage(msg, location.origin);
}

function askStudio() {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The studio did not send the invitation details')), 10000);
    const onMessage = (e) => {
      if (!fromStudio(e) || e.data.type !== 'invite:data') return;
      clearTimeout(timer);
      removeEventListener('message', onMessage);
      resolve(e.data.data);
    };
    addEventListener('message', onMessage);
    tellStudio({ type: 'invite:hello' });
  });
}

export async function loadInvite() {
  if (inStudio) return askStudio();
  // a published link arrives with its details already inside the page
  const inline = document.getElementById('invite-data');
  if (inline) return JSON.parse(inline.textContent);
  const draft = params.get('draft');
  const file = params.get('data'); // ?data=other.json previews another file from the same folder
  const url = draft && /^[\w-]{4,32}$/.test(draft) ? `/api/drafts/${draft}` : file && /^[\w-]+\.json$/.test(file) ? file : 'invite.json';
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  return res.json();
}

// Messages the studio sends after the first load: new details, or where to look.
export function listenToStudio(handler) {
  if (!inStudio) return;
  addEventListener('message', (e) => {
    if (fromStudio(e)) handler(e.data);
  });
}
