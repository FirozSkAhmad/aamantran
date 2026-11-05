// GET /api/origin: the address a phone should open for QR codes. The dev server answers
// with this PC's Wi-Fi address; the hosted site is reachable from anywhere, so it says
// "none" and pages use their own address (site/qr.js). Answering, rather than a 404,
// keeps the error out of every visitor's console.
export function GET() {
  return Response.json({ lan: null }, { headers: { 'Cache-Control': 'public, max-age=3600' } });
}
