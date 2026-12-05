// Find decorative stars/sparkles that sit on top of text, on every page at four widths.
//   node tools/overlap.mjs <siteRoot>
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(process.argv[2]);
const SEL = '[class*="star"]:not(.strand):not([class*="strand"]), [class*="spark"], [class*="twinkle"]';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const O = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
let total = 0;
for (const w of [1440, 1100, 768, 390]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
  await ctx.route(u => !u.href.startsWith(O), r => r.abort());
  const page = await ctx.newPage();
  for (const f of ['index.html', 'about.html', 'story.html', 'philosophy.html', 'explore.html', 'connect.html', '404.html']) {
    await page.goto(`${O}/${f}`, { waitUntil: 'load' }); await page.waitForTimeout(400);
    const hits = await page.evaluate(SEL => {
      const sy = scrollY, out = [];
      const stars = [...document.querySelectorAll(SEL)].filter(e => e.closest('main, footer, header') && !e.closest('button, a')).map(e => { const r = e.getBoundingClientRect(); return { e, r: { l: r.left, t: r.top + sy, R: r.right, B: r.bottom + sy } }; })
        .filter(s => s.r.R - s.r.l > 2 && s.r.R - s.r.l < 60 && s.e.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
      const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const rects = [];
      for (let n; (n = tw.nextNode());) {
        if (!n.textContent.trim()) continue;
        const el = n.parentElement; if (!el || el.closest('svg, [hidden], template, .vh, .visually-hidden, .sr-only')) continue;
        if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        const range = document.createRange(); range.selectNodeContents(n);
        for (const r of range.getClientRects()) if (r.width > 1) rects.push({ l: r.left, t: r.top + sy, R: r.right, B: r.bottom + sy, txt: n.textContent.trim().slice(0, 30) });
      }
      for (const s of stars) for (const t of rects) {
        const ix = Math.min(s.r.R, t.R) - Math.max(s.r.l, t.l), iy = Math.min(s.r.B, t.B) - Math.max(s.r.t, t.t);
        if (ix > 2 && iy > 2) { out.push(`${s.e.getAttribute('class')} over "${t.txt}" at y=${Math.round(t.t)}`); break; }
      }
      return [...new Set(out)];
    }, SEL);
    for (const h of hits) { console.log(`${w}px ${f}: ${h}`); total++; }
  }
  await ctx.close();
}
await browser.close(); server.close(); console.log(`${total} overlaps`);
