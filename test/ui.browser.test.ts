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

const BEADS = 108;

test('meditate: opens from the anchor, shows the credit, counts beads, logs a round at the guru bead, persists, resets', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const { page, ctx, outside } = await open(b, '#zen.heart.p2');
        await page.waitForSelector('#zen:not([hidden])');
        assert.match(await page.textContent('.zcredit'), /Benh LIEU SONG.*CC BY-SA 2\.0.*14GTR.*CC0/s);
        assert.equal(await page.$eval('.zcredit a', (a: any) => a.getAttribute('href')), 'https://commons.wikimedia.org/wiki/File:Tatami_Alcove_(45063444665).jpg');
        await page.click('#mala', { force: true }); await page.click('#mala', { force: true });
        assert.match(await page.textContent('#mcount'), /2/);
        assert.equal(await page.$$eval('#mala .bd.lit', (e: any[]) => e.length), 2);
        await page.evaluate(() => localStorage.setItem('mala', JSON.stringify({ n: 107 })));
        await page.reload(); await page.waitForSelector('#zen:not([hidden])');
        assert.match(await page.textContent('#mrounds'), /107 verses · 0 rounds/);
        await page.click('#mala', { force: true });
        assert.match(await page.textContent('#mrounds'), /108 verses · 1 round\b/);
        assert.equal(await page.$eval('#mala', (e: any) => e.classList.contains('round')), true, 'the guru bead is marked');
        await page.reload(); await page.waitForSelector('#zen:not([hidden])');
        assert.match(await page.textContent('#mrounds'), /108 verses · 1 round/, 'counts persist across reloads');
        const box = await page.$eval('#mala', (e: any) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
        assert.ok(box[0] >= 180 && box[1] >= 180, `large tap target ${box}`);
        const m = await page.$('#mala'); const bb = await m!.boundingBox();
        await page.mouse.move(bb!.x + bb!.width / 2, bb!.y + bb!.height / 2); await page.mouse.down(); await page.waitForTimeout(1100); await page.mouse.up();
        assert.match(await page.textContent('#mrounds'), /^0 verses · 0 rounds/, 'long-press resets');
        assert.deepEqual(outside, []);
        await ctx.close();
    } finally { await b.close(); }
});

test('bell: silent until tapped, synthesized with WebAudio, then opens a different passage each time, deep-linked, Back works', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
        await ctx.addInitScript(() => {
            (window as any).__ac = 0; (window as any).__osc = 0;
            const A = (window as any).AudioContext;
            (window as any).AudioContext = function (...a: any[]) { (window as any).__ac++; const c = new A(...a); const co = c.createOscillator.bind(c); c.createOscillator = () => { (window as any).__osc++; return co(); }; return c; };
        });
        const page = await ctx.newPage();
        const fetched: string[] = []; page.on('request', (r: any) => { if (/\.(mp3|ogg|wav|m4a)/i.test(r.url())) fetched.push(r.url()); });
        await page.goto(PAGE + '#zen.kannon.p0'); await page.waitForSelector('#zen:not([hidden])');
        assert.equal(await page.evaluate(() => (window as any).__ac), 0, 'no audio context before a tap');
        const seen: string[] = ['#zen.kannon.p0'];
        for (let k = 0; k < 4; k++) {
            await page.click('#z-bell');
            assert.ok(await page.evaluate(() => (window as any).__osc) > 0, 'the bell is synthesized');
            await page.waitForFunction((prev: string) => location.hash !== prev && /^#zen\.kannon\.p\d$/.test(location.hash), seen[seen.length - 1], { timeout: 6000 });
            seen.push(new URL(page.url()).hash);
        }
        for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1], 'no immediate repeat');
        await page.goBack();
        assert.equal(new URL(page.url()).hash, seen[seen.length - 2]);
        assert.deepEqual(fetched, [], 'no audio files fetched');
        await ctx.close();
    } finally { await b.close(); }
});

