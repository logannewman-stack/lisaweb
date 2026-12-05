// Screenshot and sanity-check a static site folder.
//
//   node tools/shoot.mjs <siteRoot> <outDir> [id1,id2,...] [--page=about.html] [--full] [--reduced]
//
// Serves <siteRoot> on a free local port, loads Google Fonts through curl
// (cached in tools/fontcache), and for a desktop (1440x900) and a phone
// (390x844) viewport saves: the first screen, one screen per section id, the
// footer, optionally the full page. Then prints: console errors, page errors,
// failed local requests, broken images, links to missing #ids, target=_blank
// links without rel=noopener, duplicate ids, and horizontal overflow.
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const flags = args.filter(a => a.startsWith('--'));
const [root, outDir, idsArg = ''] = args.filter(a => !a.startsWith('--'));
if (!root || !outDir) { console.error('usage: node shoot.mjs <siteRoot> <outDir> [id1,id2,...] [--page=about.html] [--full] [--reduced]'); process.exit(2); }
const ids = idsArg.split(',').map(s => s.trim()).filter(Boolean);
const FULL = flags.includes('--full'), REDUCED = flags.includes('--reduced');
const PAGE = (flags.find(f => f.startsWith('--page=')) || '--page=index.html').slice(7).replace(/^\//, '');
const PREFIX = PAGE === 'index.html' ? '' : PAGE.replace(/\.html?$/, '') + '-';
const ROOT = path.resolve(root);
fs.mkdirSync(outDir, { recursive: true });
const CACHE = path.join(path.dirname(new URL(import.meta.url).pathname), 'fontcache');
fs.mkdirSync(CACHE, { recursive: true });
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://local').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.resolve(ROOT, '.' + p);
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

function viaCurl(url) {
  const f = path.join(CACHE, crypto.createHash('sha1').update(url).digest('hex'));
  if (fs.existsSync(f)) return fs.readFileSync(f);
  const buf = execFileSync('curl', ['-sS', '--fail', '--max-time', '30', '-A', UA, url], { maxBuffer: 64 * 1024 * 1024 });
  fs.writeFileSync(f, buf);
  return buf;
}

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const report = [];

async function run(name, viewport, mobile, reduced) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.route(u => !u.href.startsWith(ORIGIN), route => {
    const url = route.request().url();
    if (/^https:\/\/fonts\.googleapis\.com\//.test(url)) {
      try { return route.fulfill({ status: 200, contentType: 'text/css; charset=utf-8', body: viaCurl(url) }); } catch (e) { report.push(`[${name}] font css failed: ${url}`); return route.abort(); }
    }
    if (/^https:\/\/fonts\.gstatic\.com\//.test(url)) {
      try { return route.fulfill({ status: 200, contentType: url.endsWith('.ttf') ? 'font/ttf' : 'font/woff2', body: viaCurl(url) }); } catch (e) { report.push(`[${name}] font file failed: ${url}`); return route.abort(); }
    }
    return route.abort();   // anything else external is not loaded in the test
  });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') report.push(`[${name}] console.error: ${m.text()}`); });
  page.on('pageerror', e => report.push(`[${name}] pageerror: ${e.message}`));
  page.on('requestfailed', r => { if (r.url().startsWith(ORIGIN)) report.push(`[${name}] failed: ${r.url()}`); });
  page.on('response', r => { if (r.url().startsWith(ORIGIN) && r.status() >= 400) report.push(`[${name}] HTTP ${r.status()}: ${r.url()}`); });
  await page.goto(ORIGIN + '/' + PAGE, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${outDir}/${PREFIX}${name}-hero.png` });
  if (reduced) { await ctx.close(); return; }
  for (const id of ids) {
    const found = await page.evaluate(id => { const el = document.getElementById(id); if (!el) return false; el.scrollIntoView({ behavior: 'instant', block: 'start' }); return true; }, id);
    if (!found) { report.push(`[${name}] no element with id "${id}"`); continue; }
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${outDir}/${PREFIX}${name}-${id}.png` });
  }
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${outDir}/${PREFIX}${name}-footer.png` });
  const checks = await page.evaluate(() => {
    const out = {};
    out.overflow = document.documentElement.scrollWidth - window.innerWidth;
    out.brokenImages = [...document.images].filter(i => i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src'));
    out.missingAnchors = [...document.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href')).filter(h => h.length > 1 && !document.getElementById(decodeURIComponent(h.slice(1))));
    out.blankNoOpener = [...document.querySelectorAll('a[target="_blank"]')].filter(a => !/noopener|noreferrer/.test(a.rel)).map(a => a.href);
    const seen = {}; out.duplicateIds = [];
    document.querySelectorAll('[id]').forEach(el => { seen[el.id] = (seen[el.id] || 0) + 1; if (seen[el.id] === 2) out.duplicateIds.push(el.id); });
    out.imagesWithoutAlt = [...document.images].filter(i => !i.hasAttribute('alt')).map(i => i.getAttribute('src'));
    out.localLinks = [...new Set([...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href'))
      .filter(h => h && !/^(https?:|mailto:|tel:|#|javascript:)/i.test(h)))];
    out.height = document.documentElement.scrollHeight;
    return out;
  });
  // links to other local pages: the page must exist and the #anchor must be on it
  const broken = [];
  for (const href of checks.localLinks) {
    const u = new URL(href, ORIGIN + '/' + PAGE);
    const res = await fetch(u.origin + u.pathname).catch(() => null);
    if (!res || !res.ok) { broken.push(href + ' (' + (res ? res.status : 'no response') + ')'); continue; }
    if (u.hash.length > 1) {
      const html = await res.text();
      const id = decodeURIComponent(u.hash.slice(1));
      if (!new RegExp('id=["\']' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '["\']').test(html)) broken.push(href + ' (no #' + id + ')');
    }
  }
  checks.brokenLocalLinks = broken; delete checks.localLinks;
  report.push(`[${name}] brokenLocalLinks=${JSON.stringify(broken)}`);
  report.push(`[${name}] overflow=${checks.overflow}px height=${checks.height}px brokenImages=${JSON.stringify(checks.brokenImages)} missingAnchors=${JSON.stringify(checks.missingAnchors)} blankNoOpener=${JSON.stringify(checks.blankNoOpener)} duplicateIds=${JSON.stringify(checks.duplicateIds)} imagesWithoutAlt=${JSON.stringify(checks.imagesWithoutAlt)}`);
  if (FULL) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${outDir}/${PREFIX}${name}-full.png`, fullPage: true });
  }
  await ctx.close();
}

await run('desktop', { width: 1440, height: 900 }, false, false);
await run('mobile', { width: 390, height: 844 }, true, false);
if (REDUCED) await run('reduced', { width: 1440, height: 900 }, false, true);
await browser.close();
server.close();
console.log(report.join('\n'));
console.log(`screenshots in ${outDir}: ${fs.readdirSync(outDir).filter(f => f.endsWith('.png')).sort().join(', ')}`);
