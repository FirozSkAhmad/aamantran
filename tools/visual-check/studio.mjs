// Checks the studio at the window sizes people really use:
//   - on a computer the whole preview phone shows (its top below the bar, its bottom and
//     the controls under it inside the window), even in a short laptop window
//   - the design picker opens a gallery that fits the window, lists every design with
//     the ones still being made marked "Arriving soon", works by keyboard (arrows,
//     Enter, Esc) and by mouse, and closes on a click elsewhere
//   - picking another design opens the studio for that design
// Frames (picker open) go to out/studio/.
//
//   node studio.mjs
//   node studio.mjs --sizes 1351x590
import path from 'node:path';
import { args, launch, newPage, outDir, contactSheet, BASE } from './lib.mjs';

const o = args({});
const SIZES = [[1351, 590], [1291, 588], [1180, 700], [1024, 768], [1440, 900], [1920, 1080], [900, 600], [390, 844], [360, 740], [320, 568]];
const sizes = o.sizes ? SIZES.filter(([w, h]) => String(o.sizes).split(',').includes(`${w}x${h}`)) : SIZES;
let failures = 0;
const dir = outDir('studio');
const browser = await launch();

for (const [w, h] of sizes) {
  const page = await newPage(browser, { w, h, mobile: w < 700 });
  await page.goto(`${BASE}/studio/?t=engagement-palace`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#pick-list .pick-opt', { state: 'attached', timeout: 60000 });
  await page.waitForTimeout(1200);
  const problems = [];

  // the preview phone, whole, on a computer
  if (w > 860) {
    const m = await page.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const qr = getComputedStyle(document.querySelector('#check')).display === 'none' ? null : r('#qr');
      // the code is really seen: what sits at its middle is the code itself
      const seen = !qr || !!document.elementFromPoint(qr.left + qr.width / 2, qr.top + qr.height / 2)?.closest('#qr');
      return { bar: r('.bar').bottom, device: r('#device'), acts: r('#stage-acts'), qr, seen };
    });
    if (m.qr && !m.seen) problems.push('the QR code is covered');
    if (m.qr && (m.qr.bottom > h || m.qr.right > w)) problems.push('the QR code runs off the window');
    const d = m.device;
    if (m.qr && d.right > m.qr.left && d.left < m.qr.right && d.bottom > m.qr.top && d.top < m.qr.bottom) problems.push('the phone overlaps the QR code');
    if (m.device.top < m.bar - 0.5) problems.push(`phone top hidden under the bar (${Math.round(m.device.top)} < ${Math.round(m.bar)})`);
    if (m.device.bottom > h) problems.push(`phone bottom below the window (${Math.round(m.device.bottom)} > ${h})`);
    if (m.acts.bottom > h) problems.push(`controls below the window (${Math.round(m.acts.bottom)} > ${h})`);
    if (m.device.width < 150) problems.push(`phone very small (${Math.round(m.device.width)}px)`);
  }

  await page.screenshot({ path: path.join(dir, `${w}x${h}-closed.png`) });

  // the header fits on one line, with the picker inside the window
  const bar = await page.evaluate(() => {
    const b = document.querySelector('#pick-btn').getBoundingClientRect();
    const mark = document.querySelector('.bar .wordmark').getBoundingClientRect();
    const name = document.querySelector('#pick-name');
    return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, markRight: mark.right, cut: name.scrollWidth > name.clientWidth + 1 };
  });
  if (bar.cut) problems.push(`the design's name is cut short in the bar`);
  if (bar.right > w || bar.left < bar.markRight + 8) problems.push(`picker crowds the bar (${Math.round(bar.left)}–${Math.round(bar.right)}, wordmark ends ${Math.round(bar.markRight)})`);

  // open by click: the gallery fits the window and lists every design
  await page.click('#pick-btn');
  await page.waitForTimeout(500);
  const pop = await page.evaluate(() => {
    const p = document.querySelector('#pick-pop');
    const r = p.getBoundingClientRect();
    return {
      hidden: p.hidden, left: r.left, right: r.right, top: r.top, bottom: r.bottom,
      expanded: document.querySelector('#pick-btn').getAttribute('aria-expanded'),
      groups: [...document.querySelectorAll('.pick-group')].map((g) => g.textContent),
      options: [...document.querySelectorAll('.pick-opt')].map((li) => ({ id: li.dataset.id, selected: li.getAttribute('aria-selected'), disabled: !!li.getAttribute('aria-disabled'), line: li.querySelector('.pick-o span').textContent })),
      focus: document.activeElement?.id,
      active: document.querySelector('.pick-opt.active')?.dataset.id,
    };
  });
  if (pop.hidden || pop.expanded !== 'true') problems.push('picker did not open');
  if (pop.left < 0 || pop.right > w || pop.bottom > h) problems.push(`gallery off the window (${Math.round(pop.left)}–${Math.round(pop.right)} × ${Math.round(pop.top)}–${Math.round(pop.bottom)})`);
  // (the gallery follows the catalogue: an occasion with no design has no group)
  const cat = await page.evaluate(() => fetch('/site/catalog.json').then((r) => r.json()));
  const wantGroups = cat.occasions.filter((o) => cat.templates.some((t) => t.occasion === o.id)).map((o) => o.label);
  if (pop.groups.join('|') !== wantGroups.join('|')) problems.push(`groups ${pop.groups.join(', ')} (catalogue: ${wantGroups.join(', ')})`);
  const usable = pop.options.filter((x) => !x.disabled).map((x) => x.id);
  const cur = pop.options.find((x) => x.id === 'engagement-palace');
  if (cur?.selected !== 'true') problems.push('the current design is not ticked');
  const soon = pop.options.find((x) => x.id === 'birthday-balloons');
  if (!soon?.disabled || soon.line !== 'Arriving soon') problems.push('the design being made is not marked "Arriving soon"');
  if (pop.focus !== 'pick-list' || pop.active !== 'engagement-palace') problems.push(`keyboard starts on ${pop.active} (focus ${pop.focus})`);
  await page.screenshot({ path: path.join(dir, `${w}x${h}.png`) });

  // keyboard: the arrows walk the designs that can be picked, wrapping at either end
  // (with one design, they stay on it)
  const at = usable.indexOf('engagement-palace');
  await page.keyboard.press('ArrowUp');
  const up = await page.$eval('.pick-opt.active', (li) => li.dataset.id);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const down = await page.$eval('.pick-opt.active', (li) => li.dataset.id);
  const n = usable.length;
  const wantUp = usable[(at - 1 + n) % n];
  const wantDown = usable[(at + 1) % n];
  if (up !== wantUp || down !== wantDown) problems.push(`arrows went to ${up}, then ${down} (expected ${wantUp}, then ${wantDown})`);
  // a click on the design still being made does nothing
  await page.click('.pick-opt[data-id="birthday-balloons"]', { force: true });
  if (await page.isHidden('#pick-pop') || !page.url().includes('t=engagement-palace')) problems.push('the "Arriving soon" design could be picked');
  await page.keyboard.press('Escape');
  const escaped = await page.evaluate(() => document.querySelector('#pick-pop').hidden && document.activeElement?.id === 'pick-btn');
  if (!escaped) problems.push('Esc did not close the gallery and return to the button');
  // a click elsewhere closes it
  await page.click('#pick-btn');
  await page.mouse.click(Math.round(w / 2), h - 10);
  if (!(await page.isHidden('#pick-pop'))) problems.push('a click elsewhere did not close the gallery');

  // Enter on another design opens the studio for it (with one design, Enter keeps it)
  await page.click('#pick-btn');
  await page.keyboard.press('ArrowUp');
  const other = wantUp;
  if (other === 'engagement-palace') {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    if (!page.url().includes('t=engagement-palace') || !(await page.isHidden('#pick-pop'))) problems.push('Enter on the only design did not keep it and close the gallery');
  } else {
    await Promise.all([page.waitForURL(new RegExp(`t=${other}`), { timeout: 30000 }).catch(() => {}), page.keyboard.press('Enter')]);
    if (!page.url().includes(`t=${other}`)) problems.push(`Enter did not switch the design (${page.url()})`);
    else {
      await page.waitForSelector('#pick-list .pick-opt', { state: 'attached', timeout: 30000 });
      const name = await page.$eval('#pick-name', (n) => n.textContent);
      const want = cat.templates.find((t) => t.id === other).name;
      if (name !== want) problems.push(`after switching, the button says "${name}"`);
    }
  }

  if (page.errors.length) problems.push(`page errors: ${page.errors.join(' | ')}`);
  failures += problems.length ? 1 : 0;
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${`${w}x${h}`.padEnd(9)} ${problems.join('; ')}`);
  await page.context().close();
}
await browser.close();
contactSheet(dir, { cols: 4, scale: 0.4 });
console.log(failures ? `\n${failures} sizes failed` : '\nevery size passed');
process.exit(failures ? 1 : 0);