test('meditate under reduced motion: the dolly, the doors, the bloom and the breathing are all off', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
        const page = await ctx.newPage(); await page.goto(PAGE + '#zen.heart.p1'); await page.waitForSelector('#zen:not([hidden])');
        const names = await page.evaluate(() => ['.zbg0', '.zdoors i', '.ztext', '#mala'].map((q) => getComputedStyle(document.querySelector(q)!).animationName));
        assert.deepEqual(names, ['none', 'none', 'none', 'none']);
        await ctx.close();
        const on = await b.newContext({ viewport: { width: 390, height: 844 } }); const p2 = await on.newPage(); await p2.goto(PAGE + '#zen.heart.p1'); await p2.waitForSelector('#zen:not([hidden])');
        assert.equal(await p2.evaluate(() => getComputedStyle(document.querySelector('.zbg0')!).animationName), 'zdolly');
        await on.close();
    } finally { await b.close(); }
});

test('meditate: tapping a character opens its readings, and Escape then leaves', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const { page, ctx } = await open(b, '#zen.heart.p1');
        await page.waitForSelector('.zc');
        await page.click('.zc'); await page.waitForSelector('#pop:not([hidden])');
        assert.match(new URL(page.url()).hash, /^#zen\.heart\.p1\.c0$/);
        await page.keyboard.press('Escape'); assert.equal(await page.isHidden('#pop'), true);
        await page.keyboard.press('Escape');
        assert.equal(await page.isHidden('#zen'), true);
        assert.equal(new URL(page.url()).hash, '#heart.p1');
        await ctx.close();
    } finally { await b.close(); }
});

test('Sanskrit: a collapsed passage block under the Heart Sutra, and the reading practice ladder, tap-to-reveal tracking and conjunct breakdown', T, async () => {
    const b = await pw.chromium.launch();
    try {
        let { page, ctx, outside } = await open(b);
        assert.equal(await page.$eval('[id="heart.s3-sa"]', (e: any) => e.open), false, 'collapsed by default');
        await page.click('[id="heart.s3-sa"] summary');
        const t = await page.textContent('[id="heart.s3-sa"]');
        assert.match(t, /gate, gate, pāragate, pārasaṁgate, Bodhi, svāhā!/); assert.match(t, /गते गते पारगते पारसंगते बोधि स्वाहा/); assert.match(t, /ancient-buddhist-texts\.net/);
        await ctx.close();
        ({ page, ctx } = await open(b, '#sa.adya-1'));   // a fresh page on the anchor: a hash goto + reload raced the init under a loaded machine
        assert.equal(await page.$eval('#sanskrit', (e: any) => e.open), true);
        assert.equal(await page.$eval('#sa-pick', (e: any) => e.value), 'adya-1');
        assert.equal(await page.isVisible('.sa-board .sa-a:first-child .sa-r'), true, 'ladder 1: roman letters shown beside the Devanagari');
        await page.click('#sa-ladder button[data-l="3"]');
        assert.equal(await page.isVisible('.sa-board .sa-a:first-child .sa-r'), false, 'ladder 3: Devanagari only');
        const conj = page.locator('.sa-a[data-dev="क्ष्या"]'); await conj.click();
        assert.match(await page.textContent('#sa-bd'), /क्ष्या = k \+ ṣ \+ yā/);
        assert.equal(await conj.locator('.sa-r').isVisible(), true, 'a tap reveals the roman letters');
        await conj.click();
        const rev = await page.evaluate(() => JSON.parse(localStorage.getItem('sa')!).rev);
        assert.equal(rev['क्ष्या'], 2, 'each reveal is counted');
        assert.match(await page.textContent('#sa-weak'), /क्ष्या/);
        assert.equal(await conj.evaluate((e: any) => e.classList.contains('weak')), true, 'a twice-revealed akṣara is marked');
        await page.reload();
        assert.equal(await page.$eval('#sa-board', (e: any) => e.classList.contains('l3')), true, 'the ladder step persists');
        await page.click('#sa-step'); await page.click('#sa-step');
        assert.equal(await page.$$eval('.sa-a.cur', (e: any[]) => e.length), 1, 'one akṣara is highlighted at a time');
        await page.click('#sa-drillbtn'); await page.waitForSelector('.sa-big');
        await page.click('#sa-show'); assert.equal(await page.isVisible('#sa-ans'), true);
        assert.deepEqual(outside, []);
        await ctx.close();
    } finally { await b.close(); }
});

