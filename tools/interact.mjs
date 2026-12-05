// Interaction and structure checks for the Strands of Grace site (six pages
// + 404). Prints PASS/FAIL per check and "N failed of M".
//   node tools/interact.mjs <siteRoot>
//   STRANDS=arches|tree|pearls node tools/interact.mjs <siteRoot>   tests that six-strand template
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(process.argv[2] || '.');
const CACHE = path.join(path.dirname(new URL(import.meta.url).pathname), 'fontcache');
fs.mkdirSync(CACHE, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.resolve(ROOT, '.' + p);
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' }); res.end(data);
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const O = `http://127.0.0.1:${server.address().port}`;
function viaCurl(url) {
  const f = path.join(CACHE, crypto.createHash('sha1').update(url).digest('hex'));
  if (fs.existsSync(f)) return fs.readFileSync(f);
  const b = execFileSync('curl', ['-sS', '--fail', '--max-time', '30', url], { maxBuffer: 1 << 26 }); fs.writeFileSync(f, b); return b;
}
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
async function ctxFor(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  ctx.setDefaultTimeout(6000);
  await ctx.route(u => !u.href.startsWith(O), route => {
    const url = route.request().url();
    try {
      if (/fonts\.googleapis\.com/.test(url)) return route.fulfill({ status: 200, contentType: 'text/css', body: viaCurl(url) });
      if (/fonts\.gstatic\.com/.test(url)) return route.fulfill({ status: 200, contentType: 'font/woff2', body: viaCurl(url) });
    } catch (e) {}
    return route.abort();
  });
  return ctx;
}
const results = [];
const ok = (name, pass, detail = '') => results.push({ name, pass: !!pass, detail });
async function safe(name, fn) { try { await fn(); } catch (e) { ok(name, false, 'threw: ' + e.message.split('\n')[0]); } }

const PAGES = {
  'index.html': 'Strands of Grace',
  'about.html': 'About Me | Strands of Grace',
  'story.html': 'Our Story | Strands of Grace',
  'philosophy.html': 'Wellness Philosophy | Strands of Grace',
  'explore.html': 'Explore Possibilities | Strands of Grace',
  'connect.html': 'Stay Connected | Strands of Grace',
  '404.html': 'Page not found, Strands of Grace',
};
const NEXT = { 'index.html': 'about.html', 'about.html': 'story.html', 'story.html': 'philosophy.html', 'philosophy.html': 'explore.html', 'explore.html': 'connect.html' };
const STRANDS = [['roots', 'My Roots'], ['calling', 'My Calling'], ['heart', 'My Heart'], ['growth', 'My Growth'], ['discovery', 'My Discovery'], ['becoming', 'My Becoming']];
const PLUM = 'rgb(87, 68, 103)', CHARCOAL = 'rgb(57, 52, 61)';
const STRANDS_Q = process.env.STRANDS ? '?strands=' + process.env.STRANDS : '';

// ---------- every page ----------
{
  const ctx = await ctxFor(); const page = await ctx.newPage();
  for (const [file, title] of Object.entries(PAGES)) {
    await safe(`${file}: loads`, async () => {
      await page.goto(`${O}/${file}`, { waitUntil: 'networkidle' });
      ok(`${file}: title is "${title}"`, (await page.title()) === title, await page.title());
      const info = await page.evaluate(() => ({
        h1: document.querySelectorAll('h1').length,
        desc: (document.querySelector('meta[name="description"]') || {}).content || '',
        og: (document.querySelector('meta[property="og:image"]') || {}).content || '',
        icon: !!document.querySelector('link[rel~="icon"]'),
        skip: !!document.querySelector('a[href="#main"]') && !!document.getElementById('main'),
        current: [...document.querySelectorAll('header a[aria-current="page"]')].map(a => a.getAttribute('href')),
        navHrefs: [...document.querySelectorAll('header a[href]')].map(a => a.getAttribute('href')),
        doterra: !!document.querySelector('header a[href*="my.doterra.com/lisabrunson88"][target="_blank"][rel*="noopener"]'),
        footer: (document.querySelector('footer') || {}).textContent || '',
        html: document.documentElement.outerHTML,
        text: document.body.innerText,
        cont: [...document.querySelectorAll('[data-continue] a[href]')].map(a => a.getAttribute('href')),
      }));
      ok(`${file}: exactly one h1`, info.h1 === 1, String(info.h1));
      ok(`${file}: meta description`, info.desc.length > 40);
      ok(`${file}: og:image is absolute`, /^https:\/\//.test(info.og), info.og);
      ok(`${file}: favicon`, info.icon);
      ok(`${file}: skip link to #main`, info.skip);
      for (const f of ['index.html', 'about.html', 'story.html', 'philosophy.html', 'explore.html', 'connect.html'])
        ok(`${file}: header links to ${f}`, info.navHrefs.some(h => h.replace(/^\//, '').split(/[?#]/)[0] === f || (f === 'index.html' && (h === './' || h === '/'))));
      ok(`${file}: header Shop Oils (doTERRA, new tab, noopener)`, info.doterra);
      ok(`${file}: header has Book a session -> connect.html#book`, info.navHrefs.some(h => /connect\.html#book$/.test(h)));
      if (file !== '404.html') ok(`${file}: current page marked`, info.current.some(h => h.replace(/^\//, '').split(/[?#]/)[0] === file || (file === 'index.html' && (h === './' || h === '/'))), JSON.stringify(info.current));
      ok(`${file}: footer has Namaste`, /Namaste/.test(info.footer));
      ok(`${file}: footer has dōTERRA Wellness Advocate`, /d[oō]TERRA Wellness Advocate/.test(info.footer));
      ok(`${file}: no assets/source`, !info.html.includes('assets/source'));
      ok(`${file}: no app/questionnaire/chatbot`, !/\b(app|apps|questionnaire|chatbot)\b/i.test(info.text), (info.text.match(/.{0,30}\b(app|apps|questionnaire|chatbot)\b.{0,30}/i) || [''])[0]);
      ok(`${file}: no work-with-me links`, !/href="[^"]*work-with-me/.test(info.html));
      if (NEXT[file]) ok(`${file}: continue block -> ${NEXT[file]}`, info.cont.some(h => h.split(/[?#]/)[0] === NEXT[file]), JSON.stringify(info.cont));
      if (file === 'connect.html') ok(`connect.html: no continue block`, info.cont.length === 0);
    });
  }
  await ctx.close();
}

// ---------- home ----------
for (const [label, opts] of [['desktop', {}], ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
  const ctx = await ctxFor(opts); const page = await ctx.newPage();
  await safe(`home (${label})`, async () => {
    await page.goto(`${O}/index.html`, { waitUntil: 'networkidle' }); await page.waitForTimeout(2500);
    const r = await page.evaluate(() => {
      const h1 = document.querySelector('h1'); const hr = h1.getBoundingClientRect();
      const emblem = [...document.querySelectorAll('img')].find(i => /emblem/.test(i.getAttribute('src') || ''));
      const er = emblem && emblem.getBoundingClientRect();
      const portraitsInView = [...document.images].filter(i => /portraits\//.test(i.currentSrc || i.src)).filter(i => { const b = i.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight && b.width > 0; }).length;
      return { h1: h1.textContent.replace(/\s+/g, ' ').trim(), emblemAbove: !!er && er.bottom <= hr.top + 8 && er.width > 40, emblemTop: er ? Math.round(er.top) : null, portraitsInView };
    });
    ok(`home (${label}): h1 is "Welcome to Strands of Grace"`, /Welcome to Strands of Grace/.test(r.h1), r.h1);
    ok(`home (${label}): emblem image sits above the h1`, r.emblemAbove);
    ok(`home (${label}): emblem in the first screen`, r.emblemTop !== null && r.emblemTop < 600, String(r.emblemTop));
    ok(`home (${label}): no portrait in the first screen`, r.portraitsInView === 0);
  });
  await ctx.close();
}
{
  const ctx = await ctxFor(); const page = await ctx.newPage();
  await safe('home: sections', async () => {
    await page.goto(`${O}/index.html`, { waitUntil: 'networkidle' });
    const order = await page.evaluate(() => ['origin', 'strands', 'ways', 'coming', 'kind-words', 'closing'].map(id => { const e = document.getElementById(id); return e ? e.getBoundingClientRect().top + scrollY : null; }));
    ok('home: sections origin, strands, ways, coming, kind-words, closing exist in order', order.every(x => x !== null) && order.every((v, i) => i === 0 || v > order[i - 1]), JSON.stringify(order));
    const t = await page.evaluate(() => {
      const vis = s => [...document.querySelectorAll('#origin *')].some(el => el.children.length === 0 && el.textContent.includes(s) && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getBoundingClientRect().height > 0);
      return { strand: document.getElementById('origin').textContent.includes('Every strand has a story'), v1: vis('Every story has a purpose.'), v2: vis('Together, they share a purpose.'),
        story: !!document.querySelector('#origin a[href="story.html"]'),
        names: ['My Roots', 'My Calling', 'My Heart', 'My Growth', 'My Discovery', 'My Becoming'].every(n => document.getElementById('strands').textContent.includes(n)),
        strandsLink: !!document.querySelector('#strands a[href^="about.html#"]'),
        ways: ['sound-bath', 'one-to-one', 'cleansing'].every(s => document.querySelector(`#ways a[href="explore.html#${s}"]`)),
        coming: !!document.querySelector('#coming a[href="connect.html#events"]') && !!document.querySelector('#coming a[href="connect.html#coming-soon"]'),
        namaste: document.getElementById('closing').textContent.includes('Namaste') };
    });
    ok('home: origin heading "Every strand has a story"', t.strand);
    ok('home: tagline version 1 shown by default', t.v1 && !t.v2, JSON.stringify(t));
    ok('home: origin links to story.html', t.story);
    ok('home: strands lists the six names', t.names);
    ok('home: strands links into about.html', t.strandsLink);
    ok('home: ways cards -> explore.html#sound-bath/#one-to-one/#cleansing', t.ways);
    ok('home: coming links to connect.html#events and #coming-soon', t.coming);
    ok('home: closing says Namaste', t.namaste);
    await page.goto(`${O}/index.html?tagline=2`, { waitUntil: 'networkidle' }); await page.waitForTimeout(300);
    const t2 = await page.evaluate(() => { const vis = s => [...document.querySelectorAll('#origin *')].some(el => el.children.length === 0 && el.textContent.includes(s) && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getBoundingClientRect().height > 0); return { v1: vis('Every story has a purpose.'), v2: vis('Together, they share a purpose.') }; });
    ok('home: ?tagline=2 shows version 2 only', t2.v2 && !t2.v1, JSON.stringify(t2));
    const ink = async () => page.evaluate(() => getComputedStyle(document.querySelector('main h2')).color);
    await page.goto(`${O}/index.html?tagline=1&ink=plum`, { waitUntil: 'networkidle' });
    ok('ink: headings deep plum by default', (await ink()) === PLUM, await ink());
    await page.goto(`${O}/index.html?ink=charcoal`, { waitUntil: 'networkidle' }); await page.waitForTimeout(200);
    ok('ink: ?ink=charcoal turns headings charcoal', (await ink()) === CHARCOAL, await ink());
    await page.goto(`${O}/about.html`, { waitUntil: 'networkidle' }); await page.waitForTimeout(200);
    ok('ink: charcoal persists to the next page in the tab', (await ink()) === CHARCOAL, await ink());
    await page.goto(`${O}/about.html?ink=plum`, { waitUntil: 'networkidle' }); await page.waitForTimeout(200);
    ok('ink: ?ink=plum restores plum', (await ink()) === PLUM, await ink());
  });
  await ctx.close();
}

// ---------- about: the six strands ----------
for (const [label, opts] of [['desktop', {}], ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
  const ctx = await ctxFor(opts); const page = await ctx.newPage();
  await safe(`about six strands (${label})`, async () => {
    await page.goto(`${O}/about.html${STRANDS_Q}`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
    const s = await page.evaluate(() => {
      const sec = document.getElementById('six-strands');
      const ctrls = sec ? [...sec.querySelectorAll('[data-strand]')].map(e => ({ k: e.dataset.strand, tag: e.tagName, focusable: e.tabIndex >= 0 })) : [];
      const ch = document.getElementById('chapters');
      return { sec: !!sec, ctrls, before: !!(sec && ch && (sec.compareDocumentPosition(ch) & Node.DOCUMENT_POSITION_FOLLOWING)) };
    });
    if (label === 'desktop') {
      ok('about: #six-strands before #chapters', s.sec && s.before);
      ok('about: six [data-strand] controls in order roots..becoming', s.ctrls.map(c => c.k).join() === 'roots,calling,heart,growth,discovery,becoming', s.ctrls.map(c => c.k).join());
      ok('about: strand controls are focusable', s.ctrls.length === 6 && s.ctrls.every(c => c.focusable), JSON.stringify(s.ctrls));
    }
    for (const [k] of STRANDS) {
      const ctl = page.locator(`#six-strands [data-strand="${k}"]`).first();
      await ctl.scrollIntoViewIfNeeded();
      if (label === 'phone') await ctl.tap(); else await ctl.click();
      await page.waitForTimeout(900);
      const v = await page.evaluate(k => { const el = document.querySelector(`[data-strand-summary="${k}"]`); const VIS = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
        return { vis: VIS(el), text: el ? el.textContent.trim().length : 0, link: !!(el && [...el.querySelectorAll(`a[href="#strand-${k}"]`)].some(VIS)) }; }, k);
      ok(`about (${label}): ${label === 'phone' ? 'tap' : 'click'} ${k} shows its summary with a chapter link`, v.vis && v.text > 10 && v.link, JSON.stringify(v));
    }
    if (label === 'desktop') {
      for (const k of ['growth', 'heart']) {
        await page.mouse.move(5, 5); await page.waitForTimeout(300);
        await page.locator(`#six-strands [data-strand="${k}"]`).first().hover(); await page.waitForTimeout(900);
        const v = await page.evaluate(k => { const el = document.querySelector(`[data-strand-summary="${k}"]`); return !!el && el.getBoundingClientRect().height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }); }, k);
        ok(`about: hover ${k} shows its summary`, v);
      }
      await page.locator('#six-strands [data-strand="discovery"]').first().focus();
      await page.keyboard.press('Enter'); await page.waitForTimeout(900);
      const kv = await page.evaluate(() => { const el = document.querySelector('[data-strand-summary="discovery"]'); return !!el && el.getBoundingClientRect().height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }); });
      ok('about: keyboard Enter on discovery shows its summary', kv);
      await page.locator('#six-strands [data-strand="calling"]').first().click(); await page.waitForTimeout(900);
      const link = page.locator('[data-strand-summary="calling"] a[href="#strand-calling"]').filter({ visible: true }).first();
      await link.click(); await page.waitForTimeout(1800);
      const land = await page.evaluate(() => ({ hash: location.hash, top: Math.round(document.getElementById('strand-calling').getBoundingClientRect().top) }));
      ok('about: "Read the chapter" lands on #strand-calling under the header', land.hash === '#strand-calling' && land.top >= 0 && land.top < 260, JSON.stringify(land));
      const ch = await page.evaluate(names => names.map(([k, n]) => { const a = document.getElementById('strand-' + k); return { k, ok: !!a && a.textContent.includes(n) && !!a.querySelector('figure, [data-photo]') }; }), STRANDS);
      ok('about: six chapters #strand-* with heading and a photo frame', ch.every(c => c.ok), JSON.stringify(ch.filter(c => !c.ok)));
      const cr = await page.evaluate(() => { const c = document.getElementById('credentials'), ch = document.getElementById('chapters'); return { c: !!c, after: !!(c && ch && (ch.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)), wa: !!c && /d[oō]TERRA Wellness Advocate/.test(c.textContent), sc: !!c && c.textContent.includes('Sound ceremony certification'), namaste: document.querySelector('main').textContent.includes('Namaste') }; });
      ok('about: #credentials after the chapters', cr.c && cr.after);
      ok('about: credentials list dōTERRA Wellness Advocate and the sound ceremony certification', cr.wa && cr.sc);
      ok('about: page closes with Namaste', cr.namaste);
    }
  });
  await ctx.close();
}
{
  const ctx = await ctxFor({ javaScriptEnabled: false }); const page = await ctx.newPage();
  await safe('about no-JS', async () => {
    await page.goto(`${O}/about.html`, { waitUntil: 'networkidle' });
    const r = await page.evaluate(ks => ks.map(([k]) => { const s = document.querySelector(`[data-strand-summary="${k}"]`); const c = document.getElementById('strand-' + k); return { k, s: !!s && s.innerText.trim().length > 10, c: !!c && c.innerText.trim().length > 20 }; }), STRANDS);
    ok('about (no JS): all six summaries and chapters are readable', r.every(x => x.s && x.c), JSON.stringify(r.filter(x => !(x.s && x.c))));
    await page.goto(`${O}/index.html`, { waitUntil: 'networkidle' });
    ok('home (no JS): h1 and origin readable', await page.evaluate(() => document.querySelector('h1').innerText.includes('Welcome') && document.getElementById('origin').innerText.length > 100));
  });
  await ctx.close();
}

// ---------- story ----------
{
  const ctx = await ctxFor(); const page = await ctx.newPage();
  await safe('story', async () => {
    await page.goto(`${O}/story.html`, { waitUntil: 'networkidle' });
    const r = await page.evaluate(() => ({ h1: document.querySelector('h1').textContent.replace(/\s+/g, ' ').trim(), colours: !!document.querySelector('#meaning a[href="philosophy.html#colours"]'), journey: !!document.getElementById('journey') }));
    ok('story: h1 "The story behind Strands of Grace"', /the story behind strands of grace/i.test(r.h1), r.h1);
    ok('story: seven colours link -> philosophy.html#colours', r.colours);
    ok('story: #journey timeline', r.journey);
  });
  await ctx.close();
}

// ---------- philosophy ----------
{
  const ctx = await ctxFor(); const page = await ctx.newPage();
  await safe('philosophy', async () => {
    await page.goto(`${O}/philosophy.html`, { waitUntil: 'networkidle' }); await page.waitForTimeout(500);
    const r = await page.evaluate(() => ({ ids: ['philosophy', 'colours', 'believe', 'words', 'breathe'].filter(id => !document.getElementById(id)),
      colours: ['Blush Pink', 'Soft Lavender', 'Serenity Blue', 'Gentle Teal', 'Sage Green', 'Soft Peach', 'Champagne Gold'].every(n => (document.getElementById('colours') || {}).textContent?.includes(n)),
      tree: !!document.querySelector('[data-tree-of-life]') }));
    ok('philosophy: sections philosophy, colours, believe, words, breathe', r.ids.length === 0, JSON.stringify(r.ids));
    ok('philosophy: seven colours named', r.colours);
    ok('philosophy: a tree of life [data-tree-of-life]', r.tree);
    const QUOTES = ['Not all storms', 'Inner peace begins', 'straighten my crown', 'Listen to your dreams', 'Smile, shine', 'Inhale courage', 'never too late', 'Find joy every day', 'Move from doing', 'Remember to be kind', 'Everything is possible', 'Rediscover you'];
    const seen = new Set();
    const visibleQuotes = () => page.evaluate(Q => Q.filter(q => [...document.querySelectorAll('#words *')].some(el => el.children.length === 0 && el.textContent.includes(q) && el.getBoundingClientRect().height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))), QUOTES);
    (await visibleQuotes()).forEach(q => seen.add(q));
    const next = page.getByRole('button', { name: 'Next quote' }).first();
    await next.scrollIntoViewIfNeeded();
    for (let i = 0; i < 12; i++) { await next.click(); await page.waitForTimeout(700); (await visibleQuotes()).forEach(q => seen.add(q)); }
    ok('philosophy: all 12 quotes reachable with Next quote', seen.size === 12, `${seen.size} seen`);
    const begin = page.locator('#breathe').getByRole('button', { name: /^Begin$/ }).first();
    await begin.scrollIntoViewIfNeeded(); await begin.click(); await page.waitForTimeout(1500);
    const br = await page.evaluate(() => ({ stop: [...document.querySelectorAll('#breathe button')].some(b => /Stop/.test(b.textContent) || /Stop/.test(b.getAttribute('aria-label') || '')), cue: /Breathe in/.test(document.getElementById('breathe').innerText) }));
    ok('philosophy: breathing Begin starts the cue and offers Stop', br.stop && br.cue, JSON.stringify(br));
  });
  await ctx.close();
}

// ---------- explore ----------
{
  const ctx = await ctxFor(); const page = await ctx.newPage();
  await safe('explore', async () => {
    await page.goto(`${O}/explore.html`, { waitUntil: 'networkidle' });
    const r = await page.evaluate(() => ({
      offers: ['sound-bath', 'one-to-one', 'cleansing'].map(s => ({ s, ok: !!document.querySelector(`#offerings #${s}`) && !![...document.querySelectorAll(`#${s} a[href]`)].find(a => a.getAttribute('href') === `connect.html?session=${s}#book`) })),
      ids: ['offerings', 'session', 'skills', 'oils', 'faq'].filter(id => !document.getElementById(id)),
      faq: document.querySelectorAll('#faq details').length,
      skillsWA: /d[oō]TERRA Wellness Advocate/.test((document.getElementById('skills') || {}).textContent || ''),
      shop: !!document.querySelector('#oils a[href*="my.doterra.com/lisabrunson88"][target="_blank"][rel*="noopener"]'),
    }));
    ok('explore: three offerings, each with Book -> connect.html?session=…#book', r.offers.every(o => o.ok), JSON.stringify(r.offers));
    ok('explore: sections offerings, session, skills, oils, faq', r.ids.length === 0, JSON.stringify(r.ids));
    ok('explore: six FAQ details', r.faq === 6, String(r.faq));
    ok('explore: skills mention dōTERRA Wellness Advocate', r.skillsWA);
    ok('explore: Shop my oils (new tab, noopener)', r.shop);
  });
  await ctx.close();
}

// ---------- connect ----------
{
  const ctx = await ctxFor(); const page = await ctx.newPage();
  await safe('connect', async () => {
    const chosen = () => page.evaluate(() => { const r = document.querySelector('#book input[type="radio"]:checked'); if (r) { const l = r.closest('label') || document.querySelector(`label[for="${r.id}"]`); return (l ? l.textContent : r.value).trim(); } const s = document.getElementById('f-session'); return s && s.options ? s.options[s.selectedIndex].text : ''; });
    for (const [q, name] of [['sound-bath', 'Sound bath'], ['one-to-one', 'One-to-one'], ['cleansing', 'Cleansing']]) {
      await page.goto(`${O}/connect.html?session=${q}#book`, { waitUntil: 'networkidle' }); await page.waitForTimeout(400);
      const c = await chosen(); ok(`connect: ?session=${q} preselects ${name}`, c.includes(name), c);
    }
    const r = await page.evaluate(() => ({ f: ['f-name', 'f-email', 'f-message'].every(id => document.querySelector(`#book #${id}`)),
      ids: ['book', 'events', 'coming-soon', 'announcements'].filter(id => !document.getElementById(id)),
      ev: !!document.querySelector('#events a[href="explore.html#sound-bath"]'), cs: (document.getElementById('coming-soon') || {}).textContent?.includes('Sound ceremony certification') }));
    ok('connect: form fields f-name, f-email, f-message in #book', r.f);
    ok('connect: sections book, events, coming-soon, announcements', r.ids.length === 0, JSON.stringify(r.ids));
    ok('connect: events link to explore.html#sound-bath', r.ev);
    ok('connect: coming soon lists the sound ceremony certification', r.cs);
    const action = await page.evaluate(() => document.querySelector('#book form').getAttribute('action'));
    if (/your-form-id/.test(action)) {
      await page.goto(`${O}/connect.html#book`, { waitUntil: 'networkidle' });
      await page.fill('#f-name', 'Test Person'); await page.fill('#f-email', 'test@example.com'); await page.fill('#f-message', 'Hello there, this is a test.');
      await page.locator('#book button[type="submit"], #book input[type="submit"]').first().click(); await page.waitForTimeout(1200);
      ok('connect: form guard notice while the form id is a placeholder', /switched on before launch/.test(await page.evaluate(() => document.getElementById('book').innerText)));
    } else {
      ok('connect: form sends to FormSubmit for lisa@mystrandsofgrace.com', action === 'https://formsubmit.co/lisa@mystrandsofgrace.com', action);
      for (const [reply, expectSent] of [['{"success":"true","message":"The form was submitted successfully."}', true], ['{"success":"false","message":"This form needs Activation."}', false]]) {
        const c2 = await ctxFor(); const p2 = await c2.newPage(); let posted = null;
        await c2.route('https://formsubmit.co/ajax/**', route => { posted = { url: route.request().url(), body: route.request().postData(), ct: route.request().headers()['content-type'] }; return route.fulfill({ status: 200, contentType: 'application/json', body: reply }); });
        await p2.goto(`${O}/connect.html?session=one-to-one#book`, { waitUntil: 'networkidle' });
        await p2.fill('#f-name', 'Test Person'); await p2.fill('#f-email', 'test@example.com'); await p2.fill('#f-message', 'Hello there, this is a test.');
        await p2.locator('#book button[type="submit"]').first().click(); await p2.waitForTimeout(1500);
        const st = await p2.evaluate(() => { const s = document.querySelector('[data-form-success]'); return { sent: !!s && !s.hidden && s.getBoundingClientRect().height > 0, text: document.getElementById('book').innerText, mail: !!document.querySelector('#book [role="status"] a[href="mailto:lisa@mystrandsofgrace.com"], #book .form-status a[href="mailto:lisa@mystrandsofgrace.com"]') }; });
        let b = {}; try { b = JSON.parse(posted && posted.body || '{}'); } catch (e) {}
        if (expectSent) {
          ok('connect: booking POSTs JSON to formsubmit.co/ajax/lisa@mystrandsofgrace.com', !!posted && posted.url === 'https://formsubmit.co/ajax/lisa@mystrandsofgrace.com' && /application\/json/.test(posted.ct || ''), JSON.stringify(posted && { url: posted.url, ct: posted.ct }));
          ok('connect: booking carries name, email, message, session and a subject, no honeypot', b.name === 'Test Person' && b.email === 'test@example.com' && /test/.test(b.message || '') && /One-to-one/.test(b.session || '') && /booking/i.test(b._subject || '') && !('website' in b), JSON.stringify(b));
          ok('connect: success reply shows the thank-you', st.sent && /Thank you/.test(st.text));
        } else {
          ok('connect: not-yet-activated reply shows the error with her email link', !st.sent && /not sent/.test(st.text) && st.mail, st.text.slice(-160));
        }
        await c2.close();
      }
    }
  });
  await ctx.close();
}

// ---------- phone menu ----------
{
  const ctx = await ctxFor({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const page = await ctx.newPage();
  await safe('phone menu', async () => {
    await page.goto(`${O}/index.html`, { waitUntil: 'networkidle' });
    const btn = page.locator('header button[aria-expanded]').first();
    const h = await btn.elementHandle();
    await h.click(); await page.waitForTimeout(500);
    ok('phone menu: opens (aria-expanded=true)', (await h.getAttribute('aria-expanded')) === 'true');
    const vis = await page.evaluate(() => [...document.querySelectorAll('a')].filter(a => /Stay Connected/.test(a.textContent) && a.getBoundingClientRect().height > 0 && a.checkVisibility({ opacityProperty: true, visibilityProperty: true })).length);
    ok('phone menu: Stay Connected link visible', vis > 0);
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    ok('phone menu: Escape closes', (await h.getAttribute('aria-expanded')) === 'false');
    await h.click(); await page.waitForTimeout(500);
    const about = page.locator('a[href="about.html"]').filter({ visible: true }).first();
    await about.click(); await page.waitForURL(/about\.html/, { timeout: 4000 });
    ok('phone menu: a link navigates', /about\.html/.test(page.url()));
  });
  await ctx.close();
}

// ---------- 404, coming soon, redirects ----------
{
  const ctx = await ctxFor(); const page = await ctx.newPage();
  await safe('404', async () => {
    await page.goto(`${O}/404.html`, { waitUntil: 'networkidle' });
    const r = await page.evaluate(() => ({ h: document.querySelector('h1').textContent, home: !!document.querySelector('main a[href="/"], main a[href="/index.html"], main a[href="index.html"]'), ex: !!document.querySelector('main a[href="/explore.html"], main a[href="explore.html"]') }));
    ok('404: heading and Home / Explore possibilities buttons', /This strand leads nowhere/.test(r.h) && r.home && r.ex, JSON.stringify(r));
  });
  if (fs.existsSync(path.join(ROOT, 'coming-soon.html'))) await safe('coming soon', async () => {
    await page.goto(`${O}/coming-soon.html`, { waitUntil: 'networkidle' });
    const r = await page.evaluate(() => ({ h: (document.querySelector('h1') || {}).textContent || '', noindex: !!document.querySelector('meta[name="robots"][content*="noindex"]'), mail: !!document.querySelector('a[href="mailto:lisa@mystrandsofgrace.com"]'), img: [...document.images].every(i => i.complete && i.naturalWidth > 0) }));
    ok('coming-soon: heading, noindex, her email, images load', /Coming soon/.test(r.h) && r.noindex && r.mail && r.img, JSON.stringify(r));
  });
  await ctx.close();
  let vj = null; try { vj = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')); } catch (e) {}
  const red = (vj && vj.redirects) || [];
  const viaRoutes = ((vj && vj.routes) || []).filter(r => r.headers && r.headers.Location === '/explore.html' && /^30[1278]$/.test(String(r.status)));
  const routeHit = p => viaRoutes.some(r => new RegExp('^' + r.src + '$').test(p));
  ok('vercel.json redirects /work-with-me(.html) -> /explore.html', ['/work-with-me.html', '/work-with-me'].every(s => red.some(r => r.source === s && r.destination === '/explore.html') || routeHit(s)), JSON.stringify(red.length ? red : viaRoutes));
  ok('work-with-me.html removed', !fs.existsSync(path.join(ROOT, 'work-with-me.html')));
  const host = ((vj && vj.routes) || []).filter(r => (r.has || []).some(h => h.type === 'host') && r.dest === '/coming-soon.html').map(r => r.has.find(h => h.type === 'host').value);
  console.log(`NOTE  coming-soon host rule ${host.length ? 'ON for ' + host.join(', ') : 'off (the domain shows the full site)'}`);
}

await browser.close(); server.close();
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${!r.pass && r.detail ? '   [' + r.detail + ']' : ''}`);
console.log(`${results.filter(r => !r.pass).length} failed of ${results.length}`);
