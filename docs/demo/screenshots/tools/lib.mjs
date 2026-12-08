import puppeteer from 'puppeteer-core';
export const OUT = process.env.OUT || new URL('./out/', import.meta.url).pathname;
export async function open() {
  const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  await page.goto('http://localhost:5180/', { waitUntil: 'networkidle0' });
  await settle(page);
  return { browser, page };
}
export const settle = (page, ms = 700) => new Promise((r) => setTimeout(r, ms)).then(() => page.evaluate(() => document.fonts.ready.then(() => true)));
/** Clicks the first visible element of the given role(s) whose accessible text matches. */
export async function click(page, text, { roles = 'button,[role=tab],[role=menuitem],a,[role=button]', exact = false, nth = 0, within = 'body' } = {}) {
  const ok = await page.evaluate(
    ({ text, roles, exact, nth, within }) => {
      const root = document.querySelector(within) || document.body;
      const name = (e) => (e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').trim();
      const hits = [...root.querySelectorAll(roles)].filter((e) => e.offsetParent !== null && (exact ? name(e) === text : name(e).includes(text)));
      const el = hits[nth];
      if (!el) return false;
      el.scrollIntoView({ block: 'center' });
      el.click();
      return true;
    },
    { text, roles, exact, nth, within },
  );
  if (!ok) throw new Error(`nothing to click: ${text}`);
  await settle(page);
}
/** A viewport shot; with `full`, also the whole page top to bottom in full/ (the window is made as tall as the page). */
export async function shot(page, name, { full = true, keepScroll = false } = {}) {
  if (!keepScroll) await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); });
  await settle(page, 300);
  await page.screenshot({ path: `${OUT}${name}.png` });
  if (full) {
    const height = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, ...[...document.querySelectorAll('body *')].map((e) => (e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY !== 'visible' ? e.scrollHeight + e.getBoundingClientRect().top : 0))));
    if (height > 940) {
      await page.setViewport({ width: 1440, height: Math.min(Math.ceil(height) + 24, 6000), deviceScaleFactor: 2 });
      await settle(page, 400);
      await page.screenshot({ path: `${OUT}full/${name}.png` });
      await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
      await settle(page, 300);
    }
  }
  console.log('shot', name);
}
export const names = (page, roles = 'button,[role=tab],a') =>
  page.evaluate((roles) => [...document.querySelectorAll(roles)].filter((e) => e.offsetParent !== null).map((e) => (e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean), roles);