test('Sanskrit: the step highlights one phoneme at a time inside an akṣara; full texts open by anchor and a verse goes to the board', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const { page, ctx, outside } = await open(b, '#sa.adya-1');
        await page.waitForSelector('#sa-board .sa-a');
        const seen: string[] = [];
        for (let i = 0; i < 4; i++) { await page.click('#sa-step'); seen.push(await page.$eval('#sa-board .ph.on', (e: any) => e.textContent)); }
        assert.deepEqual(seen, ['ś', 'ṛ', 'ṇ', 'u'], 'śṛ then ṇu, one sound per step');
        assert.equal(await page.$$eval('.sa-a.cur', (e: any[]) => e.length), 1);
        assert.match(await page.textContent('#sa-bd'), /ण.*u|u.*उ/);
        await page.goto(PAGE + '#sa.kali'); await page.reload(); await page.waitForSelector('#sa-board .sa-a');
        assert.equal(await page.$eval('[id="sa.kali"]', (e: any) => e.open), true, 'the full text opens from its anchor');
        const k = await page.textContent('[id="sa.kali"]');
        assert.match(k, /Mahākālī/); assert.match(k, /1008/); assert.match(k, /Wikisource/); assert.doesNotMatch(k, /She Who/);
        await page.click('[id="sa.kali.v1"] a[data-go]');
        await page.waitForFunction(() => location.hash === '#sa.kali.v1');
        assert.equal(await page.$eval('#sa-pick', (e: any) => e.value), 'kali.v1');
        assert.match(await page.textContent('#sa-meta'), /6\. Mahākālī/);
        await page.goto(PAGE + '#sa.adya'); await page.reload(); await page.waitForSelector('#sa-board .sa-a');
        const a = await page.textContent('[id="sa.adya"]');
        assert.match(a, /इति ब्रह्मयामले ब्रह्मनारदसंवादे/); assert.match(a, /CC BY-SA|sa\.wikisource\.org/);
        assert.deepEqual(outside, []);
        await ctx.close();
    } finally { await b.close(); }
});

test('classical voices: Kūkai under the Heart Sutra mantra, collapsed, with work, chapter, T-locus and SAT link; the not-sourced list is shown', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const { page, ctx, outside } = await open(b, '#heart.s3');
        const d = page.locator('[id="heart.s3-shingon"]');
        assert.equal(await d.evaluate((e: any) => e.open), false, 'collapsed by default');
        await d.locator('summary').click();
        const t = await d.textContent();
        assert.match(t!, /眞言不思議　觀誦無明除/); assert.match(t!, /空海（遍照金剛）『般若心經祕鍵/); assert.match(t!, /T57, 12b22–23/); assert.match(t!, /古典の原文/);
        assert.match(await d.locator('cite a').getAttribute('href') as string, /21dzk\.l\.u-tokyo\.ac\.jp\/SAT2018/);
        assert.match(await page.textContent('#bibliography') as string, /未収録 · Not sourced[\s\S]*白隠/);
        assert.deepEqual(outside, []);
        await ctx.close();
    } finally { await b.close(); }
});

test('the full Kannon-gyō opens from its anchor: 85 lines, the verse passage, a character popup', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const { page, ctx, outside } = await open(b, '#kannon-fumon.p56');
        await page.waitForFunction(() => document.querySelectorAll('.line').length === 85);
        assert.match(await page.textContent('#l56') as string, /世尊は妙相具わりたまえり/);
        assert.equal(await page.$$eval('[id^="kannon-fumon.s"]', (e: any[]) => e.filter((x) => x.tagName === 'SECTION').length), 4, 'four passages');
        await page.click('[id="kannon-fumon.p56.c0"]');
        assert.match(await page.textContent('#pop') as string, /せ/);
        assert.deepEqual(outside, []);
        await ctx.close();
    } finally { await b.close(); }
});

test('Sanskrit stays out of the meditate space', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const { page, ctx } = await open(b, '#zen.heart.p3'); await page.waitForSelector('#zen:not([hidden])');
        assert.equal(await page.evaluate(() => document.querySelector('#zen')!.querySelectorAll('.sa-a, #sanskrit, [lang="sa"]').length), 0);
        await ctx.close();
    } finally { await b.close(); }
});

