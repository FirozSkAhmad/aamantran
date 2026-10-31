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

// Drawn in the house style: round dots for the data and softened squares for the
// three corner eyes, in ink on paper white so every phone camera still reads it.
export function drawQR(box, text, ink = '#141210') {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const eyes = [[0, 0], [n - 7, 0], [0, n - 7]];
  const inEye = (r, c) => eyes.some(([er, ec]) => r >= er && r < er + 7 && c >= ec && c < ec + 7);
  const R = 0.43;
  let dots = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.isDark(r, c) || inEye(r, c)) continue;
      dots += `M${c + 0.5 - R} ${r + 0.5}a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0 ${-2 * R} 0z`;
    }
  }
  const eye = ([er, ec]) =>
    `<rect x="${ec + 0.5}" y="${er + 0.5}" width="6" height="6" rx="1.7" fill="none" stroke="${ink}" stroke-width="1"/>` +
    `<rect x="${ec + 2}" y="${er + 2}" width="3" height="3" rx="0.9" fill="${ink}"/>`;
  box.classList.remove('empty');
  box.innerHTML = `<svg viewBox="0 0 ${n} ${n}" aria-hidden="true"><path d="${dots}" fill="${ink}"/>${eyes.map(eye).join('')}</svg>`;
}
