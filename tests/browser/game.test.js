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
/** Waits out the pause between strikes on the game clock, which runs slower than real time on a slow machine. */
async function canStrike(page) {
  const time = await page.evaluate(() => window.klap.game.time);
  await page.waitForFunction((t) => window.klap.game.time < t - 0.25, time);
}
const strikes = (page) => page.evaluate(() => window.klap.game.stats.strikes);
const ranking = (page) => page.evaluate(() => window.klap.store.ranking('full-60').map((p) => [p.nick, p.score]));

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
    /** Sends both events at once: waiting for a reply in between can take longer than a strike on a slow machine. */
    tap(x, y) { return Promise.all([this.down(x, y), this.up()]); },
  };
}

describe('the game in Chrome', { concurrency: 4 }, () => {
  test('all six rounds can be played to the end', async (t) => {
    const page = await open(t);
    await start(page);
    for (let i = 0; i < 5; i++) {
      await nextIntro(page, i);
      await page.click('#intro .btn');
      await playing(page);
    }
    await page.evaluate(() => { window.klap.game.time = 0.01; });
    await page.click('#summary .btn');
    await page.waitForSelector('#final[open]');
    assert.equal((await ranking(page)).length, 1);
  });

  test('the countdown shows 3, 2, 1 in a bit over a second', async (t) => {
    const page = await open(t);
    await page.evaluate(() => {
      window.counts = [];
      const { fx } = window.klap;
      const word = fx.word.bind(fx);
      fx.word = (text, ...rest) => {
        window.counts.push({ text, onScreen: fx.texts.map((w) => w.text), at: performance.now() });
        word(text, ...rest);
      };
    });
    await start(page);
    const counts = (await page.evaluate(() => window.counts)).slice(0, 4);
    assert.deepEqual(counts.map((c) => c.text), ['3', '2', '1', 'SWAT!']);
    assert.ok(counts.every((c) => c.onScreen.length === 0), 'the numbers do not overlap');
    // A slow machine can only make it longer, because the game clock never runs ahead of real time.
    assert.ok(counts[3].at - counts[0].at > 1000);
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

  test('a quick game is one round, then the result, with its own ranking', async (t) => {
    const page = await open(t);
    await page.check('[name=mode][value=quick]', { force: true });
    await page.selectOption('#quickRound', 'garden');
    await start(page);
    assert.equal(await page.evaluate(() => window.klap.round.scene), 'garden');
    await page.evaluate(() => { window.klap.game.score = 700; window.klap.game.time = 0.01; });
    await page.waitForSelector('#final[open]');
    assert.deepEqual(await ranking(page), []);
    assert.deepEqual(await page.evaluate(() => window.klap.store.ranking('garden-60').map((p) => p.score)), [700]);
    await page.click('#final [value=menu]');
    await page.waitForSelector('#board li'); // the dialog closes a moment before the menu appears
    assert.match(await page.textContent('#boardTitle'), /Meadow/);
    assert.match(await page.textContent('#board'), /700/);
  });

  test('the daily challenge follows the calendar, and the menu keeps up after midnight', async (t) => {
    const page = await open(t);
    await page.clock.setFixedTime(new Date(2026, 11, 29, 23, 59));
    await page.check('[name=mode][value=daily]', { force: true });
    assert.equal(await page.isVisible('#duration'), false);
    const lead = await page.textContent('#lead');
    await page.clock.setFixedTime(new Date(2026, 11, 30, 0, 1));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    assert.notEqual(await page.textContent('#lead'), lead);
    await page.fill('#nick', 'Ann');
    await page.click('#startForm .btn');
    assert.equal(await page.evaluate(() => window.klap.game.board), 'daily-2026-12-30');
  });

  test('typing in the list of rounds picks one and leaves the sound on', async (t) => {
    const page = await open(t);
    await page.check('[name=mode][value=quick]', { force: true });
    await page.focus('#quickRound');
    await page.keyboard.press('s');
    assert.equal(await page.inputValue('#quickRound'), 'servers');
    assert.equal(await page.getAttribute('[data-act=mute]', 'aria-pressed'), 'false');
  });

  test('a daily challenge does not announce a bug that it keeps away', async (t) => {
    const page = await open(t);
    const rules = async (day) => {
      await page.clock.setFixedTime(new Date(2027, 0, day, 12));
      await page.reload();
      await page.check('[name=mode][value=daily]', { force: true });
      await page.fill('#nick', 'Ann');
      await page.click('#startForm .btn');
      return page.textContent('#introRules');
    };
    assert.doesNotMatch(await rules(10), /horsefly/); // only golden flies in the server room
    assert.match(await rules(15), /horsefly/); // large flies in the server room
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
    await page.evaluate(() => { window.klap.store.saveResult('Ann', 900, 5, 'full-60'); });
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
    // Every frame is recorded in the page, because on a slow machine the strike can end before a call from here gets in.
    await page.evaluate(() => {
      window.swatterFrames = [];
      const c = document.getElementById('stage');
      const look = () => {
        const { view, pointer } = window.klap;
        const { data } = c.getContext('2d').getImageData(0, Math.round((pointer.y + 200) * view.dpr), c.width, 1);
        let handle = 0;
        for (let k = 0; k < data.length; k += 4) if (data[k] === 31 && data[k + 1] === 107 && data[k + 2] === 143) handle++;
        window.swatterFrames.push({ handle, over: pointer.over });
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    const gone = () => page.waitForFunction(() => window.swatterFrames.at(-1)?.handle === 0);
    await gone();
    await finger.tap(200, 300);
    // Two frames in a row, so that the second one was surely drawn after the finger went up.
    await page.waitForFunction(() => window.swatterFrames.some((f, k, all) => k > 0 && f.handle > 0 && !f.over && !all[k - 1].over));
    await gone();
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

  test('the background is painted once after a series of window size changes', async (t) => {
    const page = await open(t);
    await page.evaluate(async () => {
      const { SCENES } = await import('/js/scenes.js');
      const { paint } = SCENES.kitchen;
      window.painted = [];
      SCENES.kitchen.paint = (c, w, h, ...rest) => { window.painted.push([w, h]); paint(c, w, h, ...rest); };
    });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300); // the repaint after the fonts have loaded
    await page.evaluate(() => { window.painted = []; });
    // The events alone: real resizes from here could be further apart than the delay on a slow machine.
    await page.evaluate(() => { for (let k = 0; k < 10; k++) window.dispatchEvent(new Event('resize')); });
    await page.waitForFunction(() => window.painted.length > 0);
    await page.waitForTimeout(300);
    assert.deepEqual(await page.evaluate(() => window.painted), [[1366, 768]]);
    await page.setViewportSize({ width: 900, height: 700 });
    await page.waitForFunction(() => window.painted.at(-1).join() === '900,700');
  });

  test('a second tab does not end a game that goes on in the first one', async (t) => {
    const page = await open(t);
    await start(page);
    await page.evaluate(() => {
      window.klap.game.score = 900;
      window.klap.game.stats.strikes = 1;
      window.dispatchEvent(new Event('pagehide')); // what a hidden tab does too
    });
    const other = await page.context().newPage();
    await other.goto(`${site}/?debug`);
    assert.deepEqual(await ranking(other), [['Ann', 900]]);
    await page.evaluate(() => { window.klap.game.score = 700; });
    await page.bringToFront();
    if (await page.evaluate(() => window.klap.screen === 'play')) await page.click('#pauseBtn');
    await page.click('#pause [value=quit]');
    await other.reload();
    assert.deepEqual(await ranking(other), [['Ann', 700]]);
    assert.equal(await other.evaluate(() => window.klap.store.find('Ann').games), 1);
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
    await Promise.all([finger.tap(200, 400), finger.tap(204, 402)]);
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

  /** Keeps the scene empty apart from one bug that stands still in the given spot. */
  const only = (page, type, size, x, y) => page.evaluate((b) => {
    const { world } = window.klap;
    world.round = { ...world.round, startle: 0, nerves: 0, shieldChance: 0 };
    world.hideouts = [];
    world.pending = [];
    world.specialIn = 99;
    world.bugs = [];
    Object.assign(world.spawn(b.type), { size: b.size, x: b.x, y: b.y, z: 0, state: 'idle', timer: 99, stay: 99 });
  }, { type, size, x, y });

  test('special bugs: gold and clock flies pay at once, a horsefly on the second strike', async (t) => {
    const page = await open(t);
    await start(page);
    await nextIntro(page, 2); // the server room has all three
    await page.click('#intro .btn');
    await playing(page);
    const state = () => page.evaluate(() => {
      const { score, time, misses, stats } = window.klap.game;
      return { score, time, misses, specials: stats.specials };
    });
    const strikeAt = async (x, y) => { await canStrike(page); await page.mouse.click(x, y); };

    await only(page, 'gold', 'S', 600, 400);
    await strikeAt(600, 400);
    assert.equal((await state()).score, 100);

    await only(page, 'clock', 'M', 600, 400);
    const { time } = await state();
    await strikeAt(600, 400);
    const after = await state();
    assert.equal(after.score, 120);
    assert.ok(after.time > time, `${time} to ${after.time}`);

    await only(page, 'horsefly', 'L', 600, 400);
    await strikeAt(600, 400);
    assert.deepEqual([(await state()).score, (await state()).misses], [120, 0]);
    await page.evaluate(() => Object.assign(window.klap.world.bugs[0], { x: 600, y: 400, z: 0, state: 'idle', timer: 99 }));
    await strikeAt(600, 400);
    assert.deepEqual([(await state()).score, (await state()).specials], [200, 3]);
  });

  test('from inside the monitor the bugs show their bellies, also when they are dead', async (t) => {
    const page = await open(t);
    const prices = () => page.evaluate(() => [...document.querySelectorAll('#prices canvas')].map((c) => c.toDataURL()));
    const backs = await prices();
    await page.check('[name=side][value=inside]', { force: true });
    const bellies = await prices();
    assert.ok(bellies.length > 0 && bellies.every((image, i) => image !== backs[i]), 'the price list shows the same side as the game');
    await start(page);
    await only(page, 'fly', 'M', 600, 400);
    await page.evaluate(() => { Math.random = () => 0.25; }); // the bug drops instead of sticking to the glass
    await page.mouse.click(600, 400);
    const killed = () => page.evaluate(() => {
      const { stats } = window.klap.game;
      const { falling, decals } = window.klap.fx;
      return { flies: stats.flies, marks: decals.length, bellies: falling.map((f) => f.bug.belly) };
    });
    assert.deepEqual(await killed(), { flies: 1, marks: 1, bellies: [true] });
    await page.keyboard.press('m');
    await only(page, 'fly', 'M', 200, 600);
    await page.waitForFunction(() => window.klap.world.bugs[0].belly === false);
  });

  test('from inside the monitor the shadows fall behind the marks on the glass', async (t) => {
    const page = await open(t);
    await page.check('[name=side][value=inside]', { force: true });
    await start(page);
    await only(page, 'fly', 'M', 600, 400);
    const red = await page.evaluate(async () => {
      const { world, view, fx } = window.klap;
      const [bug] = world.bugs;
      const mark = { x: bug.x + 20 * view.u, y: bug.y + 42 * view.u }; // in the shadow, but not under the legs
      const image = new OffscreenCanvas(8, 8);
      const c = image.getContext('2d');
      c.fillStyle = '#f00';
      c.fillRect(0, 0, 8, 8);
      fx.decals = [{ image, size: 8, ...mark, age: -99, fade: 0 }];
      fx.texts = [];
      await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
      return document.getElementById('stage').getContext('2d').getImageData(mark.x * view.dpr, mark.y * view.dpr, 1, 1).data[0];
    });
    assert.ok(red > 250, `red ${red}`);
  });

  test('from below, protected bugs keep their colours', async (t) => {
    const page = await open(t);
    /** Share of the bug's pixels that pass for the given colour. */
    const share = (type, colour) => page.evaluate(async ([type, colour]) => {
      const { drawBugAt } = await import('/js/bugs-art.js');
      const is = {
        red: (r, g, b) => r > 150 && g < 110 && b < 90,
        yellow: (r, g, b) => r > 200 && g > 130 && b < 70,
      }[colour];
      const c = new OffscreenCanvas(200, 200).getContext('2d');
      drawBugAt(c, { type, size: 'M', state: 'walk', z: 0, phase: 1, wing: 0, hitsLeft: 1, belly: true }, 100, 100, 40, 0);
      const { data } = c.getImageData(0, 0, 200, 200);
      let all = 0;
      let match = 0;
      for (let k = 0; k < data.length; k += 4) {
        if (data[k + 3] < 200) continue;
        all++;
        if (is(data[k], data[k + 1], data[k + 2])) match++;
      }
      return match / all;
    }, [type, colour]);
    assert.ok(await share('ladybug', 'red') > 0.25);
    assert.ok(await share('fly', 'red') < 0.1);
    assert.ok(await share('wasp', 'yellow') > 0.15);
    assert.ok(await share('bee', 'yellow') > 0.15);
    assert.ok(await share('fly', 'yellow') < 0.02);
  });

  test('a clock fly that completes a combo announces both bonuses', async (t) => {
    const page = await open(t);
    await start(page);
    await only(page, 'clock', 'M', 600, 400);
    await page.evaluate(() => {
      const { game, world } = window.klap;
      game.streak = 2;
      Object.assign(world.spawn('fly'), { x: 610, y: 410, z: 0, state: 'idle', timer: 99 });
    });
    await page.mouse.click(600, 400);
    assert.equal(await page.textContent('#announcer'), 'Clock fly, plus 5 seconds. Combo, plus 15 seconds');
  });

  test('the price list fits its label on the smallest phones', async (t) => {
    for (const locale of ['en-US', 'pl-PL']) {
      const page = await open(t, { ...PHONE, locale });
      for (const width of [320, 340, 360, 374, 375]) {
        await page.setViewportSize({ width, height: 700 });
        const spare = await page.evaluate(() => {
          const table = document.querySelector('.prices');
          const label = table.parentElement;
          const { paddingRight, borderRightWidth } = getComputedStyle(label);
          const inner = label.getBoundingClientRect().right - parseFloat(paddingRight) - parseFloat(borderRightWidth);
          return inner - table.getBoundingClientRect().right;
        });
        assert.ok(spare > -0.5, `${locale}, ${width} px: ${spare}`);
      }
    }
  });

  test('on a laptop the Play button is visible without scrolling', async (t) => {
    const page = await open(t, { viewport: { width: 1280, height: 640 } });
    const { y, height } = await page.locator('#startForm .nick-row .btn').boundingBox();
    assert.ok(y + height < 640, `the button ends at ${y + height}`);
  });

  test('the menu links to the issues and the source code, in a new tab', async (t) => {
    const page = await open(t, { ...PHONE, viewport: { width: 320, height: 640 } });
    const repo = 'https://github.com/olekstomek/fly-swatting';
    for (const [language, names] of [
      ['en', ['Report a problem (GitHub Issues)', 'Source code (GitHub)']],
      ['pl', ['Zgłoś problem (GitHub Issues)', 'Kod źródłowy (GitHub)']],
    ]) {
      await page.click(`[data-language=${language}]`);
      const links = await page.$$eval('.links a', (all) => all.map((a) => ({
        name: a.textContent, href: a.href, target: a.target, fits: a.scrollWidth <= a.clientWidth, height: a.offsetHeight,
      })));
      assert.deepEqual(links.map((l) => l.name), names);
      assert.deepEqual(links.map((l) => l.href), [`${repo}/issues`, repo]);
      for (const l of links) assert.ok(l.target === '_blank' && l.fits && l.height >= 44, JSON.stringify(l));
    }
  });

  test('the queen falls, and the time left turns into points', async (t) => {
    const page = await open(t);
    await page.check('[name=mode][value=quick]', { force: true });
    await page.selectOption('#quickRound', 'dump');
    await start(page);
    await only(page, 'queen', 'XL', 600, 400);
    await page.evaluate(() => { window.klap.world.bugs[0].hitsLeft = 1; });
    await page.mouse.click(600, 400);
    const { score, time } = await page.evaluate(() => window.klap.game);
    assert.equal(score, 500 + Math.ceil(time) * 10);
    const words = await page.evaluate(() => window.klap.fx.texts.map((w) => w.text));
    assert.deepEqual(words, [
      'THE QUEEN IS DOWN!', 'for the queen: +500', `time left: +${Math.ceil(time) * 10}`,
      'New: First blood', 'New: Regicide (swatter: golden)',
    ]);
    await page.waitForSelector('#final[open]');
    assert.match(await page.textContent('#finalRounds'), /The queendefeated/);
  });

  test('the shield of the queen changes neither the misses nor the accuracy, a strike at her hideout is a miss', async (t) => {
    const page = await open(t);
    await page.check('[name=mode][value=quick]', { force: true });
    await page.selectOption('#quickRound', 'dump');
    await start(page);
    const strikeQueen = async (change) => {
      await only(page, 'queen', 'XL', 600, 400);
      await page.evaluate(change);
      await canStrike(page);
      await page.mouse.click(600, 400);
      return page.evaluate(() => {
        const { game, world, fx } = window.klap;
        const { hits, strikes } = game.stats;
        return { misses: game.misses, hits, strikes, left: world.bugs[0].hitsLeft, words: fx.texts.map((w) => w.text) };
      });
    };
    const onShield = await strikeQueen(() => { window.klap.world.round.shieldChance = 1; window.klap.game.misses = 1; });
    assert.deepEqual([onShield.misses, onShield.hits, onShield.strikes, onShield.left], [1, 0, 0, 12]);
    assert.ok(onShield.words.some((w) => ['BLOCKED!', 'SHIELD!'].includes(w)), onShield.words.join());
    const hidden = await strikeQueen(() => { window.klap.world.hideouts = [{ x: 600, y: 400, r: 120 }]; });
    assert.deepEqual([hidden.misses, hidden.hits, hidden.strikes, hidden.left], [2, 0, 1, 12]);
    assert.ok(hidden.words.some((w) => ['SAFE HERE!', 'HIDDEN!'].includes(w)), hidden.words.join());
    await strikeQueen(() => { window.klap.world.hideouts = [{ x: 600, y: 400, r: 120 }]; });
    await page.evaluate(() => { window.klap.game.time = 0.01; });
    await page.waitForSelector('#final[open]');
    const summary = await page.textContent('#finalRounds');
    assert.match(summary, /Strikes on her shield1Strikes at her hideout2/);
    const { scrollHeight, clientHeight } = await page.evaluate(() => {
      const { scrollHeight, clientHeight } = document.querySelector('#final');
      return { scrollHeight, clientHeight };
    });
    assert.ok(scrollHeight <= clientHeight, `the buttons need scrolling: ${scrollHeight} > ${clientHeight}`);
  });

  test('the words for the shield and for a parcel under the same strike do not overlap', async (t) => {
    const page = await open(t);
    await page.check('[name=mode][value=quick]', { force: true });
    await page.selectOption('#quickRound', 'dump');
    await start(page);
    await only(page, 'queen', 'XL', 600, 400);
    await page.evaluate(() => {
      window.klap.world.round.shieldChance = 1;
      window.klap.world.parcel = { type: 'electric', x: 600, y: 400, r: 30, left: 5 };
    });
    await page.mouse.click(600, 400);
    const { words, stats, u } = await page.evaluate(() => {
      const { fx, game, view } = window.klap;
      return { words: fx.texts.map(({ text, y, size }) => ({ text, y, size })), stats: game.stats, u: view.u };
    });
    const shield = words.find((w) => ['BLOCKED!', 'SHIELD!'].includes(w.text));
    const parcel = words.find((w) => w.text === 'POWER!');
    assert.ok(parcel.y - shield.y > ((parcel.size + shield.size) / 2) * u, JSON.stringify(words));
    assert.deepEqual([stats.strikes, stats.hits, stats.shield], [1, 1, 1]); // the parcel makes it a hit
  });

  test('a wasp under the last strike costs its own points, not those for the queen', async (t) => {
    const page = await open(t);
    await page.check('[name=mode][value=quick]', { force: true });
    await page.selectOption('#quickRound', 'dump');
    await start(page);
    await only(page, 'queen', 'XL', 600, 400);
    await page.evaluate(() => {
      const { world } = window.klap;
      world.bugs[0].hitsLeft = 1;
      Object.assign(world.spawn('wasp'), { size: 'S', x: 610, y: 410, z: 0, state: 'idle', timer: 99 });
    });
    await page.mouse.click(600, 400);
    const { score, time } = await page.evaluate(() => window.klap.game);
    assert.equal(score, 480 + Math.ceil(time) * 10);
    const said = await page.textContent('#announcer');
    assert.match(said, /for the queen: \+500\. other bugs: \u221220\. time left/);
  });

  test('when the time runs out the queen gets away', async (t) => {
    const page = await open(t);
    await page.check('[name=mode][value=quick]', { force: true });
    await page.selectOption('#quickRound', 'dump');
    await start(page);
    await page.evaluate(() => { window.klap.game.time = 0.01; });
    await page.waitForSelector('#final[open]');
    assert.match(await page.textContent('#finalRounds'), /The queen12 hits short/);
  });

  test('a parcel starts an upgrade and does not count as a miss', async (t) => {
    const page = await open(t);
    await start(page);
    await only(page, 'fly', 'S', 100, 700);
    await page.evaluate(() => {
      window.klap.game.misses = 2;
      window.klap.world.parcel = { type: 'electric', x: 600, y: 400, r: 30, left: 5 };
    });
    await page.mouse.click(600, 400);
    const { misses, penalties, active } = await page.evaluate(() => {
      const { game, world } = window.klap;
      return { misses: game.misses, penalties: game.stats.timePenalties, active: Object.keys(world.active) };
    });
    assert.deepEqual([misses, penalties, active], [2, 0, ['electric']]);
  });

  test('an achievement unlocks a swatter, which can be chosen and stays chosen', async (t) => {
    const page = await open(t);
    assert.match(await page.textContent('#trophiesBtn'), /0 of 15/);
    await page.evaluate(() => window.klap.store.addProgress({ flies: 99 }));
    await start(page);
    await only(page, 'fly', 'S', 600, 400);
    await page.mouse.click(600, 400);
    assert.match(await page.textContent('#achieved'), /Hundred \(swatter: slipper\)/);
    await page.keyboard.press('Escape');
    await page.click('#pause [value=quit]');
    await page.click('#final [value=menu]');
    await page.click('#trophiesBtn');
    assert.equal(await page.locator('[name=swatter]:enabled').count(), 2);
    // Clicks the card as a player does. A forced click on the hidden input would not wait until the dialog stops moving.
    await page.click('#swatterList label:has([value=slipper])');
    await page.reload();
    await page.click('#trophiesBtn');
    assert.ok(await page.isChecked('[name=swatter][value=slipper]'));
  });

  test('the final dialog lists what the game unlocked', async (t) => {
    const page = await open(t);
    await page.check('[name=mode][value=quick]', { force: true });
    await start(page);
    await page.evaluate(() => { window.klap.game.score = -50; window.klap.game.time = 0.01; });
    await page.waitForSelector('#final[open]');
    assert.equal(await page.textContent('#finalNew'), 'New: In the red');
  });

  test('the summary lists what its round unlocked, even in the last moment', async (t) => {
    const page = await open(t);
    await start(page);
    await only(page, 'fly', 'S', 600, 400);
    await page.evaluate(() => {
      window.klap.game.stats.combos = 4; // counted when the round ends
      const options = { button: 0, clientX: 600, clientY: 400 };
      document.querySelector('#stage').dispatchEvent(new PointerEvent('pointerdown', options));
      window.klap.game.time = 0.001;
    });
    await page.waitForSelector('#summary[open]');
    assert.equal(await page.textContent('#summaryNew'), 'New: First blood, On a roll');
    assert.ok(await page.isVisible('#summaryNew'));
    await page.click('#summary .btn');
    await page.click('#intro .btn');
    await playing(page);
    await page.evaluate(() => { window.klap.game.time = 0.01; });
    await page.waitForSelector('#summary[open]');
    assert.ok(await page.isHidden('#summaryNew')); // nothing new in the second round
  });

  test('a damaged choice of the swatter does not stop the game from starting', async (t) => {
    const page = await open(t);
    await page.evaluate(() => window.klap.store.saveSettings({ swatter: 'toString' }));
    await page.reload();
    await page.click('#trophiesBtn');
    assert.ok(await page.isChecked('[name=swatter][value=classic]'));
  });

  test('a raised solid swatter lets the player see what is under it', async (t) => {
    const page = await open(t);
    const opaque = await page.evaluate(async () => {
      const { Swatter } = await import('/js/swatter.js');
      const cfg = { w: 150, h: 172, color: '#c8321d' };
      const count = (style, side) => {
        const c = new OffscreenCanvas(400, 400).getContext('2d');
        const { angle } = Swatter.head(cfg, 1, side);
        c.translate(200, 200);
        c.rotate(-angle); // the head comes out upright
        new Swatter().draw(c, 0, 0, cfg, 1, side, style);
        // The middle of the head, without the outline
        const { data } = c.getImageData(200 - cfg.w * 0.3, 200 - cfg.h * 0.39, cfg.w * 0.6, cfg.h * 0.78);
        return data.filter((v, i) => i % 4 === 3 && v === 255).length;
      };
      return ['slipper', 'pan', 'newspaper'].flatMap((style) => ['front', 'inside'].map((side) => [style, side, count(style, side)]));
    });
    assert.deepEqual(opaque.filter(([, , n]) => n > 0), []);
  });

  test('the combo bonus in the HUD shrinks after every combo', async (t) => {
    const page = await open(t);
    await start(page);
    const label = () => page.textContent('#hudComboLabel');
    assert.equal(await label(), 'Combo +15 s');
    await page.evaluate(() => { window.klap.game.stats.combos = 1; });
    await page.mouse.click(600, 400);
    assert.equal(await label(), 'Combo +10 s');
  });

  test('hits vibrate on a phone until the player turns it off', async (t) => {
    const page = await open(t, PHONE);
    await page.evaluate(() => {
      window.buzzes = [];
      navigator.vibrate = (p) => window.buzzes.push(p);
    });
    const hit = async () => {
      await only(page, 'fly', 'M', 200, 400);
      await canStrike(page);
      await page.touchscreen.tap(200, 400);
      return page.evaluate(() => window.buzzes.length);
    };
    await start(page);
    assert.equal(await hit(), 1);
    await page.click('#pauseBtn');
    await page.click('#pause [data-vibration]');
    await page.click('#pause [value=resume]');
    await playing(page);
    assert.equal(await hit(), 1);
    await page.reload();
    assert.equal(await page.isChecked('#menu [data-vibration] input'), false);
  });

  test('the vibration switch is hidden on a computer', async (t) => {
    const page = await open(t);
    assert.equal(await page.isVisible('#menu [data-vibration]'), false);
  });

  test('the keyboard shortcuts are listed on a computer, also in a narrow window, but not on a phone', async (t) => {
    const computer = await open(t, { viewport: PHONE.viewport });
    assert.equal(await computer.isVisible('.keys'), true);
    const phone = await open(t, PHONE);
    assert.equal(await phone.isVisible('.keys'), false);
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