test('meditate on a narrow phone: the passage sits inside the hanging scroll\'s paper, not over its edges, rollers or the room (390 and 360 wide)', T, async () => {
    const b = await pw.chromium.launch();
    try {
        for (const [w, h] of [[390, 844], [360, 800], [360, 640]]) {
            const { page, ctx } = await open(b, '#zen.heart.p2', w, h);
            await page.waitForSelector('#zen:not([hidden])');
            const g = await page.evaluate(() => {
                const r = (q: string) => document.querySelector(q)!.getBoundingClientRect();
                const bg = r('.zbg0'), tx = r('#zen-text'), k = bg.width / 900;
                // the scroll's paper in the 900x600 photograph (measured): x 388..500, y 125..297
                const paper = { l: bg.left + 388 * k, r: bg.left + 500 * k, t: bg.top + 125 * k, b: bg.top + 297 * k };
                return { tx: { l: tx.left, r: tx.right, t: tx.top, b: tx.bottom }, paper, vw: innerWidth, sw: document.documentElement.scrollWidth };
            });
            assert.ok(g.tx.l >= g.paper.l - 1 && g.tx.r <= g.paper.r + 1, `${w}x${h}: panel inside the paper horizontally ${JSON.stringify(g)}`);
            assert.ok(g.tx.t >= g.paper.t - 1 && g.tx.b <= g.paper.b + 1, `${w}x${h}: panel inside the paper vertically ${JSON.stringify(g)}`);
            assert.ok(g.tx.r - g.tx.l >= 170, `${w}x${h}: wide enough to read`);
            assert.ok(g.sw <= g.vw, 'no horizontal scroll');
            const fs = await page.$eval('.zchant', (e: any) => parseFloat(getComputedStyle(e).fontSize));
            assert.ok(fs >= 14, `font ${fs}`);
            await ctx.close();
        }
    } finally { await b.close(); }
});

// ─── 写経 shakyo: trace over the faint model with touch, pen or mouse; ink and progress stay in this browser; the finished sheet saves ───
const sk = req('../src/pages/shakyo.js'), SK_STROKES = req('../src/pages/strokes.json'), SK_SUTRAS = req('../src/pages/sutras.json');
const skChars = (id: string) => sk.charsOf(SK_SUTRAS.sutras.find((s: any) => s.id === id));
const skPts = (d: string, n = 10) => sk.resample(sk.parse(d), n);

async function skOpen(browser: any, hash: string, o: any = {}) {
    const ctx = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, hasTouch: !!o.touch, acceptDownloads: true });
    const page = await ctx.newPage(), outside: string[] = [];
    page.on('request', (r: any) => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url()); });
    if (o.seed) await page.addInitScript((s: any) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(s[0], JSON.stringify(s[1])); } }, o.seed);
    await page.goto(PAGE + hash); await page.waitForSelector('#shakyo:not([hidden])');
    const box = await page.locator('#sk-svg').boundingBox();
    const at = ([x, y]: number[]) => [box.x + x / 109 * box.width, box.y + y / 109 * box.height];
    return { ctx, page, outside, at };
}
async function skMouse(page: any, at: any, pts: number[][]) {
    await page.mouse.move(...at(pts[0])); await page.mouse.down();
    for (const p of pts.slice(1)) await page.mouse.move(...at(p));
    await page.mouse.up();
}
async function skTouch(cdp: any, at: any, pts: number[][]) {
    const tp = (p: number[]) => { const [x, y] = at(p); return [{ x, y }]; };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp(pts[0]) });
    for (const p of pts.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp(p) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('shakyo with a finger (Android touch): each stroke of 観 in order traces, the character is kept, the next one opens, a reload keeps the ink', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const i = skChars('heart').findIndex((c: any) => c.ch === '観');
        const { page, ctx, outside, at } = await skOpen(b, `#shakyo.heart.c${i}`, { touch: true });
        assert.match(await page.textContent('#sk-ch'), /観.*かん.*0 \/ 18 strokes/);
        assert.equal(await page.$$eval('#sk-model path', (e: any[]) => e.length), 18, 'the faint model is the 18 KanjiVG strokes');
        const cdp = await ctx.newCDPSession(page);
        for (const [k, d] of SK_STROKES.chars['観'].entries()) {
            await skTouch(cdp, at, skPts(d));
            if (k < 17) assert.match(await page.textContent('#sk-ch'), new RegExp(`${k + 1} / 18 strokes`), `stroke ${k + 1}`);
        }
        await page.waitForFunction((n: number) => location.hash === `#shakyo.heart.c${n}`, i + 1);
        assert.match(await page.textContent('#sk-at'), /1 traced/);
        await page.click('#sk-prev');
        assert.equal(await page.$$eval('#sk-ink polyline', (e: any[]) => e.length), 18, 'the ink is there when you go back');
        await page.reload(); await page.waitForSelector('#shakyo:not([hidden])');
        assert.equal(new URL(page.url()).hash, `#shakyo.heart.c${i}`);
        assert.equal(await page.$$eval('#sk-ink polyline', (e: any[]) => e.length), 18, 'kept in this browser across a reload');
        assert.equal(await page.$$eval('#sk-col .done', (e: any[]) => e.map((x) => x.textContent).join('')), '観', 'per-character progress in the column strip');
        assert.deepEqual(outside, [], 'no outside request');
        await ctx.close();
    } finally { await b.close(); }
});

