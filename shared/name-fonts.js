// The hands a couple's names can be written in, on the engagement card and its welcome.
// The couple picks one in the studio (`nameFont` in their details), looking at their own
// names in each: a script that flatters one name can make another hard to read (the S of
// Shahid read as an L in three of these), so it is theirs to judge (owner's idea).
//
// `scale` sets each at about the same height as the rest of the card: the slender hands
// (Italianno, Corinthia) looked faint at the size of the fuller ones. Great Vibes comes
// first and is the default (owner's decision); Italianno is the owner's pick for the
// first couple, chosen in the studio like any other.
export const NAME_FONTS = [
  { id: 'great-vibes', family: 'Great Vibes', scale: 1 },
  { id: 'italianno', family: 'Italianno', scale: 1.3 },
  { id: 'alex-brush', family: 'Alex Brush', scale: 1 },
  { id: 'allura', family: 'Allura', scale: 1.05 },
  { id: 'parisienne', family: 'Parisienne', scale: 0.95 },
  { id: 'pinyon-script', family: 'Pinyon Script', scale: 0.92 },
  { id: 'imperial-script', family: 'Imperial Script', scale: 1 },
  { id: 'corinthia', family: 'Corinthia', scale: 1.3 },
  { id: 'monsieur-la-doulaise', family: 'Monsieur La Doulaise', scale: 1 },
];

export const nameFont = (id) => NAME_FONTS.find((f) => f.id === id) || NAME_FONTS[0];

const cssUrl = (families) =>
  `https://fonts.googleapis.com/css2?${families.map((f) => `family=${f.replace(/ /g, '+')}`).join('&')}&display=swap`;

// Fetches a hand once, and says when it can be drawn. A guest's phone fetches only the
// couple's own; a slow network gets 3 seconds before the card goes on in whatever it has.
const loading = new Map();
export function loadNameFont(id) {
  const f = nameFont(id);
  if (!loading.has(f.id)) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = cssUrl([f.family]);
    loading.set(f.id, new Promise((done) => {
      link.onload = () => document.fonts.load(`60px "${f.family}"`).then(done, done);
      link.onerror = done;
    }));
    document.head.append(link);
  }
  return Promise.race([loading.get(f.id), new Promise((r) => setTimeout(r, 3000))]);
}

// Writes the names in a hand: the page's styles read --script and --script-scale.
export async function useNameFont(id) {
  const f = nameFont(id);
  await loadNameFont(f.id);
  const s = document.documentElement.style;
  s.setProperty('--script', `"${f.family}", var(--indic), "Cormorant Garamond", Georgia, serif`);
  s.setProperty('--script-scale', String(f.scale));
  return f;
}

// The studio shows every hand at once, in one request.
export function loadAllNameFonts() {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = cssUrl(NAME_FONTS.map((f) => f.family));
  document.head.append(link);
}
