// Plays the real page in an installed Chrome: npm run test:browser
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const PHONE = { viewport: { width: 412, height: 780 }, hasTouch: true, isMobile: true };

let server;
let browser;
let site;

before(async () => {
  server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    const file = join(ROOT, normalize(pathname === '/' ? '/index.html' : pathname));
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'text/plain' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  site = `http://127.0.0.1:${server.address().port}`;
  // Playwright turns the back/forward cache off, but one of the tests is about it.
  browser = await chromium.launch({ channel: 'chrome', ignoreDefaultArgs: ['--disable-back-forward-cache'] });
});
after(async () => {
  await browser?.close();
  server?.close();
});

/** Opens the menu in a fresh profile. Uncaught errors on the page fail the test at the end. */
async function open(t, options = { viewport: { width: 1366, height: 768 } }) {
  const context = await browser.newContext({ locale: 'en-US', ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.goto(`${site}/?debug`);
  return page;
}

const playing = (page) => page.waitForFunction(() => window.klap.screen === 'play');
const strikes = (page) => page.evaluate(() => window.klap.game.stats.strikes);
const ranking = (page) => page.evaluate(() => window.klap.store.ranking(60).map((p) => [p.nick, p.score]));

async function start(page) {
  await page.fill('#nick', 'Ann');
  await page.click('#startForm .btn');
  await page.click('#intro .btn');
  await playing(page);
}

/** Runs out the clock and moves on to the intro of the round after `index`. */
async function nextIntro(page, index = 0) {
  await page.evaluate((i) => { window.klap.game.index = i; window.klap.game.time = 0.01; }, index);
  await page.click('#summary .btn');
  await page.waitForSelector('#intro[open]');
}

async function touch(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  return {
    down: (x, y) => send('touchStart', [{ x, y }]),
    move: (x, y) => send('touchMove', [{ x, y }]),
    up: () => send('touchEnd', []),
    async tap(x, y) { await this.down(x, y); await this.up(); },
  };
}

describe('the game in Chrome', { concurrency: 4 }, () => {
  test('all five rounds can be played to the end', async (t) => {
    const page = await open(t);
    await start(page);
    for (let i = 0; i < 4; i++) {
      await nextIntro(page, i);
      await page.click('#intro .btn');
      await playing(page);
    }
    await page.evaluate(() => { window.klap.game.time = 0.01; });
    await page.click('#summary .btn');
    await page.waitForSelector('#final[open]');
    assert.equal((await ranking(page)).length, 1);
  });

  test('a game restored by the Back button can still be finished', async (t) => {
    const page = await open(t);
    await page.evaluate(() => { window.samePage = true; });
    await start(page);
    await page.mouse.click(600, 400);
    await page.evaluate(() => { window.klap.game.score = 100; });
    await page.goto(`${site}/favicon.svg`);
    await page.evaluate(() => { history.back(); }).catch(() => {});
    await page.waitForSelector('#pause[open]');
    assert.equal(await page.evaluate(() => window.samePage), true, 'the page came from the back/forward cache');
    await page.evaluate(() => { window.klap.game.score = 250; });
    await page.click('#pause [value=quit]');
    await page.waitForSelector('#final[open]');
    assert.deepEqual(await ranking(page), [['Ann', 250]]);
    await page.reload();
    assert.deepEqual(await ranking(page), [['Ann', 250]]);
    assert.equal(await page.evaluate(() => window.klap.store.find('Ann').games), 1);
  });

  test('leaving between rounds keeps the score', async (t) => {
    const page = await open(t);
    await start(page);
    await page.evaluate(() => { window.klap.game.score = 5000; });
    await nextIntro(page);
    await page.reload();
    assert.deepEqual(await ranking(page), [['Ann', 5000]]);
  });

  test('switching the language in a second tab keeps the ranking', async (t) => {
    const page = await open(t);
    const other = await page.context().newPage();
    await other.goto(`${site}/?debug`);
    await page.evaluate(() => { window.klap.store.saveResult('Ann', 900, 5, 60); });
    await other.click('[data-language=pl]');
    await page.reload();
    assert.deepEqual(await ranking(page), [['Ann', 900]]);
    assert.equal(await page.textContent('#title'), 'KLAP!');
  });

  test('Space strikes after a pause made with the button', async (t) => {
    const page = await open(t);
    await start(page);
    await page.mouse.move(600, 400);
    await page.click('#pauseBtn');
    await page.click('#pause [value=resume]');
    await playing(page);
    await page.keyboard.press('Space');
    assert.equal(await strikes(page), 1);
  });

  test('a tap shows the whole strike, also after the finger is up', async (t) => {
    const page = await open(t, PHONE);
    await start(page);
    const finger = await touch(page);
    // The front swatter is drawn last, so its handle colour tells whether it is on the canvas.
    const handle = () => page.evaluate(() => new Promise((done) => {
      requestAnimationFrame(() => {
        const { view, pointer } = window.klap;
        const c = document.getElementById('stage');
        const { data } = c.getContext('2d').getImageData(0, Math.round((pointer.y + 200) * view.dpr), c.width, 1);
        let count = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i] === 31 && data[i + 1] === 107 && data[i + 2] === 143) count++;
        done(count);
      });
    }));
    assert.equal(await handle(), 0);
    await finger.tap(200, 300);
    assert.equal(await page.evaluate(() => window.klap.pointer.over), false);
    assert.ok(await handle() > 0);
    await page.waitForTimeout(400);
    assert.equal(await handle(), 0);
  });

  test('on a low landscape screen the canvas is not squeezed', async (t) => {
    const page = await open(t, { ...PHONE, viewport: { width: 780, height: 290 } });
    const [view, shown] = await page.evaluate(() => {
      const { width, height } = document.getElementById('stage').getBoundingClientRect();
      return [[window.klap.view.w, window.klap.view.h], [width, height]];
    });
    assert.deepEqual(view, shown);
  });

  test('the menu picture is redrawn when the phone was turned during a game', async (t) => {
    const page = await open(t, { ...PHONE, viewport: { width: 360, height: 740 } });
    await start(page);
    await page.setViewportSize({ width: 740, height: 360 });
    await page.click('#pauseBtn');
    await page.click('#pause [value=quit]');
    await page.click('#final [value=menu]');
    await page.waitForSelector('#heroArt'); // the dialog closes a moment before the menu appears
    const [drawn, shown] = await page.evaluate(() => {
      const c = document.getElementById('heroArt');
      return [c.width / c.height, c.clientWidth / c.clientHeight];
    });
    assert.ok(Math.abs(drawn - shown) < 0.02, `${drawn} vs ${shown}`);
  });

  test('at night a finger moves the torch and only a double tap strikes', async (t) => {
    const page = await open(t, PHONE);
    await start(page);
    await nextIntro(page, 3);
    assert.match(await page.textContent('#introRules'), /double tap/);
    await page.click('#intro .btn');
    await playing(page);
    const finger = await touch(page);
    const torch = () => page.evaluate(() => [window.klap.pointer.x, window.klap.pointer.y]);

    await finger.down(100, 300);
    await finger.move(250, 500);
    await finger.up();
    assert.deepEqual(await torch(), [250, 500]);
    assert.equal(await strikes(page), 0);
    assert.ok(await page.evaluate(() => window.klap.game.idle) > 0.05, 'moving the torch is still idling');

    await page.waitForTimeout(400);
    await finger.tap(200, 400);
    await finger.tap(204, 402);
    assert.equal(await strikes(page), 1);
  });

  test('idling costs 5 s, but a strike or a pause does not let it happen', async (t) => {
    const page = await open(t);
    await start(page);
    const state = () => page.evaluate(() => {
      const { time, idle, stats } = window.klap.game;
      return { time, idle, penalties: stats.timePenalties };
    });
    const idleFor = (s) => page.evaluate((v) => { window.klap.game.idle = v; }, s);

    const warning = () => page.evaluate(() => window.klap.fx.texts.some((w) => /^SWAT! \d$/.test(w.text)));
    await idleFor(6.99);
    await page.waitForFunction(() => window.klap.fx.texts.some((w) => w.text === 'SWAT! 3'));
    await page.mouse.click(600, 400);
    assert.ok((await state()).idle < 1);
    assert.equal(await warning(), false, 'a strike takes the warning off the screen');

    await idleFor(9);
    await page.click('#pauseBtn');
    const paused = await state();
    await page.waitForTimeout(1200);
    assert.deepEqual(await state(), paused);
    await page.click('#pause [value=resume]');

    await page.waitForFunction(() => window.klap.game.stats.timePenalties === 1);
    const after = await state();
    const lost = paused.time - after.time;
    assert.ok(lost > 5 && lost < 7.5, `${lost}`);
    assert.ok(after.idle < 1);
    assert.match(await page.textContent('#announcer'), /minus 5 seconds/);
  });

  test('at night a mouse still strikes with a single click', async (t) => {
    const page = await open(t);
    await start(page);
    await nextIntro(page, 3);
    assert.doesNotMatch(await page.textContent('#introRules'), /double tap/);
    await page.click('#intro .btn');
    await playing(page);
    await page.mouse.click(600, 400);
    assert.equal(await strikes(page), 1);
  });
});