test('shakyo with a mouse on a desktop: the hint shows the next stroke and where it starts; a stroke out of order is named; undo takes one back', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const i = skChars('heart').findIndex((c: any) => c.ch === '三');
        const { page, ctx, at } = await skOpen(b, `#shakyo.heart.c${i}`, { w: 1280, h: 800 });
        const s = SK_STROKES.chars['三'];
        await page.click('#sk-hint-b');
        assert.equal(await page.getAttribute('#sk-hint .sk-next', 'd'), s[0]);
        assert.equal(await page.textContent('#sk-hint .sk-num'), '1');
        await skMouse(page, at, skPts(s[2]));
        assert.match(await page.textContent('#sk-say'), /That is stroke 3; stroke 1 comes first/);
        assert.match(await page.textContent('#sk-ch'), /0 \/ 3 strokes/);
        await skMouse(page, at, skPts(s[0]));
        assert.equal(await page.getAttribute('#sk-hint .sk-next', 'd'), s[1], 'the hint moves on to stroke 2');
        await page.click('#sk-undo');
        assert.match(await page.textContent('#sk-ch'), /0 \/ 3 strokes/);
        await skMouse(page, at, [...skPts(s[0])].reverse());
        assert.match(await page.textContent('#sk-say'), /other way/, 'a reversed stroke passes and says so');
        const side = await page.evaluate(() => { const c = document.getElementById('sk-col')!.getBoundingClientRect(), p = document.getElementById('sk-svg')!.getBoundingClientRect(); return c.left >= p.right; });
        assert.ok(side, 'on a wide screen the column strip stands beside the paper');
        await ctx.close();
    } finally { await b.close(); }
});

test('shakyo with a stylus: while a pen is in use a resting palm (touch) draws nothing; the pen still traces', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const i = skChars('heart').findIndex((c: any) => c.ch === '一');
        const { page, ctx, at } = await skOpen(b, `#shakyo.heart.c${i}`, { touch: true, w: 800, h: 1100 });
        const cdp = await ctx.newCDPSession(page), one = skPts(SK_STROKES.chars['一'][0]);
        const pen = async (type: string, p: number[]) => { const [x, y] = at(p); await cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' }); };
        await pen('mousePressed', [90, 90]); await pen('mouseReleased', [90, 90]);   // the pen touches down once (a miss far off)
        await skTouch(cdp, at, one);                                                  // a palm drags across the stroke
        assert.match(await page.textContent('#sk-ch'), /0 \/ 1 strokes/, 'the palm did not trace');
        await pen('mousePressed', one[0]); for (const p of one.slice(1)) await pen('mouseMoved', p); await pen('mouseReleased', one.at(-1));
        await page.waitForFunction((n: number) => location.hash === `#shakyo.heart.c${n}`, i + 1);
        await ctx.close();
    } finally { await b.close(); }
});

