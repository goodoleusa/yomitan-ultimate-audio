// The reader's behaviour in a real browser: tap for readings, collapsed commentaries, anchors that follow the reader, no outside calls.
// Needs Playwright (preinstalled in the estate sandbox); the file skips itself where it is absent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const req = createRequire(import.meta.url);
let pw: any = null;
for (const p of ['playwright', `${(() => { try { return execSync('npm root -g', { encoding: 'utf8' }).trim(); } catch { return ''; } })()}/playwright`]) {
    try { pw = req(p); break; } catch { /* try the next place */ }
}
const PAGE = 'file://' + fileURLToPath(new URL('../site/sutra/index.html', import.meta.url));
const T = { skip: pw ? false : 'playwright not installed' };

async function open(browser: any, hash = '', w = 390, h = 844) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    const outside: string[] = [];
    page.on('request', (r: any) => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) outside.push(r.url()); });
    await page.goto(PAGE + hash);
    await page.waitForSelector('.c');
    return { ctx, page, outside };
}

test('tap a character: popup with on, kun and meaning, hash follows; Escape closes; Back reopens', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const { page, ctx, outside } = await open(b);
        await page.click('[id="heart.p1.c0"]');
        await page.waitForSelector('#pop:not([hidden])');
        const txt = await page.textContent('#pop');
        assert.match(txt, /観/); assert.match(txt, /かん/); assert.match(txt, /カン/); assert.match(txt, /look|view|watch|outlook/i);
        assert.equal(new URL(page.url()).hash, '#heart.p1.c0');
        await page.keyboard.press('Escape');
        assert.equal(await page.isHidden('#pop'), true);
        assert.equal(new URL(page.url()).hash, '#heart.p1');
        await page.goBack();
        await page.waitForSelector('#pop:not([hidden])');
        assert.equal(new URL(page.url()).hash, '#heart.p1.c0');
        await page.click('[id="heart.p2.c0"]');                       // a tap elsewhere switches the popup
        await page.mouse.click(5, 5);                                 // an outside tap closes it
        assert.equal(await page.isHidden('#pop'), true);
        assert.deepEqual(outside, [], 'no outside request');
        await ctx.close();
    } finally { await b.close(); }
});

test('commentaries start collapsed, one per school per passage; expanding keeps the scroll and updates the URL', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const { page, ctx } = await open(b);
        const n = await page.$$eval('[id^="heart.s2-"]', (els: any[]) => els.filter((e) => e.tagName === 'DETAILS').map((e) => e.id));
        assert.deepEqual(n, ['tendai', 'shingon', 'jodo', 'shinshu', 'rinzai', 'soto', 'obaku', 'nichiren'].map((s) => `heart.s2-${s}`));
        assert.equal(await page.$$eval('details.sch[open]', (e: any[]) => e.length), 0);
        await page.evaluate(() => document.getElementById('heart.s2')!.scrollIntoView({ block: 'center' }));
        const y0 = await page.evaluate(() => window.scrollY);
        await page.click('[id="heart.s2-tendai"] summary');
        await page.waitForFunction(() => location.hash === '#heart.s2-tendai');   // the toggle event is asynchronous
        const y1 = await page.evaluate(() => window.scrollY);
        assert.ok(Math.abs(y1 - y0) <= 2, `scroll moved ${y1 - y0}px`);
        const body = await page.textContent('[id="heart.s2-tendai"]');
        assert.match(body, /「般若心経の教えは、とらわれの心を無くすことだとよく言われます。」/);
        assert.match(body, /天台宗公式サイト「とらわれの心（法話集 No.121）」/);
        assert.match(body, /閲覧 2026-12-01/);
        assert.equal(await page.getAttribute('[id="heart.s2-tendai"] cite a', 'href'), 'https://www.tendai.or.jp/houwashuu/kiji.php?nid=137');
        assert.match(await page.textContent('[id="heart.s2-jodo"]'), /未収録/);
        await ctx.close();
    } finally { await b.close(); }
});

test('an anchor opens its spot on load; prev/next move and are remembered; no horizontal scroll on a phone', T, async () => {
    const b = await pw.chromium.launch();
    try {
        let { page, ctx } = await open(b, '#heart.s3-rinzai');
        assert.equal(await page.$eval('[id="heart.s3-rinzai"]', (e: any) => e.open), true);
        await ctx.close();
        ({ page, ctx } = await open(b, '#kannon.p2.c1'));
        assert.equal(await page.isVisible('#pop'), true);
        assert.match(await page.textContent('#pop'), /仏|法|僧|縁/);
        assert.equal(await page.$eval('#pnav', (e: any) => e.getBoundingClientRect().bottom <= window.innerHeight + 1), true);
        await page.click('#pn-next');
        assert.equal(new URL(page.url()).hash, '#kannon.p3');
        await page.click('#pn-prev'); await page.click('#pn-prev');
        assert.equal(new URL(page.url()).hash, '#kannon.p1');
        await ctx.close();
        ({ page, ctx } = await open(b));                               // a fresh visit in the same profile would restore; here: same context reload
        await page.goto(PAGE + '#heart.p6'); await page.reload();
        await page.goto(PAGE); await page.waitForSelector('.c');
        assert.equal(new URL(page.url()).hash, '#heart.p6', 'the last position is remembered');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
        await page.click('[id="heart.p6.c0"]');
        const box = await page.$eval('#pop .chip', (e: any) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
        assert.ok(box[0] >= 44 && box[1] >= 44, `chip ${box}`);
        await ctx.close();
    } finally { await b.close(); }
});
