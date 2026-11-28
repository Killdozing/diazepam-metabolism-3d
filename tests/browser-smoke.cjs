const assert = require('node:assert/strict');
const { promises: fs } = require('node:fs');
const { createServer } = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function main() {
  const distribution = await fs.readFile(path.join(__dirname, '../index.html'));
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'diazepam-atlas-'));
  const server = createServer((req, res) => {
    if (!['/', '/index.html'].includes(req.url)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(distribution);
  });
  let browser;
  try {
    await new Promise((resolve, reject) =>
      server.once('error', reject).listen(0, '127.0.0.1', resolve)
    );
    browser = await chromium.launch({
      executablePath: process.env.BROWSER_EXECUTABLE,
      args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    const online = await browser.newContext({ acceptDownloads: true });
    const hosted = await online.newPage();
    await hosted.goto('http://127.0.0.1:' + server.address().port + '/');
    const waiting = hosted.waitForEvent('download');
    await hosted.getByRole('link', { name: 'Download HTML' }).click();
    const download = await waiting;
    assert.equal(download.suggestedFilename(), 'diazepam-metabolism-offline.html');
    const file = path.join(temp, download.suggestedFilename());
    await download.saveAs(file);
    assert.deepEqual(await fs.readFile(file), distribution);
    await online.close();

    // This is the first opening in a fresh, offline context, with no HTTP cache.
    const ctx = await browser.newContext({
      offline: true,
      viewport: { width: 1440, height: 960 },
      deviceScaleFactor: 2,
    });
    const requests = [],
      errors = [];
    ctx.on('request', (req) => {
      if (/^https?:/.test(req.url())) requests.push(req.url());
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto(pathToFileURL(file).href);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('#plot').getAttribute('data-mode'), '3d');
    assert.equal(await page.locator('#localBadge').isVisible(), true);
    assert.equal(await page.locator('#download').isVisible(), false);
    assert.equal(await page.locator('.map-node').count(), 6);
    assert.equal(await page.locator('#routes g[data-from]').count(), 6);
    assert.equal(
      await page.locator('#routes g[data-from="Diazepam"][data-to="Oxazepam"]').count(),
      0
    );
    assert.equal(await page.locator('#routes path[stroke-dasharray]').count(), 1);
    assert.equal(await page.locator('#comparisonBody tr').count(), 4);
    assert.equal(await page.locator('#sourceList li').count(), 7);
    assert.ok(await page.evaluate(() => [...document.fonts].every((f) => f.status === 'loaded')));

    async function checkArrows() {
      const issues = await page.evaluate(() => {
        const box = document.querySelector('#plot').getBoundingClientRect();
        const orb = (name) =>
          document
            .querySelector('[data-compound="' + name + '"] .node-orb')
            .getBoundingClientRect();
        const distance = (p, r) =>
          Math.hypot(box.x + p.x - r.x - r.width / 2, box.y + p.y - r.y - r.height / 2);
        return [...document.querySelectorAll('#routes g[data-from]')].flatMap((g) => {
          const line = g.querySelector('path'),
            a = orb(g.dataset.from),
            b = orb(g.dataset.to);
          const first = line.getPointAtLength(0),
            last = line.getPointAtLength(line.getTotalLength());
          const src = distance(first, a) - a.width / 2,
            dst = distance(last, b) - b.width / 2;
          return src >= 2 && src < 17 && dst >= 2 && dst < 17 && line.hasAttribute('marker-end')
            ? []
            : [g.dataset.from + ' to ' + g.dataset.to];
        });
      });
      assert.deepEqual(issues, []);
    }
    await checkArrows();
    const selected = page.getByRole('button', { name: 'Inspect Diazepam', exact: true });
    const center = () => selected.locator('.node-orb').boundingBox();
    const start = await center();
    await page.locator('#plot').focus();
    await page.keyboard.press('ArrowRight');
    assert.notEqual((await center()).x, start.x);
    await page.locator('#zoomIn').click();
    await checkArrows();
    await page.locator('#fit').click();
    assert.ok(Math.abs((await center()).x - start.x) < 1);
    const plot = await page.locator('#plot').boundingBox();
    await page.mouse.move(plot.x + plot.width * 0.5, plot.y + 12);
    await page.mouse.down();
    await page.mouse.move(plot.x + plot.width * 0.5 + 46, plot.y + 30);
    await page.mouse.up();
    assert.notEqual((await center()).x, start.x);
    await page.locator('#fit').click();
    await page.getByRole('button', { name: 'Inspect Temazepam', exact: true }).click();
    assert.equal(await page.locator('#compoundName').textContent(), 'Temazepam');
    assert.match(await page.locator('#formation').innerText(), /CYP3A4/);
    assert.match(await page.locator('#elimination').innerText(), /minor route/);
    assert.match(await page.locator('#elimination').innerText(), /major route.*UGTs/);
    await page.locator('#elimination button').filter({ hasText: 'Oxazepam' }).click();
    assert.equal(await page.locator('#formation button').count(), 2);
    await page.selectOption('#compoundSelect', 'Oxazepam glucuronide');
    assert.equal(await page.locator('#activity').innerText(), 'Inactive');
    assert.match(await page.locator('#elimination').innerText(), /urinary excretion/i);

    const stage = () =>
      page.locator('[data-stage][aria-pressed="true"]').getAttribute('data-stage');
    await page.locator('[data-stage="0"]').click();
    await page.clock.install();
    await page.locator('#play').click();
    assert.equal(await stage(), '1');
    await page.clock.fastForward(2000);
    await page.locator('#play').click();
    await page.clock.fastForward(20000);
    assert.equal(await stage(), '1');
    await page.locator('#play').click();
    await page.clock.fastForward(7100);
    assert.equal(await stage(), '2');
    await page.clock.fastForward(9100);
    assert.equal(await stage(), '3');
    await page.clock.fastForward(9100);
    assert.equal(await page.locator('#play').innerText(), 'Replay guide');
    await page.locator('#play').click();
    assert.equal(await stage(), '1');
    await page.locator('[data-stage="0"]').click();
    await page.clock.fastForward(20000);
    assert.equal(await stage(), '0');
    await page.getByRole('button', { name: '2D', exact: true }).click();
    assert.equal(await page.locator('#plot').getAttribute('data-mode'), '2d');
    await checkArrows();

    await page.getByRole('button', { name: 'Diazepam', exact: true }).click();
    assert.match(await page.locator('.quiz-feedback').textContent(), /Oxazepam/);
    await page.getByRole('button', { name: 'Next question' }).click();
    await page.getByRole('button', { name: 'Direct glucuronidation', exact: true }).click();
    await page.getByRole('button', { name: 'Next question' }).click();
    await page
      .getByRole('button', { name: 'Elimination half-life after a single oxazepam dose' })
      .click();
    await page.getByRole('button', { name: 'See result' }).click();
    assert.match(await page.locator('#quiz').innerText(), /2 of 3/);
    await page.getByRole('button', { name: 'Try again' }).click();
    assert.equal(await page.locator('#questionCount').textContent(), '1 / 3');
    await page.locator('#allRoutes > summary').click();
    await page.locator('#routeList a').first().click();
    assert.equal(await page.locator('#references').getAttribute('open'), '');
    assert.match(page.url(), /#source-fda2023$/);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    await ctx.close();

    const phone = await browser.newContext({
      offline: true,
      viewport: { width: 393, height: 852 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    const mobile = await phone.newPage();
    await mobile.goto(pathToFileURL(file).href);
    await mobile.getByRole('button', { name: 'Inspect Oxazepam', exact: true }).tap();
    assert.equal(await mobile.locator('#compoundName').innerText(), 'Oxazepam');
    assert.ok((await mobile.locator('#compound').boundingBox()).y < 40);
    await mobile.locator('.back-map').tap();
    await mobile.locator('#play').tap();
    assert.equal(await mobile.locator('#routes g[data-from] circle:visible').count(), 0);
    for (const width of [320, 393, 768, 960]) {
      await mobile.setViewportSize({ width, height: 852 });
      await mobile.waitForFunction(() => document.documentElement.scrollWidth <= window.innerWidth);
      assert.equal(await mobile.locator('.map-node').count(), 6);
    }
    await phone.close();

    const fallback = await browser.newContext({ offline: true });
    await fallback.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        return /webgl/i.test(type) ? null : get.call(this, type, ...rest);
      };
    });
    const flat = await fallback.newPage();
    await flat.goto(pathToFileURL(file).href);
    assert.equal(await flat.locator('#plot').getAttribute('data-mode'), '2d');
    assert.equal(await flat.locator('#view3d').isDisabled(), true);
    await flat.getByRole('button', { name: 'Inspect Oxazepam', exact: true }).click();
    assert.equal(await flat.locator('#formation button').count(), 2);
    await flat.locator('[data-stage="3"]').click();
    assert.match(await flat.locator('#stageNote').textContent(), /urinary excretion/);
    await fallback.close();
    console.log(
      'Passed download, cold offline 3D, route geometry, controls, guide, quiz, citations, mobile and WebGL fallback checks.'
    );
  } finally {
    if (browser) await browser.close();
    server.close();
    await fs.rm(temp, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