test('shakyo, a finished sheet: the last character traced completes it, it carries the date, and it saves as an SVG file', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const chars = skChars('kannon'), last = chars.length - 1, ink: any = {}, done: any = {};
        chars.slice(0, last).forEach((c: any, k: number) => { ink[k] = SK_STROKES.chars[c.ch].map((d: string) => sk.pack(sk.parse(d))); done[k] = 1; });
        const { page, ctx, at } = await skOpen(b, `#shakyo.kannon.c${last}`, { w: 1280, h: 900, seed: ['shakyo:kannon', { at: last, ink, done }] });
        assert.match(await page.textContent('#sk-at'), new RegExp(`${last} traced`));
        for (const d of SK_STROKES.chars[chars[last].ch]) await skMouse(page, at, skPts(d));
        await page.waitForSelector('#sk-sheet:not([hidden])');
        const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
        assert.match(await page.textContent('#sk-sheet-at'), new RegExp(`Finished ${today}`));
        assert.equal(await page.$$eval('#sk-sheet-view svg > g > g[transform]', (e: any[]) => e.length), chars.length, 'every character on the sheet');
        const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#sk-save')]);
        assert.equal(dl.suggestedFilename(), `shakyo-kannon-${today}.svg`);
        const svg = req('node:fs').readFileSync(await dl.path(), 'utf8');
        assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/); assert.ok(svg.includes('>延</text>'));
        await page.click('#sk-new'); await page.click('#sk-new');                   // two taps: erasing a sheet is never one slip
        assert.match(await page.textContent('#sk-at'), /1 \/ \d+ · 0 traced/, 'a new sheet starts blank');
        await ctx.close();
    } finally { await b.close(); }
});

test('shakyo where KanjiVG has no strokes (a rare character of the Kannon-gyō): the font glyph is the model, any stroke is kept, 済 marks it done', T, async () => {
    const b = await pw.chromium.launch();
    try {
        const chars = skChars('kannon-fumon'), i = chars.findIndex((c: any) => SK_STROKES.missing.includes(c.ch));
        assert.ok(i >= 0, 'the long text uses one of the characters KanjiVG lacks');
        const { page, ctx, at } = await skOpen(b, `#shakyo.kannon-fumon.c${i}`);
        assert.equal(await page.textContent('#sk-model .sk-glyph'), chars[i].ch);
        assert.equal(await page.isVisible('#sk-free'), true);
        await skMouse(page, at, [[20, 20], [80, 80]]);
        assert.equal(await page.$$eval('#sk-ink polyline', (e: any[]) => e.length), 1);
        await page.click('#sk-free');
        await page.waitForFunction((n: number) => location.hash === `#shakyo.kannon-fumon.c${n}`, i + 1);
        assert.match(await page.textContent('#sk-at'), /1 traced/);
        await ctx.close();
    } finally { await b.close(); }
});

test('shakyo on narrow phones: a square paper inside the screen, no horizontal scroll, the header opens it and × returns to the line', T, async () => {
    const b = await pw.chromium.launch();
    try {
        for (const [w, h] of [[390, 844], [360, 640]]) {
            const { page, ctx } = await open(b, '#heart.p3', w, h);
            await page.click('#sk-open'); await page.waitForSelector('#shakyo:not([hidden])');
            const g = await page.evaluate(() => { const r = document.getElementById('sk-svg')!.getBoundingClientRect(); return { w: r.width, h: r.height, l: r.left, r: r.right, vw: innerWidth, sw: document.documentElement.scrollWidth, sk: document.getElementById('shakyo')!.scrollWidth }; });
            assert.ok(Math.abs(g.w - g.h) < 1 && g.w >= 250, `${w}x${h}: square and big enough ${JSON.stringify(g)}`);
            assert.ok(g.l >= 0 && g.r <= g.vw && g.sw <= g.vw && g.sk <= g.vw, `${w}x${h}: no horizontal scroll ${JSON.stringify(g)}`);
            assert.equal(await page.$eval('#sk-svg', (e: any) => getComputedStyle(e).touchAction), 'none', 'the paper keeps the finger from scrolling');
            await page.click('#sk-exit');
            assert.equal(await page.isHidden('#shakyo'), true);
            assert.match(new URL(page.url()).hash, /^#heart\.p\d+$/);
            await ctx.close();
        }
    } finally { await b.close(); }
});
