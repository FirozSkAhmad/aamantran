// QR codes that open a page on the visitor's own phone, shared by the landing page
// and the studio.
import qrcode from 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm';

// Phones and tablets are already in the visitor's hand; only computers need a code.
export const onPhone = () => matchMedia('(pointer: coarse)').matches && !matchMedia('(hover: hover)').matches;

// The address a phone can open. On this computer during development that's the
// network address the dev server reports (it must run with --lan); on the real
// site it's simply the site's own address.
let origin = null;
export async function phoneOrigin() {
  if (origin) return origin;
  try {
    const res = await fetch('/api/origin');
    origin = (res.ok && (await res.json()).lan) || location.origin;
  } catch {
    origin = location.origin;
  }
  return origin;
}

export function drawQR(box, text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  box.classList.remove('empty');
  box.innerHTML = `<svg viewBox="-1 -1 ${n + 2} ${n + 2}" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}" fill="#141210"/></svg>`;
}
