// Sign-in with Google. The Google account that pays for an invitation is the account
// that can change it later, so the studio asks for it before checkout.
import { el } from './dom.js';

let configured;
// who is signed in, and how sign-in is offered on this server
export const config = () => (configured ||= fetch('/api/auth').then((r) => r.json()).catch(() => ({})));

const post = (url, body = {}) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export async function currentUser() {
  try {
    return (await fetch('/api/auth', { cache: 'no-store' }).then((r) => r.json())).user;
  } catch {
    return null;
  }
}

export async function signOut() {
  await fetch('/api/auth', { method: 'DELETE' });
}

function loadGoogle() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const s = el('script', { src: 'https://accounts.google.com/gsi/client', async: true });
    s.onload = resolve;
    s.onerror = () => reject(new Error('Google sign-in could not load. Check your internet and try again.'));
    document.head.append(s);
  });
}

// Draws the sign-in control into `box`; calls onUser(user) once they are signed in.
export async function signInInto(box, onUser) {
  const cfg = await config();
  const say = (text) => box.replaceChildren(el('p', { class: 'err', text }));
  box.replaceChildren();
  if (cfg.googleClientId) {
    try {
      await loadGoogle();
    } catch (e) {
      return say(e.message);
    }
    google.accounts.id.initialize({
      client_id: cfg.googleClientId,
      callback: async ({ credential }) => {
        const res = await post('/api/auth', { credential });
        const out = await res.json();
        if (!res.ok) return say(out.error);
        onUser(out.user);
      },
    });
    const holder = el('div', { class: 'g-btn' });
    box.append(holder);
    google.accounts.id.renderButton(holder, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', logo_alignment: 'left', width: 280 });
  }
  if (cfg.devLogin) {
    // local testing only: the server accepts any email while DEV_LOGIN=1
    const email = el('input', { class: 'input', type: 'email', placeholder: 'test@example.com', 'aria-label': 'Test email' });
    const go = el('button', { class: 'btn btn-sm', type: 'button', text: 'Dev sign-in' });
    go.onclick = async () => {
      const res = await post('/api/auth/dev', { email: email.value });
      const out = await res.json();
      if (!res.ok) return say(out.error);
      onUser(out.user);
    };
    box.append(el('div', { class: 'dev-login' }, email, go));
  }
  if (!cfg.googleClientId && !cfg.devLogin) say('Google sign-in isn’t set up on this server yet.');
}
