// Your invitations: sign in with the Google account used at checkout, then open or change what you bought.
import { $, el, loadCatalog } from './dom.js';
import { currentUser, signInInto, signOut } from './auth.js';

const fmtDate = (d) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(d);

async function show() {
  const body = $('#acct-body');
  const who = $('#bar-who');
  const user = await currentUser();
  if (!user) {
    who.replaceChildren();
    const box = el('div', { class: 'auth-box' });
    body.replaceChildren(el('p', { class: 'acct-note', text: 'Sign in with the Google account you used when you bought your invitation.' }), box);
    return signInInto(box, show);
  }
  const out = el('button', { class: 'link', type: 'button', text: 'Sign out' });
  out.onclick = async () => {
    await signOut();
    show();
  };
  who.replaceChildren(user.email, ' ', out);
  const [cat, res] = await Promise.all([loadCatalog(), fetch('/api/my')]);
  if (res.status === 401) return show();
  const { invitations } = await res.json();
  if (!invitations.length) {
    body.replaceChildren(el('p', { class: 'acct-note', text: 'No invitations on this account yet.' }), el('a', { class: 'btn btn-go', href: '/studio/', text: 'Make an invitation' }));
    return;
  }
  const design = (id) => cat.templates.find((t) => t.id === id)?.name || id;
  body.replaceChildren(
    ...invitations.map((i) => {
      const ended = new Date(i.expiresAt) < new Date();
      return el(
        'article',
        { class: 'inv' },
        el('div', { class: 'inv-main' }, el('h2', { class: 'serif', text: i.couple || i.name }), el('p', { class: 'inv-link', text: `${i.name}.${cat.brand.domain}` }), el('p', { class: 'inv-meta', text: `${design(i.template)} · ${ended ? 'Ended' : 'Live until'} ${fmtDate(new Date(i.expiresAt))}` })),
        el('div', { class: 'inv-acts' }, ended ? null : el('a', { class: 'btn btn-go btn-sm', href: `/studio/?edit=${encodeURIComponent(i.name)}`, text: 'Change details' }), ended ? null : el('a', { class: 'link', href: i.path, target: '_blank', rel: 'noopener', text: 'Open it' })),
      );
    }),
  );
}

show().catch(() => $('#acct-body').replaceChildren(el('p', { class: 'err', text: 'This page couldn’t load. Check your internet and reload.' })));
