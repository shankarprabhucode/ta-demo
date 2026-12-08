import fs from 'node:fs';
import { OUT, open, click, shot, names, settle } from './lib.mjs';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(`${OUT}full/`, { recursive: true });
const { browser, page } = await open();
const failed = [];
const step = async (name, fn, opts) => {
  try { await fn(); await shot(page, name, opts); } catch (e) { failed.push(name); console.log('FAIL', name, String(e).slice(0, 140), JSON.stringify((await names(page)).slice(7)).slice(0, 500)); }
};
const today = () => click(page, 'Today', { exact: true });
const req = async () => { await click(page, 'Requisitions', { exact: true }); await click(page, 'REQ-0001'); };
const pipe = async () => { await req(); await click(page, 'Candidates', { roles: '[role=tab]' }); };
const key = (k) => page.keyboard.press(k).then(() => settle(page, 300));

await step('01-today', async () => {});
await step('02-requisitions', () => click(page, 'Requisitions', { exact: true }));
await step('03-new-requisition', () => click(page, 'New requisition'));
await step('04-brief', req);
await step('05-brief-criteria-and-market', async () => { await req(); await click(page, 'Job description', { roles: 'button' }); await click(page, 'Criteria', { roles: 'button' }); await click(page, 'Market research', { roles: 'button' }); });
await step('06-job-description-ai-rewrite', async () => { await req(); await click(page, 'Review and approve'); });
await step('07-criteria', async () => { await req(); await click(page, 'Criteria', { roles: 'button' }); await click(page, 'Definitions and evidence rules'); });
await step('08-market-brief', async () => { await req(); await click(page, 'Market research', { roles: 'button' }); await click(page, 'Read and acknowledge'); });
await step('09-pipeline', pipe);
await step('10-candidate-journey', async () => { await pipe(); await click(page, 'Open C-0001'); });
await step('11-ai-evidence', async () => { await pipe(); await click(page, 'Open C-0002'); await click(page, 'See the quotes behind this'); });
await step('12-resume-redacted', async () => { await pipe(); await click(page, 'Open C-0001'); await click(page, 'Open resume'); }, { full: false });
await key('Escape');
await step('13-recruiter-screen', async () => { await pipe(); await click(page, 'Screen', { exact: true }); });
await step('14-watchlist-match', async () => { await pipe(); await click(page, 'Review match'); });
await step('15-schedule-interview', async () => {
  await pipe(); await click(page, 'Schedule interview');
  await page.evaluate(() => {
    const date = document.querySelector('input[type=date]');
    const day = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(date, day);
    date.dispatchEvent(new Event('input', { bubbles: true })); date.dispatchEvent(new Event('change', { bubbles: true }));
    const who = [...document.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.text.includes('Sara')));
    if (who) { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(who, [...who.options].find((o) => o.text.includes('Sara')).value); who.dispatchEvent(new Event('change', { bubbles: true })); }
    date.scrollIntoView({ block: 'center' });
  });
  await settle(page, 400);
}, { keepScroll: true });
await step('16-candidate-in-interview', async () => { await pipe(); await click(page, 'Open C-0005'); });
await step('17-record-outcome', async () => { await pipe(); await click(page, 'Open C-0005'); await click(page, 'Record outcome'); });
await step('18-activity', async () => { await req(); await click(page, 'Activity', { roles: '[role=tab]' }); });
await step('19-all-candidates', () => click(page, 'Candidates', { exact: true, roles: 'nav button' }));
await step('20-add-candidate', async () => { await click(page, 'Candidates', { exact: true, roles: 'nav button' }); await click(page, 'Add candidate'); });
await step('21-inbox', () => click(page, 'Inbox'));
await step('22-inbox-watched-folders', async () => { await click(page, 'Inbox'); await click(page, 'Watched folders', { roles: '[role=tab]' }); });
await step('23-interviews', async () => { await today(); await click(page, 'Open interviews'); });
await step('24-settings-watchlists', async () => { await click(page, 'Settings', { exact: true }); await click(page, 'Watchlists', { exact: true }).catch(() => {}); });
await step('25-watchlist-import', async () => {
  await click(page, 'list: USA companies');
  await page.evaluate(() => {
    const box = document.querySelector('[role=dialog] textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, 'Organisation\tStreet\tTown\tRegion\nTolmere Systems Inc\t1 Main St\tAustin\tTX\nBrackenfield Staffing LLC\t4 Lake Rd\tDenver\tCO\nQuorrafin Inc\t9 Hill Ave\tSpringfield\tIL');
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle(page, 400);
  await page.select('[role=dialog] fieldset select', '0');
  await settle(page, 400);
}, { full: false });
await key('Escape');
await step('26-settings-screening-questions', async () => { await click(page, 'Settings', { exact: true }); await click(page, 'Screening questions', { exact: true }); });
await step('27-settings-connections', async () => { await click(page, 'Settings', { exact: true }); await click(page, 'Connections', { exact: true }); });
const ask = async (text) => { await page.type('textarea[placeholder^="Ask"]', text); await click(page, 'Send'); await settle(page, 1500); };
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
await step('28-assistant-pending', async () => { await today(); await click(page, 'Ask GTAOS'); await click(page, 'What is pending for me?'); await settle(page, 1200); }, { full: false, keepScroll: true });
await step('29-assistant-status', async () => { await ask('How is REQ-0001 coming along?'); }, { full: false, keepScroll: true });
await step('30-assistant-new-requisition', async () => { await ask('Open a requisition for a Senior Data Engineer in Pune, grade C1'); }, { full: false, keepScroll: true });
await browser.close();
console.log(failed.length ? `FAILED: ${failed.join(', ')}` : 'all captured');
