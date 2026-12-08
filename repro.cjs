const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { join } = require('node:path');
const requireLocal = createRequire(join(process.cwd(), 'package.json'));
const pw = requireLocal('playwright');
const version = requireLocal('playwright/package.json').version;
const headless = !process.argv.includes('--headed');

const cases = [
  { name: 'rotated-inside', left: 40, angle: 30, point: [160, 120] },
  { name: 'flat-partially-outside', left: -160, angle: 0, point: [40, 120] },
  { name: 'rotated-partially-outside', left: -160, angle: 30, point: [31.96, 161.55] },
];

async function run(browser, engine, fixture) {
  const page = await browser.newPage({ viewport: { width: 320, height: 240 }, deviceScaleFactor: 1 });
  try {
    await page.setContent(`<!doctype html>
      <style>
        html, body { margin: 0; overflow: hidden; }
        button {
          position: fixed; box-sizing: border-box;
          border: 0; padding: 0; margin: 0; appearance: none;
          left: ${fixture.left}px; top: 108px;
          width: 240px; height: 24px;
          transform: rotate(${fixture.angle}deg);
          transform-origin: center; background: green;
        }
      </style>
      <button id="target" aria-label="Target"></button>
      <script>
        window.clicks = [];
        document.getElementById('target').addEventListener('click', event => {
          window.clicks.push(event.isTrusted);
        });
      </script>`);
    const locator = page.locator('#target');
    assert.equal(await locator.count(), 1);
    assert.equal(await locator.isVisible(), true);
    assert.equal(await locator.isEnabled(), true);
    const hit = ([x, y]) => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id || '', [x, y]);
    const targetCase = fixture.name === 'rotated-partially-outside';
    const approximate = targetCase ? await hit([31.96, 120]) : null;
    assert.equal(await hit(fixture.point), 'target');
    if (targetCase) assert.equal(approximate, '');

    let error = null;
    try {
      await locator.click({ timeout: 5000 });
    } catch (e) {
      error = e;
    }
    const locatorClicks = await page.evaluate(() => window.clicks.splice(0));
    assert.equal(await hit(fixture.point), 'target');
    await page.mouse.click(...fixture.point);
    const directClicks = await page.evaluate(() => window.clicks.splice(0));
    assert.deepEqual(directClicks, [true]);

    const success = !error && locatorClicks.length === 1 && locatorClicks[0] === true;
    const reproduced = targetCase && error?.name === 'TimeoutError' &&
      /intercepts pointer events/.test(error.message) && locatorClicks.length === 0;
    console.log(JSON.stringify({ engine, browser: browser.version(), version, headless,
      fixture: fixture.name, approximate, interior: 'target', locatorClicks, directClicks,
      status: success ? 'success' : reproduced ? 'reproduced' : 'unexpected',
      error: error ? error.message.split('\n')[0] : null }));
    assert.ok(success || reproduced, `Unexpected outcome: ${engine}/${fixture.name}`);
    return reproduced;
  } finally {
    await page.close();
  }
}

(async () => {
  console.log(JSON.stringify({ event: 'environment', version, node: process.version, platform: process.platform, headless }));
  let total = 0, reproduced = 0;
  for (const engine of ['chromium', 'firefox', 'webkit']) {
    const browser = await pw[engine].launch({ headless });
    try {
      for (const fixture of cases) {
        reproduced += Number(await run(browser, engine, fixture));
        total++;
      }
    } finally {
      await browser.close();
    }
  }
  console.log(JSON.stringify({ event: 'summary', total, reproduced, successfulLocatorClicks: total - reproduced, validDirectControls: total }));
  process.exitCode = reproduced ? 1 : 0;
})().catch(error => {
  console.error(error);
  process.exitCode = 2;
});
